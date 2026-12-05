/* Browser-local mixture storage. Parameters are recomputed from the dataset. */
window.initMixtureStorage = function ({solvents, currentMixture, updateMixState, fmt}) {
  const t = window.i18n.t;
  const $ = id => document.getElementById(id);
  const key = 'teas-triangle.mixtures.v1';
  let records = [], editing = null;
  const status = (message, error=false) => { $('storageStatus').textContent = message; $('storageStatus').style.color = error ? '#a33b32' : ''; };
  const saveStatus = (message, error=false) => { $('mixSaveStatus').textContent = message; $('mixSaveStatus').className = 'mix-save-status ' + (error?'error':'ok'); };
  const uid = () => crypto.randomUUID();
  function validate(r) {
    if (!r || typeof r.name !== 'string' || !r.name.trim() || r.name.trim().length > 160 || !Array.isArray(r.components) || r.components.length < 2 || r.components.length > 3) throw Error(t('invalidMix'));
    const components = r.components.map(c => {
      if (!c || !Number.isInteger(c.solvent_id) || !solvents.some(s=>Number(s.id)===c.solvent_id) || typeof c.percentage !== 'number' || !Number.isFinite(c.percentage) || c.percentage < 0 || c.percentage > 100) throw Error(t('invalidComponent'));
      return {solvent_id:c.solvent_id, percentage:c.percentage};
    });
    if (new Set(components.map(c=>c.solvent_id)).size !== components.length || Math.abs(components.reduce((a,c)=>a+c.percentage,0)-100)>0.05 || components.filter(c=>c.percentage>0).length<2) throw Error(t('positiveMix'));
    return {id:typeof r.id==='string' && r.id ? r.id : uid(), name:r.name.trim(), components};
  }
  function persist(next) { localStorage.setItem(key, JSON.stringify(next)); records=next; render(); }
  function button(label, action) { const b=document.createElement('button'); b.type='button'; b.className='secondary-button'; b.textContent=label; b.addEventListener('click',action); return b; }
  function load(r) {
    $('mixName').value=r.name;
    document.querySelectorAll('.mix-solvent').forEach((s,i)=>s.value=r.components[i]?.solvent_id ?? '');
    document.querySelectorAll('.mix-percent').forEach((s,i)=>s.value=r.components[i]?.percentage ?? '');
    editing=r.id; $('saveMixture').textContent=t('updateMix'); updateMixState(); saveStatus(t('loaded')); $('mixName').scrollIntoView({block:'center'});
  }
  function render() {
    const list=$('savedMixturesList'); list.replaceChildren();
    const q=$('savedSearch').value.trim().toLowerCase();
    const visible=records.filter(r=>r.name.toLowerCase().includes(q));
    if (!visible.length) { const p=document.createElement('p'); p.className='muted'; p.textContent=q?t('noMatching'):t('noSaved'); list.append(p); }
    visible.forEach(r=>{
      const row=document.createElement('article'); row.className='saved-mixture-row';
      const info=document.createElement('div'), title=document.createElement('strong'), composition=document.createElement('p'), metrics=document.createElement('p');
      title.textContent=r.name; composition.textContent=r.components.map(c=>`${solvents.find(s=>Number(s.id)===c.solvent_id).name}: ${fmt(c.percentage)}%`).join(' · ');
      metrics.textContent=['fd','fp','fh'].map(k=>`${k[0].toUpperCase()+k[1]} ${fmt(r.components.reduce((a,c)=>a+Number(solvents.find(s=>Number(s.id)===c.solvent_id)[k])*c.percentage/100,0))}`).join(' · ');
      composition.className=metrics.className='muted'; info.append(title,composition,metrics);
      const actions=document.createElement('div'); actions.className='saved-mixture-actions'; actions.append(button(t('loadEdit'),()=>load(r)),button(t('delete'),()=>{if(!confirm(t('confirmDelete',{name:r.name})))return;try{persist(records.filter(x=>x.id!==r.id));if(editing===r.id)reset();status(t('deleted'));}catch(e){status(e.message,true);}})); row.append(info,actions); list.append(row);
    });
  }
  function reset(){editing=null;$('saveMixture').textContent=t('saveMix');}
  try { const raw=localStorage.getItem(key); if(raw){const parsed=JSON.parse(raw); if(!Array.isArray(parsed))throw Error(t('invalidStored')); records=parsed.map(validate); if(new Set(records.map(r=>r.id)).size!==records.length)throw Error(t('duplicateIds'));} } catch(e){status(t('readError',{error:e.message}),true);return;}
  $('saveMixture').disabled=false; $('savedSearch').disabled=false; $('exportMixtures').disabled=false; $('importMixtures').disabled=false;
  $('savedSearch').addEventListener('input',render); $('resetMixture').addEventListener('click',reset);
  $('saveMixture').addEventListener('click',()=>{try{if(!$('mixName').value.trim())throw Error(t('enterName'));const m=currentMixture();if(!m.valid)throw Error(t('enterValid')); const r=validate({id:editing||uid(),name:$('mixName').value,components:m.parts.map(p=>({solvent_id:Number(p.solvent.id),percentage:p.pct}))}); if(records.some(x=>x.id!==r.id&&x.name.toLowerCase()===r.name.toLowerCase()))throw Error(t('duplicateName')); persist([...records.filter(x=>x.id!==r.id),r]); editing=r.id;$('saveMixture').textContent=t('updateMix');saveStatus(t('saved'));}catch(e){saveStatus(e.message,true);}});
  $('exportMixtures').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,mixtures:records},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='teas-mixtures.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(t('exported'));});
  $('importMixtures').addEventListener('click',()=>$('importFile').click());
  $('importFile').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;const data=JSON.parse(await f.text());if(data.version!==1||!Array.isArray(data.mixtures))throw Error(t('unsupported'));const incoming=data.mixtures.map(validate);const next=[...records];let count=0;for(const r of incoming){if(next.some(x=>x.name.toLowerCase()===r.name.toLowerCase()))continue;next.push({...r,id:uid()});count++;}persist(next);status(t('imported',{count,skipped:incoming.length-count}));}catch(err){status(t('importError',{error:err.message}),true);}finally{e.target.value='';}});
  document.addEventListener('teas-language-change',()=>{render();$('saveMixture').textContent=t(editing?'updateMix':'saveMix');$('mixSaveStatus').textContent='';$('storageStatus').textContent='';});
  render();
};
