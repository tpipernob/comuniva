import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve(process.cwd(), 'apps/web/dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');

const JS_GZIP_BUDGET_BYTES = 200 * 1000; // 200 kB (SI)
const CSS_GZIP_BUDGET_BYTES = 50 * 1000; // 50 kB (SI)

const args = new Set(process.argv.slice(2));
const reportOnly = args.has('--report-only');

if (!fs.existsSync(INDEX_HTML_PATH)) {
  console.error(
    `Missing build output: ${INDEX_HTML_PATH}. Run "pnpm --filter @comuniva/web build" first.`,
  );
  process.exit(1);
}

const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');

function extractMatches(pattern, input) {
  const results = [];
  for (const match of input.matchAll(pattern)) {
    if (match[1]) {
      results.push(match[1]);
    }
  }
  return results;
}

const initialJsPaths = new Set([
  ...extractMatches(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/gi, html),
  ...extractMatches(/<link[^>]*rel=["']modulepreload["'][^>]*href=["']([^"']+)["'][^>]*>/gi, html),
]);

const initialCssPaths = new Set(
  extractMatches(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi, html),
);

function measureAsset(assetHref) {
  const cleanHref = assetHref.replace(/^\/+/, '');
  const fullPath = path.join(DIST_DIR, cleanHref);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Referenced asset not found in dist: ${cleanHref}`);
  }
  const buf = fs.readFileSync(fullPath);
  const gzipBytes = zlib.gzipSync(buf, { level: 9 }).length;
  return {
    href: cleanHref,
    rawBytes: buf.length,
    gzipBytes,
  };
}

function fmtKb(bytes) {
  return `${(bytes / 1000).toFixed(2).padStart(7)} kB`;
}

function printSection(title, items) {
  console.log(`\n${title}`);
  console.log('-'.repeat(82));
  console.log(
    `${'Asset'.padEnd(42)} ${'Raw Bytes'.padStart(10)} ${'Raw (kB)'.padStart(10)} ${'Gzip (kB)'.padStart(10)}`,
  );
  console.log('-'.repeat(82));
  let totalRaw = 0;
  let totalGzip = 0;
  for (const item of items) {
    totalRaw += item.rawBytes;
    totalGzip += item.gzipBytes;
    console.log(
      `${item.href.padEnd(42)} ${String(item.rawBytes).padStart(10)} ${fmtKb(item.rawBytes)} ${fmtKb(item.gzipBytes)}`,
    );
  }
  console.log('-'.repeat(82));
  console.log(
    `${'TOTAL'.padEnd(42)} ${String(totalRaw).padStart(10)} ${fmtKb(totalRaw)} ${fmtKb(totalGzip)}`,
  );
  return { totalRaw, totalGzip };
}

const jsAssets = [...initialJsPaths].map(measureAsset).sort((a, b) => b.gzipBytes - a.gzipBytes);
const cssAssets = [...initialCssPaths].map(measureAsset).sort((a, b) => b.gzipBytes - a.gzipBytes);

const jsTotals = printSection('Initial-Load JS (index.html scripts + modulepreloads)', jsAssets);
const cssTotals = printSection('Initial-Load CSS (index.html stylesheets)', cssAssets);

const assetsDir = path.join(DIST_DIR, 'assets');
const allJsFiles = fs.existsSync(assetsDir)
  ? fs
      .readdirSync(assetsDir)
      .filter((name) => name.endsWith('.js'))
      .map((name) => `assets/${name}`)
  : [];

const asyncJsFiles = allJsFiles.filter(
  (href) => !initialJsPaths.has(`/${href}`) && !initialJsPaths.has(href),
);
const allJsRawBytes = allJsFiles.reduce((sum, href) => sum + measureAsset(href).rawBytes, 0);
const allJsGzipBytes = allJsFiles.reduce((sum, href) => sum + measureAsset(href).gzipBytes, 0);

console.log('\nDist Summary');
console.log('-'.repeat(82));
console.log(`Async JS chunks: ${asyncJsFiles.length}`);
console.log(
  `All dist JS:     ${allJsRawBytes} bytes (${(allJsRawBytes / 1000).toFixed(2)} kB raw | ${(allJsGzipBytes / 1000).toFixed(2)} kB gzip)`,
);

const jsOk = jsTotals.totalGzip <= JS_GZIP_BUDGET_BYTES;
const cssOk = cssTotals.totalGzip <= CSS_GZIP_BUDGET_BYTES;

console.log('\nBudgets (SI kB = 1000 bytes)');
console.log(
  `Initial JS gzip:  ${(jsTotals.totalGzip / 1000).toFixed(2)} kB / ${(JS_GZIP_BUDGET_BYTES / 1000).toFixed(2)} kB  [${jsOk ? 'PASS' : 'OVER'}]`,
);
console.log(
  `Initial CSS gzip: ${(cssTotals.totalGzip / 1000).toFixed(2)} kB / ${(CSS_GZIP_BUDGET_BYTES / 1000).toFixed(2)} kB  [${cssOk ? 'PASS' : 'OVER'}]`,
);

if (!reportOnly && (!jsOk || !cssOk)) {
  process.exit(1);
}
