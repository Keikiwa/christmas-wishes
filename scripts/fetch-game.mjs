import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const version = 'v1.1.2';
const sha256 = '70fddbbf379339f213202aff76b007edfc140a434663b47fb4e7b3e2f7a0e356';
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
for (const file of ['index.html', 'index.js']) {
  if (!files[file]?.length) throw new Error(`游戏包缺少 ${file}`);
}
// 新版按内容散列分片，保留旧版整包校验以便回滚。
const chunks = Object.keys(files).filter(name => /^[a-f0-9]{64}\.bin$/.test(name));
if (chunks.length) {
  for (const name of chunks) {
    if (createHash('sha256').update(files[name]).digest('hex') + '.bin' !== name) {
      throw new Error(`游戏分片校验失败：${name}`);
    }
  }
} else if (!files['index.wasm.bin']?.length || !files['index.pck.bin']?.length) {
  throw new Error('游戏包缺少引擎或数据');
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const [name, data] of Object.entries(files)) {
  if (!/^[\w-]+(?:\.[\w-]+)+$/.test(name)) throw new Error(`非法游戏文件名：${name}`);
  await writeFile(new URL(name, output), data);
}
console.log(`游戏 ${version} 已就绪`);
