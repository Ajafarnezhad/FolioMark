import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { verifyInclusion } from '../foliomark/static/merkle.mjs';
const call = (script, ...args) => promisify(execFile)(process.execPath, [`scripts/${script}.mjs`, ...args]);
const url = process.env.FOLIOMARK_URL || 'http://127.0.0.1:4574';
async function get(route) { const r=await fetch(url+route); assert.equal(r.status,200); return r.json(); }

test('Merkle, signed checkpoint, and ZK challenge', async t => {
  const cp = await get('/exports/checkpoint.json');
  assert.ok(cp.tree_size >= 5);
  const proof = await get('/exports/inclusion/1/1.json');
  for (const id of [1,2,3,4,5]) assert.equal(await verifyInclusion(await get(`/exports/inclusion/${id}/1.json`),cp),true);
  assert.equal(await verifyInclusion({...proof, path:proof.path.slice(1)},cp),false);
  assert.equal(await verifyInclusion({...proof, leaf_index:1},cp),false);
  assert.equal(await verifyInclusion({...proof, record:{...proof.record, bytes:proof.record.bytes+1}},cp),false);
  assert.equal(await verifyInclusion(proof,{...cp, tree_size:cp.tree_size+1}),false);
  assert.equal(await verifyInclusion(proof,{...cp, root:'0'.repeat(64)}),false);
  const d=await mkdtemp(join(tmpdir(),'folio-proof-'));
  t.after(()=>rm(d,{recursive:true,force:true}));
  const file=(...parts)=>join(d,...parts);
  const cpFile=file('checkpoint.json');
  await writeFile(cpFile,JSON.stringify(cp));
  await call('pq','keygen',file('pq'));
  await call('pq','sign',file('pq','private.pem'),cpFile,file('signed.json'));
  assert.match((await call('pq','verify',file('pq','public.pem'),file('signed.json'))).stdout,new RegExp(cp.root));
  await call('zk','keygen',file('zk'));
  await call('zk','keygen',file('other-zk'));
  await call('zk','challenge',cpFile,file('challenge.json'));
  await call('zk','challenge',cpFile,file('challenge2.json'));
  await call('zk','prove',file('zk','private.json'),file('challenge.json'),file('proof.json'));
  assert.match((await call('zk','verify',file('zk','public.json'),file('challenge.json'),file('proof.json'))).stdout,/Valid ZK/);
  await assert.rejects(call('zk','verify',file('zk','public.json'),file('challenge2.json'),file('proof.json')),/Invalid ZK proof/);
  await assert.rejects(call('zk','verify',file('other-zk','public.json'),file('challenge.json'),file('proof.json')),/Invalid ZK proof/);
});
