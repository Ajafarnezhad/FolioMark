import {verifyInclusion} from './merkle.mjs';
const $ = id => document.getElementById(id);
const doc = $('proof-doc'), version = $('proof-version'), link = $('inclusion-export');
const status = $('proof-build-status');
const ready = 'Both exports must refer to the same snapshot. New registrations change the root.';
let generation = 0;
function setLink() {
  const active = !version.disabled && Boolean(version.value);
  link.hidden = !active;
  if (active) link.href = `/exports/inclusion/${doc.value}/${version.value}.json`;
  else link.removeAttribute('href');
}
doc.addEventListener('change', async () => {
  const current = ++generation;
  version.disabled = true;
  version.replaceChildren(new Option('Choose a document first', ''));
  setLink(); status.textContent = ready;
  if (!doc.value) return;
  try {
    const r = await fetch(`/api/documents/${doc.value}`);
    if (!r.ok) throw new Error();
    const data = await r.json();
    if (current !== generation) return;
    version.replaceChildren(...data.versions.map(v => new Option(`Version ${v.number} — ${v.filename}`, v.number)));
    version.disabled = false; setLink();
  } catch { if (current === generation) status.textContent = 'Could not load versions. Try selecting the document again.'; }
});
version.addEventListener('change', setLink);
const form = $('proof-check'), out = $('proof-check-status');
async function json(file) {
  if (!file || file.size > 16384) throw new Error('Choose a JSON file up to 16 KiB.');
  return JSON.parse(await file.text());
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const button = form.querySelector('button'); button.disabled = true;
  out.hidden = true;
  try {
    const [p,c] = await Promise.all(['proof','checkpoint'].map(n => json(form.elements[n].files[0])));
    const ok = await verifyInclusion(p,c);
    out.className = `feedback ${ok ? 'good' : 'bad'}`;
    out.textContent = ok ? `Verified: document ${p.record.document_id}, version ${p.record.version} belongs to this checkpoint.` : 'Not verified: the proof does not match the supplied checkpoint.';
  } catch {
    out.className = 'feedback bad'; out.textContent = 'Could not read these JSON files.';
  } finally { button.disabled = false; out.hidden = false; }
});
