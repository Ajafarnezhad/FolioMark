import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
const run = promisify(execFile);
const cli = fileURLToPath(new URL('./pq.mjs', import.meta.url));
const url = process.env.FOLIOMARK_URL || 'http://127.0.0.1:4574';
const call = (...a) => run(process.execPath, [cli, ...a]);

test('offline ML-DSA baseline signing, verification and failure cases', async t => {
  const root = await mkdtemp(join(tmpdir(), 'foliomark-pq-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = (...a) => join(root, ...a);
  for (const [route, name] of [['/exports/baseline/1/1.json','baseline.json'],['/samples/partner-agreement.txt','agreement.txt']]) {
    const res = await fetch(url + route); assert.equal(res.status, 200);
    await writeFile(file(name), Buffer.from(await res.arrayBuffer()));
  }
  await call('keygen', file('keys'));
  await call('keygen', file('other'));
  const pub = file('keys', 'public.pem'), signed = file('signed.json');
  await call('sign', file('keys', 'private.pem'), file('baseline.json'), signed);
  assert.match((await call('verify', pub, signed)).stdout, /file bytes were not checked/);
  assert.match((await call('verify', pub, signed, file('agreement.txt'))).stdout, /MATCH:/);
  const changed = await readFile(file('agreement.txt')); changed[0] ^= 1;
  await writeFile(file('changed.txt'), changed);
  await assert.rejects(call('verify', pub, signed, file('changed.txt')), /MISMATCH/);
  await assert.rejects(call('verify', file('other', 'public.pem'), signed), /unexpected public key/);
  const e = JSON.parse(await readFile(signed, 'utf8'));
  const b = JSON.parse(Buffer.from(e.payload, 'base64'));
  b.version++;
  await writeFile(file('tampered.json'), JSON.stringify({ ...e, payload: Buffer.from(JSON.stringify(b)).toString('base64') }));
  await assert.rejects(call('verify', pub, file('tampered.json')), /Invalid baseline signature/);
});
