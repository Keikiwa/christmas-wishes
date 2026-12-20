import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { stat } from 'node:fs/promises';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder
});
const input = 'assets/models/winter_globe.glb';
const output = input.replace('.glb', '.meshopt.glb');
const doc = await io.read(input);
// Smooth fir sprigs have no custom split normals. Restore them from the indexed
// triangles after decoding, rather than transferring one normal per needle vertex.
for (const mesh of doc.getRoot().listMeshes()) {
  if (!mesh.getName().startsWith('Fir_')) continue;
  for (const prim of mesh.listPrimitives()) prim.setAttribute('NORMAL',null);
}
// Keep animation pivots and names intact: train cars, star, door and lamp are picked at runtime.
await doc.transform(dedup(), weld(), meshopt({encoder:MeshoptEncoder, level:'high', quantizePosition:12}));
await io.write(output, doc);
const nodes = (await io.read(output)).getRoot().listNodes();
for (const name of ['Diorama_Core','Tree_Star','Fir_Needles','Train_Loco','Cottage_Win_Door']) {
  if (!nodes.some(n=>n.getName()===name)) throw Error(`Missing ${name}`);
}
console.log('GLB:', (await stat(input)).size, '→', (await stat(output)).size, 'bytes');
