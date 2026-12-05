/* Locale dictionaries; scientific data remains independent. */
window.i18n = (() => {
  const supported = ['en','pt-BR','it'];
  let lang='en', dictionaries={};
  const key='teas-triangle.language';
  function t(k,vars={}) { return (dictionaries[lang]?.[k] ?? dictionaries.en?.[k] ?? k).replace(/\{(\w+)\}/g,(m,k)=>String(vars[k]??m)); }
  function apply() {
    document.documentElement.lang=lang; document.title=t('title');
    document.querySelectorAll('[data-i18n]').forEach(e=>e.textContent=t(e.dataset.i18n));
    document.querySelectorAll('[data-i18n-placeholder]').forEach(e=>e.placeholder=t(e.dataset.i18nPlaceholder));
    document.querySelectorAll('[data-i18n-aria]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.i18nAria)));
  }
  async function init() {
    dictionaries=Object.fromEntries(await Promise.all(supported.map(async l=>{const r=await fetch(`locales/${l}.json`);if(!r.ok)throw Error('Locale unavailable');return [l,await r.json()];})));
    let saved;try{saved=localStorage.getItem(key);}catch(e){}
    const browser=(navigator.language||'en').toLowerCase();
    lang=supported.includes(saved)?saved:browser.startsWith('pt')?'pt-BR':browser.startsWith('it')?'it':'en';
    const select=document.getElementById('languageSelect');select.value=lang;apply();select.disabled=false;
    select.addEventListener('change',()=>{lang=select.value;try{localStorage.setItem(key,lang);}catch(e){}apply();document.dispatchEvent(new Event('teas-language-change'));});
  }
  return {init,t,get lang(){return lang;}};
})();
