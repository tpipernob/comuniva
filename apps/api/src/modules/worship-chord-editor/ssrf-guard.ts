import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import * as dns from 'node:dns/promises';
import * as net from 'node:net';
import { AppException } from '../../common/errors/app.exception';

export interface LookupAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<LookupAddress[]>;

export interface SafeFetchOptions {
  lookupFn?: DnsLookupFn;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_BYTES = 1_048_576; // 1 MB
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_USER_AGENT = 'ComunarChordImporter/1.0 (+https://comuniva.vercel.app)';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  // 0.0.0.0/8 (unspecified)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 168) return true;
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved)
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase();
  if (ip === '::' || ip === '::1') return true;
  // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateIpv4(mapped);
    }
    return true;
  }
  // Unique Local Address fc00::/7 (fc.. or fd..)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  // Link-local fe80::/10 (fe8, fe9, fea, feb)
  if (/^fe[89ab]/.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;
  return false;
}

export function isBlockedIpAddress(address: string): boolean {
  const ipVersion = net.isIP(address);
  if (ipVersion === 4) {
    return isPrivateIpv4(address);
  }
  if (ipVersion === 6) {
    return isPrivateIpv6(address);
  }
  return true;
}

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  return results;
};

export async function assertSafeExternalUrl(
  rawUrl: string,
  lookupFn: DnsLookupFn = defaultDnsLookup,
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppException(ErrorCode.BAD_REQUEST, 'URL inválida.', HttpStatus.BAD_REQUEST);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      'Apenas URLs http:// ou https:// são permitidas.',
      HttpStatus.BAD_REQUEST,
    );
  }

  if (parsed.username || parsed.password) {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      'URLs com credenciais embutidas não são permitidas.',
      HttpStatus.BAD_REQUEST,
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      'Este endereço não é permitido para importação.',
      HttpStatus.BAD_REQUEST,
    );
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Endereços IP privados ou locais não são permitidos para importação.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return parsed;
  }

  let addresses: LookupAddress[];
  try {
    addresses = await lookupFn(hostname);
  } catch {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      'Não foi possível resolver o domínio informado.',
      HttpStatus.BAD_REQUEST,
    );
  }

  if (!addresses || addresses.length === 0) {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      'Domínio sem endereços IP válidos.',
      HttpStatus.BAD_REQUEST,
    );
  }

  for (const entry of addresses) {
    if (isBlockedIpAddress(entry.address)) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'O domínio informado aponta para um endereço interno ou privado não permitido.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  return parsed;
}

export async function safeFetchHtml(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<{ finalUrl: string; html: string }> {
  const lookupFn = options.lookupFn ?? defaultDnsLookup;
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  let currentUrl = rawUrl;
  let redirects = 0;

  while (true) {
    const safeUrl = await assertSafeExternalUrl(currentUrl, lookupFn);

    let response: Response;
    try {
      response = await fetchFn(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
      });
    } catch (error) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppException(
        ErrorCode.SERVICE_UNAVAILABLE,
        isTimeout
          ? 'Tempo esgotado ao acessar a URL. Copie a cifra no navegador e use a aba "Colar Inteligente".'
          : 'Não foi possível acessar a URL informada. Copie a cifra no navegador e use a aba "Colar Inteligente".',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'A página retornou um redirecionamento inválido.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      redirects += 1;
      if (redirects > maxRedirects) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Muitos redirecionamentos ao acessar a URL. Use a aba "Colar Inteligente".',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new AppException(
        ErrorCode.SERVICE_UNAVAILABLE,
        `Não foi possível importar automaticamente desta URL (HTTP ${response.status}). O site pode ter bloqueado o acesso — copie a cifra no navegador e use a aba "Colar Inteligente".`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const parsedLength = Number.parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(parsedLength) && parsedLength > maxBytes) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'A página informada excede o limite de 1 MB para importação.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    const html = await readBodyWithLimit(response, maxBytes);
    return { finalUrl: safeUrl.toString(), html };
  }
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'A página informada excede o limite de 1 MB para importação.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new AppException(
            ErrorCode.BAD_REQUEST,
            'A página informada excede o limite de 1 MB para importação.',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks).toString('utf8');
}
