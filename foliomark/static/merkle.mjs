export const isHash = h => typeof h === 'string' && h.length === 64 && /^[0-9a-f]+$/.test(h);
const hex = b => Array.from(b, n => n.toString(16).padStart(2, '0')).join('');
const decode = s => Uint8Array.from(s.match(/../g), n => parseInt(n, 16));
async function hash(prefix, ...parts) {
  const buffer = new Uint8Array(1 + parts.reduce((n, part) => n + part.length, 0));
  buffer[0] = prefix;
  let offset = 1;
  for (const part of parts) { buffer.set(part, offset); offset += part.length; }
  return new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
}
export function isCheckpoint(c) {
  return c?.format === 'foliomark.checkpoint.v1' && c.hash_algorithm === 'SHA-256' &&
    isHash(c.root) && Number.isSafeInteger(c.tree_size) && c.tree_size >= 0;
}
export async function verifyInclusion(p, trusted) {
  const c = p?.checkpoint;
  const r = p?.record;
  const i = p?.leaf_index;
  if (p?.format !== 'foliomark.inclusion.v1' || !isCheckpoint(c) || !isCheckpoint(trusted) || c.root !== trusted.root || c.tree_size !== trusted.tree_size ||
      !Number.isSafeInteger(i) || i < 0 || i >= c.tree_size || !Array.isArray(p.path) || p.path.length > 53 || !p.path.every(isHash) ||
      !r || ![r.document_id,r.version,r.bytes].every(n => Number.isSafeInteger(n) && n > 0) || !isHash(r.sha256)) return false;
  const value = new TextEncoder().encode(JSON.stringify(['foliomark.version.v1',r.document_id,r.version,r.bytes,r.sha256]));
  let consumed = 0;
  async function restore(count, index) {
    if (count === 1) return hash(0, value);
    let split = 1;
    while (split * 2 < count) split *= 2;
    const left = index < split;
    const child = left ? await restore(split, index) : await restore(count-split, index-split);
    if (consumed >= p.path.length) throw new Error('Incomplete proof path.');
    const sibling = decode(p.path[consumed++]);
    return left ? hash(1, child, sibling) : hash(1, sibling, child);
  }
  try { return hex(await restore(c.tree_size, i)) === trusted.root && consumed === p.path.length; }
  catch { return false; }
}
