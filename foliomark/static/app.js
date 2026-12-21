const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const node = (tag, value, cls) => { const n = document.createElement(tag); if (value) n.textContent = value; if (cls) n.className = cls; return n; };
async function api(url, data) {
  const res = await fetch(url, data ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)} : {});
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(body.error || 'The request did not complete.');
  return body;
}
async function digest(file) {
  if (!file || file.size < 1 || file.size > 25*1024*1024) throw Error('Choose a non-empty file up to 25 MiB.');
  if (!window.crypto?.subtle) throw Error('Open this workspace on localhost in a modern browser.');
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return [...bytes].map(x => x.toString(16).padStart(2,'0')).join('');
}
function feedback(element, message='', kind='') { element.hidden = !message; element.className = `feedback ${kind}`; element.textContent = message; }
function lock(element, state) { const button = $('button[type=submit]', element) || $('button:not([type])', element); button.disabled = state; }
const register = $('#register-dialog'), details = $('#details-dialog');
let activeId = null, pendingDetail = 0;
function openRegister(id = null) {
  activeId = id;
  const form = $('#register-form'); form.reset();
  $('#register-title').textContent = id ? 'Register next version' : 'Register document';
  $('#new-fields').hidden = Boolean(id);
  $$('#new-fields input, #new-fields select').forEach(el => el.disabled = Boolean(id));
  feedback($('#register-feedback')); register.showModal();
}
$$('[data-register]').forEach(b=>b.addEventListener('click', () => openRegister()));
$$('[data-close]').forEach(b=>b.addEventListener('click', () => b.closest('dialog').close()));
$('#register-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget, f = form.elements;
  const file = f.file.files[0], id = activeId; lock(form,true);
  try {
    feedback($('#register-feedback'),'Calculating fingerprint in your browser…');
    await api('/api/documents', {doc_id:id, title:f.title.value, owner:f.owner.value, level:f.level.value, filename:file.name, size:file.size, digest:await digest(file)});
    location.href = '/library';
  } catch (e) { feedback($('#register-feedback'),e.message,'bad'); lock(form,false); }
});
async function openDetail(id) {
  const run = ++pendingDetail, body = $('#details-body');
  $('#detail-title').textContent = 'Document details'; body.replaceChildren(node('p','Loading version history…'));
  details.showModal();
  try {
    const {document:d, versions} = await api(`/api/documents/${id}`);
    if (run !== pendingDetail || !details.open) return;
    $('#detail-title').textContent = d.title;
    body.replaceChildren(node('p',`${d.owner}  ·  ${d.level}`,'muted'));
    const actions = node('div',null,'detail-actions');
    const add = node('button','+ Register next version','button secondary');
    add.addEventListener('click',()=>{ details.close(); openRegister(d.id); });
    actions.append(add);
    const link = node('a','Verify this document →','button secondary'); link.href = `/verify?document=${d.id}`; actions.append(link); body.append(actions);
    const timeline = node('div',null,'version-list');
    versions.forEach(v => {
      const card = node('section',null,'version');
      card.append(node('h3',`Version ${v.number} · ${v.reviewed ? 'Reviewed' : v.number === versions[0].number ? 'Needs review' :'Superseded'}`), node('p',`${v.filename} · ${v.bytes.toLocaleString()} bytes`),node('code',v.digest),node('small',`Registered ${v.created.replace('T',' ').slice(0,16)} UTC`));
      if (v.note) card.append(node('p',`Review note: ${v.note}`));
      timeline.append(card);
    });
    body.append(timeline);
    if (!versions[0].reviewed) {
      const form = node('form',null,'review-form'); const label = node('label','Review note'); const input=node('textarea'); input.required=true; input.maxLength=300; input.rows=2; label.append(input);
      const msg=node('p'); msg.hidden=true; msg.setAttribute('role','status');
      form.append(label,node('button','Mark current version reviewed','button primary'),msg);
      form.addEventListener('submit', async evt=>{
        evt.preventDefault(); lock(form,true);
        try { await api(`/api/documents/${id}/review`,{version:versions[0].number,note:input.value}); location.reload(); }
        catch(e) { feedback(msg,e.message,'bad'); lock(form,false); }
      });
      body.append(form);
    }
  } catch (e) { if (run === pendingDetail) body.replaceChildren(node('p',e.message,'feedback bad')); }
}
$$('[data-document]').forEach(b=>b.addEventListener('click',()=>openDetail(Number(b.dataset.document))));
const menu = $('#menu');
menu.addEventListener('click',()=>{ const active = document.body.classList.toggle('menu-open'); menu.setAttribute('aria-expanded',String(active)); });
const search = $('#search'), level = $('#level-filter');
if (search && level) {
  const filter = ()=> { let found=0; $$('[data-row]').forEach(r=>{r.hidden = !r.querySelector('td').textContent.toLowerCase().includes(search.value.toLowerCase().trim()) || !!level.value && r.dataset.level!==level.value; if (!r.hidden) found++; }); $('#filter-empty').hidden = found>0 || !$$('[data-row]').length; };
  search.addEventListener('input',filter); level.addEventListener('change',filter);
}
const verify = $('#verify-form');
if (verify) {
  const doc = $('#verify-doc'), version = $('#verify-version'), file = $('#verify-file'), result = $('#verify-result'), receipt = $('#receipt');
  let versions = [], last, serial=0;
  const baselineExport = $('#baseline-export');
  function updateBaseline() {
    const available = !version.disabled && versions.some(v => String(v.number) === version.value);
    baselineExport.hidden = !available;
    if (available) baselineExport.href = `/exports/baseline/${doc.value}/${version.value}.json`;
    else baselineExport.removeAttribute('href');
  }
  function clear() { last=null; receipt.hidden=true; feedback(result); }
  async function refresh() {
    clear(); const turn=++serial; versions=[]; version.replaceChildren(new Option('Choose a document first','')); version.disabled = true; updateBaseline();
    if (!doc.value) return;
    try {
      const response = await api(`/api/documents/${doc.value}`);
      if (turn!==serial) return;
      versions=response.versions;
      version.replaceChildren(...versions.map(v=>new Option(`Version ${v.number} — ${v.filename}`,String(v.number))));
      version.disabled=false; updateBaseline();
    } catch (e) { if(turn===serial) feedback(result,e.message,'bad'); }
  }
  doc.addEventListener('change', refresh); version.addEventListener('change',()=>{ clear(); updateBaseline(); }); file.addEventListener('change',clear);
  const selected=new URLSearchParams(location.search).get('document'); if ([...doc.options].some(o=>o.value===selected)) { doc.value=selected; refresh(); }
  verify.addEventListener('submit',async event=>{
    event.preventDefault(); clear(); const current=versions.find(v=>String(v.number)===version.value), currentFile=file.files[0], baseline=doc.value;
    if (!current) return feedback(result,'Choose a registered version first.','bad');
    lock(verify,true);
    try {
      const actual=await digest(currentFile);
      if (baseline!==doc.value || String(current.number)!==version.value || currentFile!==file.files[0]) return;
      const matched=actual===current.digest;
      last={format:'foliomark.comparison.v1', local_time:new Date().toISOString(), document_id:Number(baseline), version:current.number, compared_filename:currentFile.name, bytes:currentFile.size, algorithm:'SHA-256', expected:current.digest, observed:actual, match:matched, signed:false};
      feedback(result,matched?'Match — this file matches the selected version.':'Mismatch — this file differs from the selected version.',matched?'good':'bad'); receipt.hidden=false;
    } catch(e) { feedback(result,e.message,'bad'); } finally { lock(verify,false); }
  });
  receipt.addEventListener('click',()=>{
    if (!last) return;
    const objectUrl=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)+'\n'],{type:'application/json'}));
    const a=node('a'); a.href=objectUrl; a.download='foliomark-comparison.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(objectUrl),3000);
  });
}
