import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import path from 'node:path';
const assets = {};
function scan(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) scan(file);
    else if (!file.endsWith('.map')) {
      const key = '/' + path.relative('dist', file).replaceAll('\\', '/');
      assets[key] = {
        body: readFileSync(file, /\.(pdf|gz|zip)$/.test(file) ? 'base64' : 'utf8'),
        encoding: /\.(pdf|gz|zip)$/.test(file) ? 'base64' : 'utf8',
        type: file.endsWith('.gz')
          ? 'application/gzip'
          : file.endsWith('.zip')
            ? 'application/zip'
            : file.endsWith('.pdf')
              ? 'application/pdf'
              : file.endsWith('.html')
                ? 'text/html; charset=utf-8'
                : file.endsWith('.css')
                  ? 'text/css; charset=utf-8'
                  : file.endsWith('.js')
                    ? 'text/javascript; charset=utf-8'
                    : 'text/plain; charset=utf-8',
      };
    }
  }
}
scan('dist');
mkdirSync('edge', { recursive: true });
writeFileSync('edge/assets.mjs', 'export default ' + JSON.stringify(assets) + ';\n');
await build({ entryPoints: ['server/cloudflare.ts'], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', external: ['node:*'], outfile: 'edge/worker.mjs', minify: true });
console.log('Bundled original LeadPulse21 frontend and source pipeline for Cloudflare.');

await build({ entryPoints: ['server/sales/worker.ts'], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', external: ['node:*'], outfile: 'edge/buyer-worker.mjs', minify: true });
