import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ristretto255 } from '@noble/curves/ed25519.js';
import { isHash, isCheckpoint } from '../foliomark/static/merkle.mjs';

const P = ristretto255.Point;
const G = P.BASE;
const q = P.Fn.ORDER;
const format = kind => `foliomark.zk.${kind}.v1`;
const asInt = bytes => BigInt('0x' + Buffer.from(bytes).toString('hex'));
const scalarHex = x => x.toString(16).padStart(64, '0');
const scalar = (x, allowZero = false) => {
  if (!isHash(x)) throw new Error('Invalid scalar encoding.');
  const n = BigInt('0x' + x);
  if (n >= q || (!allowZero && n === 0n)) throw new Error('Invalid scalar.');
  return n;
};
function point(x) {
  if (!isHash(x)) throw new Error('Invalid Ristretto point encoding.');
  const result = P.fromHex(x);
  if (result.equals(P.ZERO)) throw new Error('Identity point is not allowed.');
  return result;
}
function secret() {
  while (true) {
    const bytes = randomBytes(32);
    bytes[0] &= 31;
    const x = asInt(bytes);
    if (x > 0n && x < q) return x;
  }
}
async function json(path) {
  const fd = await open(path, 'r');
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.size > 4096) throw new Error('Expected a small JSON file.');
    const b = Buffer.alloc(4097);
    let n = 0;
    while (n < b.length) {
      const {bytesRead} = await fd.read(b, n, b.length-n, null);
      if (!bytesRead) break;
      n += bytesRead;
    }
    if (n > 4096) throw new Error('Input too large.');
    return JSON.parse(b.subarray(0,n).toString('utf8'));
  } finally { await fd.close(); }
}
const save = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
function challenge(c) {
  if (c?.format !== format('challenge') || !isHash(c.nonce) || !isCheckpoint(c.checkpoint)) throw new Error('Invalid verifier challenge.');
  return c;
}
function coefficient(A, R, c) {
  const transcript = JSON.stringify([format('transcript'), 'Ristretto255/SHA-512', A.toHex(), R.toHex(), c.nonce, c.checkpoint.root, c.checkpoint.tree_size]);
  return asInt(createHash('sha512').update(transcript, 'ascii').digest()) % q;
}
const times = (p,k) => k === 0n ? P.ZERO : p.multiply(k);
const usage = `node scripts/zk.mjs keygen NEW_KEY_DIRECTORY
node scripts/zk.mjs challenge CHECKPOINT.json CHALLENGE.json
node scripts/zk.mjs prove PRIVATE.json CHALLENGE.json PROOF.json
node scripts/zk.mjs verify TRUSTED_PUBLIC.json ORIGINAL_CHALLENGE.json PROOF.json`;
async function main([cmd, ...a]) {
  const arity = {keygen:1, challenge:2, prove:3, verify:3};
  if (!cmd || cmd === '--help') return console.log(usage);
  if (!Object.hasOwn(arity, cmd) || a.length !== arity[cmd]) throw new Error(usage);
  if (cmd === 'keygen') {
    const x = secret();
    await mkdir(a[0], { mode: 0o700 });
    await save(join(a[0],'private.json'), {format:format('private'), scalar:scalarHex(x)});
    await save(join(a[0],'public.json'), {format:format('public'), point:G.multiply(x).toHex()});
    return console.log('ZK key pair created. Keep private.json offline.');
  }
  if (cmd === 'challenge') {
    const c = await json(a[0]);
    if (!isCheckpoint(c)) throw new Error('Invalid checkpoint.');
    await save(a[1], {format:format('challenge'), nonce:randomBytes(32).toString('hex'), checkpoint:c});
    return console.log('Fresh challenge created. Retain your original copy and accept it only once.');
  }
  const key = await json(a[0]);
  const c = challenge(await json(a[1]));
  if (cmd === 'prove') {
    if (key?.format !== format('private')) throw new Error('Invalid private key file.');
    const x = scalar(key.scalar), r = secret();
    const A = G.multiply(x), R = G.multiply(r);
    const z = (r + coefficient(A,R,c)*x) % q;
    await save(a[2], {format:format('proof'), commitment:R.toHex(), response:scalarHex(z)});
    return console.log('Zero-knowledge proof written; private scalar was not included.');
  }
  if (key?.format !== format('public')) throw new Error('Invalid trusted public key file.');
  const p = await json(a[2]);
  if (p?.format !== format('proof')) throw new Error('Invalid proof file.');
  const A = point(key.point), R = point(p.commitment), z = scalar(p.response, true);
  if (!times(G,z).equals(R.add(times(A,coefficient(A,R,c))))) throw new Error('Invalid ZK proof for this key and challenge.');
  console.log(`Valid ZK proof of key control for the supplied challenge and checkpoint ${c.checkpoint.root}.`);
}
main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
