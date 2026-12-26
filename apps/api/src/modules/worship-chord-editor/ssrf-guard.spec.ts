import { assertSafeExternalUrl, isBlockedIpAddress, safeFetchHtml } from './ssrf-guard';

describe('ssrf-guard', () => {
  it('blocks private, loopback, link-local, metadata, and IPv6 private addresses', () => {
    expect(isBlockedIpAddress('127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('10.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('172.16.0.1')).toBe(true);
    expect(isBlockedIpAddress('192.168.1.1')).toBe(true);
    expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('::1')).toBe(true);
    expect(isBlockedIpAddress('fc00::1')).toBe(true);
    expect(isBlockedIpAddress('fe80::1')).toBe(true);
    expect(isBlockedIpAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('93.184.216.34')).toBe(false);
  });

  it('rejects non-http protocols, localhost, and private DNS resolutions', async () => {
    await expect(assertSafeExternalUrl('file:///etc/passwd')).rejects.toThrow();
    await expect(assertSafeExternalUrl('http://localhost/cifra')).rejects.toThrow();
    await expect(assertSafeExternalUrl('http://127.0.0.1/cifra')).rejects.toThrow();
    await expect(
      assertSafeExternalUrl('http://169.254.169.254/latest/meta-data'),
    ).rejects.toThrow();
    await expect(
      assertSafeExternalUrl('https://evil.example.com/cifra', async () => [
        { address: '10.0.0.5', family: 4 },
      ]),
    ).rejects.toThrow();
  });

  it('blocks redirects to private IP addresses', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1/secret' },
      }),
    );

    await expect(
      safeFetchHtml('https://public.example.com/song', {
        lookupFn: async (host) =>
          host === 'public.example.com'
            ? [{ address: '93.184.216.34', family: 4 }]
            : [{ address: '127.0.0.1', family: 4 }],
        fetchFn,
      }),
    ).rejects.toThrow();
  });

  it('returns HTML when response is valid and within size limit', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(
      new Response('<html><body><pre>G D</pre></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );

    const result = await safeFetchHtml('https://www.cifraclub.com.br/test/song/', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchFn,
    });

    expect(result.html).toContain('<pre>G D</pre>');
  });

  it('rejects HTTP 403 with friendly Smart Paste fallback message', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(new Response('Forbidden', { status: 403 }));

    await expect(
      safeFetchHtml('https://www.cifraclub.com.br/blocked/song/', {
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
        fetchFn,
      }),
    ).rejects.toThrow(/Colar Inteligente/i);
  });

  it('rejects responses larger than 1 MB', async () => {
    const oversized = 'a'.repeat(1_048_577);
    const fetchFn = jest.fn().mockResolvedValueOnce(new Response(oversized, { status: 200 }));

    await expect(
      safeFetchHtml('https://www.cifraclub.com.br/huge/song/', {
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
        fetchFn,
      }),
    ).rejects.toThrow(/1 MB/);
  });
});
