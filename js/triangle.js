
(() => {
  const t = window.i18n.t;
  const state = {
    solvents: [],
    classes: [],
    selected: new Set(),
    focusedId: null,
    mix: [null, null, null],
    mixPercents: [0, 0, 0]
  };

  const svg = document.getElementById('teasTriangle');
  const tooltip = document.getElementById('triangleTooltip');
  const search = document.getElementById('solventSearch');
  const classFilter = document.getElementById('classFilter');
  const list = document.getElementById('solventList');

  const W = 760, H = 690;
  const A = {x: 85, y: 610};   // Fh 100
  const B = {x: 675, y: 610};  // Fd 100
  const C = {x: 380, y: 92};   // Fp 100

  const ns = 'http://www.w3.org/2000/svg';
  const el = (name, attrs={}) => {
    const node = document.createElementNS(ns, name);
    Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k, String(v)));
    return node;
  };

  // Barycentric mapping: Fh -> A, Fd -> B, Fp -> C
  function xy(fd, fp, fh) {
    const s = Number(fd) + Number(fp) + Number(fh);
    return {
      x: (A.x*fh + B.x*fd + C.x*fp) / s,
      y: (A.y*fh + B.y*fd + C.y*fp) / s
    };
  }

  function lineForConstant(component, value) {
    const v = value;
    if (component === 'fp') {
      return [xy(100-v, v, 0), xy(0, v, 100-v)];
    }
    if (component === 'fd') {
      return [xy(v, 100-v, 0), xy(v, 0, 100-v)];
    }
    return [xy(100-v, 0, v), xy(0, 100-v, v)];
  }

  function text(x,y,label, cls, anchor='middle') {
    const t = el('text', {x, y, class: cls, 'text-anchor': anchor});
    t.textContent = label;
    return t;
  }

  function drawBase() {
    svg.innerHTML = '';
    const gridG = el('g', {id:'gridGroup'});
    const border = el('polygon', {
      points: `${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`,
      class:'teas-border'
    });
    svg.appendChild(border);

    for (let v=10; v<100; v+=10) {
      ['fd','fp','fh'].forEach(comp => {
        const [p1,p2] = lineForConstant(comp, v);
        gridG.appendChild(el('line', {x1:p1.x,y1:p1.y,x2:p2.x,y2:p2.y,class:'teas-grid'}));
      });
    }
    svg.appendChild(gridG);

    svg.appendChild(text(380, 675, 'Fd', 'teas-axis-label'));
    svg.appendChild(text(716, 370, 'Fp', 'teas-axis-label'));
    svg.appendChild(text(44, 370, 'Fh', 'teas-axis-label'));

    for (let v=0; v<=100; v+=10) {
      const pFd = xy(v,0,100-v);
      svg.appendChild(text(pFd.x, pFd.y+23, String(v), 'teas-tick'));

      if (v>0 && v<100) {
        const pFp = xy(100-v,v,0);
        svg.appendChild(text(pFp.x+19, pFp.y+4, String(v), 'teas-tick','start'));
        const pFh = xy(0,100-v,v);
        svg.appendChild(text(pFh.x-19, pFh.y+4, String(v), 'teas-tick','end'));
      }
    }

    svg.appendChild(el('g',{id:'mixLayer'}));
    svg.appendChild(el('g',{id:'pointsLayer'}));
  }

  function normalizeSearchText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function filteredSolvents() {
    const q = normalizeSearchText(
      search.value.trim()
    );
    const cls = classFilter.value;
    return state.solvents.filter(s => {
      const text = normalizeSearchText(
        [
          s.name_en, s.name_pt, s.name_it, s.name,
          s.common_name_pt,
          s.acronym
        ]
          .filter(Boolean)
          .join(' ')
      );
      return (!q || text.includes(q)) && (!cls || String(s.class_id) === cls);
    });
  }

  function renderList() {
    const items = filteredSolvents();
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = '<p class="muted">'+t('noSolvents')+'</p>';
      return;
    }
    items.forEach(s => {
      const row = document.createElement('label');
      row.className = 'solvent-item';
      const checked = state.selected.has(Number(s.id));
      row.innerHTML = `
        <input type="checkbox" ${checked ? 'checked' : ''}>
        <span class="solvent-item-main">
          <span class="solvent-item-name"></span>
          <span class="solvent-item-meta">Fd ${fmt(s.fd)} · Fp ${fmt(s.fp)} · Fh ${fmt(s.fh)}</span>
        </span>`;
      const technicalName =
        String(
          s.name || ''
        ).trim();

      const commonName =
        String(
          ''
        ).trim();

      const acronym =
        String(
          s.acronym || ''
        ).trim();

      const hasUsefulCommonName =
        commonName &&
        (
          !acronym ||
          commonName.toLowerCase() !==
            acronym.toLowerCase()
        );

      const displayName =
        hasUsefulCommonName
          ? commonName
          : technicalName;

      row.querySelector(
        '.solvent-item-name'
      ).textContent = displayName;

      row.querySelector('input').addEventListener('change', e => {
        const id = Number(s.id);

        if (e.target.checked) {
          state.selected.add(id);
          state.focusedId = id;
          showDetails(s);
        } else {
          state.selected.delete(id);

          if (state.focusedId === id) {
            const remainingIds = [...state.selected];

            if (remainingIds.length) {
              const fallbackId = remainingIds[remainingIds.length - 1];
              const fallback = state.solvents.find(
                solvent => Number(solvent.id) === fallbackId
              );

              state.focusedId = fallbackId;

              if (fallback) {
                showDetails(fallback);
              }
            } else {
              state.focusedId = null;
              resetDetails();
            }
          }
        }

        renderPoints();
      });
      row.querySelector('.solvent-item-main').addEventListener('click', () => {
        state.focusedId = Number(s.id);
        showDetails(s);
        renderPoints();
      });
      list.appendChild(row);
    });
  }

  function groupsForSelected() {
    const map = new Map();
    state.solvents
      .filter(s => state.selected.has(Number(s.id)))
      .forEach(s => {
        const key = `${Number(s.fd).toFixed(3)}|${Number(s.fp).toFixed(3)}|${Number(s.fh).toFixed(3)}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(s);
      });
    return [...map.values()];
  }

  function pointHue(classId) {
    // deterministic hue, not a semantic risk scale
    return (Number(classId) * 47) % 360;
  }

  function renderPoints() {
    const layer = document.getElementById('pointsLayer');
    layer.innerHTML = '';
    groupsForSelected().forEach(group => {
      const s = group[0];
      const p = xy(Number(s.fd), Number(s.fp), Number(s.fh));
      const g = el('g');
      const c = el('circle', {
        cx:p.x, cy:p.y, r:9,
        class:`solvent-point ${group.some(x => Number(x.id)===state.focusedId) ? 'selected':''}`,
        fill:`hsl(${pointHue(s.class_id)} 48% 48%)`
      });
      g.appendChild(c);
      if (group.length > 1) {
        const ct = text(p.x, p.y+3.5, String(group.length), 'overlap-count');
        g.appendChild(ct);
      }
      g.addEventListener('mouseenter', ev => showTooltip(ev, group));
      g.addEventListener('mousemove', ev => moveTooltip(ev));
      g.addEventListener('mouseleave', hideTooltip);
      g.addEventListener('click', () => {
        state.focusedId = Number(group[0].id);
        showDetails(group[0], group);
        renderPoints();
      });
      layer.appendChild(g);
    });
    renderMixture();
  }

  function showTooltip(ev, group) {
    const first = group[0];
    tooltip.hidden = false;
    tooltip.innerHTML = `<strong>${escapeHtml(group.map(x=>x.name).join(', '))}</strong><br>Fd ${fmt(first.fd)} · Fp ${fmt(first.fp)} · Fh ${fmt(first.fh)}${group.length>1?`<br>${t('overlap',{n:group.length})}`:''}`;
    moveTooltip(ev);
  }
  function moveTooltip(ev) {
    const wrap = svg.parentElement.getBoundingClientRect();
    tooltip.style.left = `${ev.clientX - wrap.left + 14}px`;
    tooltip.style.top = `${ev.clientY - wrap.top + 14}px`;
  }
  function hideTooltip(){ tooltip.hidden = true; }

  function resetDetails() {
    document.getElementById('detailsEmpty').hidden = false;
    document.getElementById('detailsContent').hidden = true;
  }

  function showDetails(s, group=null) {
    document.getElementById('detailsEmpty').hidden = true;
    document.getElementById('detailsContent').hidden = false;
    document.getElementById('detailName').textContent = group && group.length>1
      ? t('samePosition',{name:s.name,n:group.length-1})
      : s.name;
    document.getElementById('detailClass').textContent = s.class_name;
    document.getElementById('detailFd').textContent = fmt(s.fd);
    document.getElementById('detailFp').textContent = fmt(s.fp);
    document.getElementById('detailFh').textContent = fmt(s.fh);
    document.getElementById('detailDd').textContent = nullableFmt(s.dd);
    document.getElementById('detailDp').textContent = nullableFmt(s.dp);
    document.getElementById('detailDh').textContent = nullableFmt(s.dh);
    document.getElementById('detailDt').textContent = nullableFmt(s.dt);
    document.getElementById('detailTeasSource').textContent = t('teasSource',{source:s.teas_source || '—'});
    document.getElementById('detailHansenSource').textContent = t('hansenSource',{source:s.hansen_source || '—'});
  }

  function populateMixSelects() {
    const sorted = [...state.solvents].sort((a,b)=>a.name.localeCompare(b.name));
    document.querySelectorAll('.mix-solvent').forEach(sel => {
      const value = sel.value;
      const first = sel.options[0].outerHTML;
      sel.innerHTML = first + sorted.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
      sel.value=value;
    });
  }

  function updateMixState() {
    document.querySelectorAll('.mix-solvent').forEach((sel,i)=> state.mix[i] = sel.value ? Number(sel.value) : null);
    document.querySelectorAll('.mix-percent').forEach((inp,i)=> state.mixPercents[i] = Number(inp.value || 0));
    renderMixture();
  }

  function currentMixture() {
    const parts = state.mix.map((id,i)=>({
      solvent: state.solvents.find(s=>Number(s.id)===id),
      pct: state.mixPercents[i]
    })).filter(p=>p.solvent);
    const total = parts.reduce((a,p)=>a+p.pct,0);
    if (!parts.length || parts.some(p => !Number.isFinite(p.pct) || p.pct < 0 || p.pct > 100) || new Set(parts.map(p=>p.solvent.id)).size !== parts.length || state.mix.some((id,i)=>id===null && state.mixPercents[i]!==0) || Math.abs(total-100)>0.05) return {valid:false,total,parts};
    const fd = parts.reduce((a,p)=>a+Number(p.solvent.fd)*p.pct/100,0);
    const fp = parts.reduce((a,p)=>a+Number(p.solvent.fp)*p.pct/100,0);
    const fh = parts.reduce((a,p)=>a+Number(p.solvent.fh)*p.pct/100,0);
    return {valid:true,total,parts,fd,fp,fh};
  }

  function svgPointFromEvent(ev) {
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;

    const matrix = svg.getScreenCTM();

    if (!matrix) {
      return null;
    }

    return pt.matrixTransform(matrix.inverse());
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function closestPointOnSegment(p, a, b) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;

    if (len2 === 0) {
      return { x: a.x, y: a.y, t: 0 };
    }

    const t = clamp01(
      ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2
    );

    return {
      x: a.x + abx * t,
      y: a.y + aby * t,
      t
    };
  }

  function barycentricWeights(p, a, b, c) {
    const v0x = b.x - a.x;
    const v0y = b.y - a.y;
    const v1x = c.x - a.x;
    const v1y = c.y - a.y;
    const v2x = p.x - a.x;
    const v2y = p.y - a.y;

    const d00 = v0x * v0x + v0y * v0y;
    const d01 = v0x * v1x + v0y * v1y;
    const d11 = v1x * v1x + v1y * v1y;
    const d20 = v2x * v0x + v2y * v0y;
    const d21 = v2x * v1x + v2y * v1y;

    const denom = d00 * d11 - d01 * d01;

    if (Math.abs(denom) < 1e-12) {
      return null;
    }

    const v = (d11 * d20 - d01 * d21) / denom;
    const w = (d00 * d21 - d01 * d20) / denom;
    const u = 1 - v - w;

    return [u, v, w];
  }

  function closestPointInsideTriangle(p, a, b, c) {
    const weights = barycentricWeights(p, a, b, c);

    if (
      weights &&
      weights[0] >= 0 &&
      weights[1] >= 0 &&
      weights[2] >= 0
    ) {
      return {
        x: p.x,
        y: p.y,
        weights
      };
    }

    const ab = closestPointOnSegment(p, a, b);
    const bc = closestPointOnSegment(p, b, c);
    const ca = closestPointOnSegment(p, c, a);

    const candidates = [
      {
        x: ab.x,
        y: ab.y,
        weights: [1 - ab.t, ab.t, 0]
      },
      {
        x: bc.x,
        y: bc.y,
        weights: [0, 1 - bc.t, bc.t]
      },
      {
        x: ca.x,
        y: ca.y,
        weights: [ca.t, 0, 1 - ca.t]
      }
    ];

    candidates.sort((p1, p2) => {
      const d1 = (p1.x - p.x) ** 2 + (p1.y - p.y) ** 2;
      const d2 = (p2.x - p.x) ** 2 + (p2.y - p.y) ** 2;
      return d1 - d2;
    });

    return candidates[0];
  }

  function applyMixturePercentages(values) {
    const weights = values.map(v => Math.max(0,v));
    const total = weights.reduce((a,b)=>a+b,0);
    if (!total) return;
    const exact = weights.map(v=>v/total*1000);
    const units = exact.map(Math.floor);
    const order = exact.map((v,i)=>i).sort((a,b)=>(exact[b]-units[b])-(exact[a]-units[a]));
    const remainder = 1000-units.reduce((a,b)=>a+b,0);
    for(let i=0;i<remainder;i++) units[order[i]]++;
    let j=0;
    document.querySelectorAll('.mix-percent').forEach((input,i)=>{
      const active=state.mix[i]!==null;
      state.mixPercents[i]=active ? units[j++]/10 : 0;
      input.value=active ? state.mixPercents[i].toFixed(1) : '';
    });
  }

  function renderMixture() {
    const layer = document.getElementById('mixLayer');
    if (!layer) return;
    layer.innerHTML = '';
    const m = currentMixture();
    const status = document.getElementById('mixStatus');
    if (!m.valid) {
      document.getElementById('mixFd').textContent = '—';
      document.getElementById('mixFp').textContent = '—';
      document.getElementById('mixFh').textContent = '—';
      status.className = 'mix-status';
      status.textContent = m.parts.length ? t('currentTotal',{total:fmt(m.total)}) : t('mixStatus');
      return;
    }
    document.getElementById('mixFd').textContent = fmt(m.fd);
    document.getElementById('mixFp').textContent = fmt(m.fp);
    document.getElementById('mixFh').textContent = fmt(m.fh);
    status.className = 'mix-status ok';
    status.textContent = t('validMix');

    const componentPoints = m.parts.map(p=>xy(Number(p.solvent.fd),Number(p.solvent.fp),Number(p.solvent.fh)));

    if (componentPoints.length >= 2) {
      const path = componentPoints.map((p,i)=>`${i?'L':'M'} ${p.x} ${p.y}`).join(' ') + (componentPoints.length===3?' Z':'');
      layer.appendChild(el('path',{d:path,class:'mix-path'}));
    }

    m.parts.forEach((part, i) => {
      const point = componentPoints[i];

      const endpoint = el('circle', {
        cx: point.x,
        cy: point.y,
        r: 7,
        class: 'mix-endpoint',
        fill: `hsl(${pointHue(part.solvent.class_id)} 48% 48%)`
      });

      endpoint.addEventListener('mouseenter', ev => {
        tooltip.hidden = false;
        tooltip.innerHTML =
          `<strong>${escapeHtml(part.solvent.name)}</strong>` +
          `<br>Fd ${fmt(part.solvent.fd)} · Fp ${fmt(part.solvent.fp)} · Fh ${fmt(part.solvent.fh)}` +
          `<br>${t('ofMix',{pct:fmt(part.pct)})}`;
        moveTooltip(ev);
      });

      endpoint.addEventListener('mousemove', moveTooltip);
      endpoint.addEventListener('mouseleave', hideTooltip);

      layer.appendChild(endpoint);
    });

    const p = xy(m.fd,m.fp,m.fh);
    const diamond = el('polygon',{
      points:`${p.x},${p.y-11} ${p.x+11},${p.y} ${p.x},${p.y+11} ${p.x-11},${p.y}`,
      class:'mix-point'
    });

    diamond.style.cursor = m.parts.length >= 2 ? 'grab' : 'default';

    diamond.addEventListener('mouseenter', ev => {
      tooltip.hidden = false;
      tooltip.innerHTML =
        `<strong>${t('mixture')}</strong>` +
        `<br>Fd ${fmt(m.fd)} · Fp ${fmt(m.fp)} · Fh ${fmt(m.fh)}` +
        (m.parts.length >= 2 ? `<br>${t('drag')}` : '');
      moveTooltip(ev);
    });

    diamond.addEventListener('mousemove', moveTooltip);
    diamond.addEventListener('mouseleave', hideTooltip);

    if (m.parts.length >= 2) {
      diamond.addEventListener('pointerdown', ev => {
        ev.preventDefault();

        svg.setPointerCapture(ev.pointerId);
        diamond.style.cursor = 'grabbing';
        hideTooltip();

        const onMove = moveEv => {
          const mouse = svgPointFromEvent(moveEv);

          if (!mouse) {
            return;
          }

          if (m.parts.length === 2) {
            const a = componentPoints[0];
            const b = componentPoints[1];

            const closest = closestPointOnSegment(mouse, a, b);

            applyMixturePercentages([
              (1 - closest.t) * 100,
              closest.t * 100
            ]);

          } else if (m.parts.length === 3) {
            const a = componentPoints[0];
            const b = componentPoints[1];
            const c = componentPoints[2];

            const closest = closestPointInsideTriangle(mouse, a, b, c);

            applyMixturePercentages(
              closest.weights.map(w => w * 100)
            );
          }

          renderMixture();
        };

        const onUp = upEv => {
          if (svg.hasPointerCapture(upEv.pointerId)) {
            svg.releasePointerCapture(upEv.pointerId);
          }

          diamond.style.cursor = 'grab';

          svg.removeEventListener('pointermove', onMove);
          svg.removeEventListener('pointerup', onUp);
          svg.removeEventListener('pointercancel', onUp);
        };

        svg.addEventListener('pointermove', onMove);
        svg.addEventListener('pointerup', onUp);
        svg.addEventListener('pointercancel', onUp);
      });
    }

    layer.appendChild(diamond);
    svg.appendChild(layer);
  }

  function fmt(v) {
    const n = Number(v);
    return new Intl.NumberFormat(window.i18n.lang,{maximumFractionDigits:1,useGrouping:false}).format(n);
  }
  function nullableFmt(v) { return v===null || v==='' ? '—' : fmt(v); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
  }

  function refreshLanguage() {
    const suffix=window.i18n.lang==='pt-BR'?'pt':window.i18n.lang;
    state.solvents.forEach(s=>{s.name=s['name_'+suffix]||s.name_en;s.class_name=suffix==='pt'?state.classes.find(c=>c.id===s.class_id).name_pt:s['class_name_'+suffix];});
    state.solvents.sort((a,b)=>a.name.localeCompare(b.name,window.i18n.lang));
    const cls=classFilter.value;
    classFilter.innerHTML=`<option value="">${t('allClasses')}</option>`+state.classes.map(c=>`<option value="${c.id}">${escapeHtml(c['name_'+suffix])}</option>`).join('');
    classFilter.value=cls;
    populateMixSelects(); hideTooltip(); renderList(); renderPoints();
    const focused=state.solvents.find(s=>Number(s.id)===state.focusedId);
    if(focused)showDetails(focused);
  }
  async function init() {
    drawBase();
    try {
      await window.i18n.init();
      const res = await fetch('data/solvents.json', {cache:'no-store'});
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Erro');
      state.solvents = data.solvents;
      state.classes = data.classes;
      refreshLanguage();
      document.addEventListener('teas-language-change',refreshLanguage);
      window.initMixtureStorage({solvents:state.solvents,currentMixture,updateMixState,fmt});

    } catch (e) {
      list.innerHTML = '<p class="muted">'+(t('loadError')==='loadError'?'Could not load application data.':t('loadError'))+'</p>';
    }
  }

  search.addEventListener('input', renderList);
  classFilter.addEventListener('change', renderList);
  document.getElementById('clearSelection').addEventListener('click', () => {
    state.selected.clear();
    state.focusedId = null;
    resetDetails();
    renderList();
    renderPoints();
  });
  document.getElementById('showGrid').addEventListener('change', e => {
    const g = document.getElementById('gridGroup');
    if (g) g.style.display = e.target.checked ? '' : 'none';
  });
  document.querySelectorAll('.mix-solvent,.mix-percent').forEach(x => x.addEventListener('input', updateMixState));
  document.getElementById('resetMixture').addEventListener('click', () => {
    document.querySelectorAll('.mix-solvent').forEach(s=>s.value='');
    document.querySelectorAll('.mix-percent').forEach(i=>i.value='');

    document.getElementById('mixName').value = '';

    const saveStatus =
      document.getElementById('mixSaveStatus');

    saveStatus.textContent = '';
    saveStatus.className = 'mix-save-status';

    state.mix=[null,null,null];
    state.mixPercents=[0,0,0];

    renderMixture();
  });


  init();
})();
