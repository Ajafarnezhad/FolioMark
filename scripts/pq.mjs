import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

const algorithm = 'ML-DSA-65';
const baselineFormat = 'foliomark.signed-baseline.v1';
const checkpointFormat = 'foliomark.signed-checkpoint.v1';
const domain = format => Buffer.from(`${format}\0`, 'ascii');
const sha256 = /^[a-f0-9]{64}$/;
const limit = 25 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });
const usage = `Usage (Node.js 24.7+):
  node scripts/pq.mjs keygen NEW_KEY_DIRECTORY
  node scripts/pq.mjs sign PRIVATE.pem BASELINE.json SIGNED.json
  node scripts/pq.mjs verify TRUSTED_PUBLIC.pem SIGNED.json [DOCUMENT]
  node scripts/pq.mjs fingerprint PUBLIC.pem`;

async function readSmall(path, limit = 16384) {
  const fd = await open(path, 'r');
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('Expected a small regular file.');
    const buffer = Buffer.alloc(limit + 1);
    let total = 0;
    while (total < buffer.length) {
      const { bytesRead } = await fd.read(buffer, total, buffer.length - total, null);
      if (!bytesRead) break;
      total += bytesRead;
    }
    if (total > limit) throw new Error('Input is too large.');
    return buffer.subarray(0, total);
  } finally { await fd.close(); }
}
function parse(bytes) { return JSON.parse(decoder.decode(bytes)); }
function assertBaseline(b) {
  if (!b || Array.isArray(b) || typeof b !== 'object' || Object.keys(b).length !== 8 ||
      b.format !== 'foliomark.baseline.v1' || b.hash_algorithm !== 'SHA-256' ||
      typeof b.sha256 !== 'string' || !sha256.test(b.sha256) ||
      ![b.document_id, b.version, b.bytes].every(n => Number.isSafeInteger(n) && n > 0) || b.bytes > limit ||
      typeof b.filename !== 'string' || b.filename.length < 1 || b.filename.length > 360 || /[\\/\u0000-\u001f]/.test(b.filename) ||
      typeof b.registered_utc !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(b.registered_utc)) {
    throw new Error('Invalid FolioMark baseline. Export a registered version from the dashboard.');
  }
  return b;
}
function assertRecord(r) {
  if (r?.format !== 'foliomark.checkpoint.v1') return [baselineFormat, assertBaseline(r)];
  if (Object.keys(r).length !== 4 || r.hash_algorithm !== 'SHA-256' || typeof r.root !== 'string' || r.root.length !== 64 || !sha256.test(r.root) || !Number.isSafeInteger(r.tree_size) || r.tree_size < 0) throw new Error('Invalid FolioMark checkpoint.');
  return [checkpointFormat, r];
}
function keyType(k) {
  if (k.asymmetricKeyType !== 'ml-dsa-65') throw new Error('Expected an ML-DSA-65 key.');
  return k;
}
function fingerprint(k) {
  return createHash('sha256').update(k.export({ type: 'spki', format: 'der' })).digest('hex');
}
async function publicKey(path) {
  const bytes = await readSmall(path);
  if (!decoder.decode(bytes).trim().startsWith('-----BEGIN PUBLIC KEY-----')) throw new Error('Expected a public SPKI PEM file.');
  return keyType(createPublicKey(bytes));
}
function base64(s, max, exact = false) {
  if (typeof s !== 'string' || s.length > Math.ceil(max / 3) * 4) throw new Error('Invalid envelope encoding.');
  const b = Buffer.from(s, 'base64');
  if (!b.length || b.length > max || (exact && b.length !== max) || b.toString('base64') !== s) throw new Error('Invalid envelope encoding.');
  return b;
}
async function checkFile(path, expected) {
  const hash = createHash('sha256');
  const fd = await open(path, 'r');
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.size !== expected.bytes) return false;
    let size = 0;
    for await (const chunk of createReadStream(null, { fd: fd.fd, autoClose: false, start: 0, end: expected.bytes })) {
      size += chunk.length; hash.update(chunk);
    }
    return size === expected.bytes && hash.digest('hex') === expected.sha256;
  } finally { await fd.close(); }
}

async function main([command, ...args]) {
  const arity = { keygen: [1], sign: [3], verify: [2, 3], fingerprint: [1] };
  if (command === '--help' || command === undefined) { console.log(usage); return; }
  if (!Object.hasOwn(arity, command) || !arity[command].includes(args.length)) throw new Error(usage);
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 24 || (major === 24 && minor < 7)) throw new Error('Use Node.js 24.7 or later with native ML-DSA support.');
  if (command === 'keygen') {
    const { publicKey, privateKey } = generateKeyPairSync('ml-dsa-65');
    await mkdir(args[0], { mode: 0o700 });
    await writeFile(join(args[0], 'private.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
    await writeFile(join(args[0], 'public.pem'), publicKey.export({ type: 'spki', format: 'pem' }), { flag: 'wx', mode: 0o644 });
    console.log(`Created ML-DSA-65 keys. Public key SHA-256: ${fingerprint(publicKey)}`);
  } else if (command === 'fingerprint') {
    console.log(fingerprint(await publicKey(args[0])));
  } else if (command === 'sign') {
    const payload = await readSmall(args[1], 4096);
    const [format] = assertRecord(parse(payload));
    const key = keyType(createPrivateKey(await readSmall(args[0])));
    const signature = sign(null, Buffer.concat([domain(format), payload]), key);
    const envelope = { format, algorithm, key_id: fingerprint(createPublicKey(key)),
                       payload: payload.toString('base64'), signature: signature.toString('base64') };
    await writeFile(args[2], JSON.stringify(envelope, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log('Signed record written; this is not a comparison or approval.');
  } else {
    const key = await publicKey(args[0]);
    const e = parse(await readSmall(args[1]));
    if (!e || ![baselineFormat, checkpointFormat].includes(e.format) || e.algorithm !== algorithm || e.key_id !== fingerprint(key)) throw new Error('Unsupported envelope or unexpected public key.');
    const payload = base64(e.payload, 4096);
    const signature = base64(e.signature, 3309, true);
    if (!verify(null, Buffer.concat([domain(e.format), payload]), key, signature)) throw new Error('Invalid baseline signature or checkpoint signature.');
    const [format, baseline] = assertRecord(parse(payload));
    if (format !== e.format) throw new Error('Record type and envelope do not match.');
    if (format === checkpointFormat) {
      if (args[2]) throw new Error('Use a Merkle inclusion proof to verify membership in a checkpoint.');
      return console.log(`Valid ML-DSA-65 signature for checkpoint: ${baseline.tree_size} leaves; root ${baseline.root}.`);
    }
    console.log(`Valid ML-DSA-65 signature for document ${baseline.document_id}, version ${baseline.version}.`);
    if (!args[2]) return console.log('No document supplied; file bytes were not checked.');
    if (!await checkFile(args[2], baseline)) throw new Error('MISMATCH: file bytes differ from the signed baseline.');
    console.log('MATCH: file matches the signed baseline.');
  }
}
main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
