import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const version = 'v1.0.1';
const sha256 = '82f2e658ec71e48c2b5dbf03436896116618e9fb9c2fc6e0c21dedfb7fc15042';
const url = `https://github.com/Keikiwa/christmas-game-web/releases/download/${version}/christmas-game-web.zip`;
const cache = new URL(`../node_modules/.cache/christmas-${sha256}.zip`, import.meta.url);
const output = new URL('../public/game/', import.meta.url);

const matches = data => createHash('sha256').update(data).digest('hex') === sha256;
let zip = await readFile(cache).catch(() => null);
if (!zip || !matches(zip)) {
  console.log(`下载「这一枝还有位置」${version}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`游戏包下载失败：HTTP ${response.status}`);
  zip = new Uint8Array(await response.arrayBuffer());
  if (!matches(zip)) throw new Error('游戏包 SHA-256 校验失败');
  await mkdir(new URL('.', cache), { recursive: true });
  await writeFile(cache, zip);
}

const files = unzipSync(zip);
for (const file of ['index.html', 'index.js', 'index.wasm.bin', 'index.pck.bin']) {
  if (!files[file]?.length) throw new Error(`游戏包缺少 ${file}`);
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const [name, data] of Object.entries(files)) {
  if (!/^[\w-]+(?:\.[\w-]+)+$/.test(name)) throw new Error(`非法游戏文件名：${name}`);
  await writeFile(new URL(name, output), data);
}
console.log(`游戏 ${version} 已就绪`);
