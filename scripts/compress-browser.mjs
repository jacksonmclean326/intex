// Compresses the built browser files so the deployed app can serve smaller assets.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);
for (const browser of [
  new URL('../dist/browser/', import.meta.url),
  new URL('../dist/field/browser/', import.meta.url),
]) {
  const files = await readdir(browser, { recursive: true });
  for (const name of files.filter(name =>
    /\.(js|css|json|svg|html)$/.test(name)
  )) {
    const path = new URL(name, browser);
    const source = await readFile(path);
    const [br, gz] = await Promise.all([
      compressBrotli(source, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 9 },
      }),
      compressGzip(source, { level: 9 }),
    ]);
    await Promise.all([
      writeFile(fileURLToPath(path) + '.br', br),
      writeFile(fileURLToPath(path) + '.gz', gz),
    ]);
  }
}
console.log('Prepared Brotli and gzip assets for both browser apps.');
