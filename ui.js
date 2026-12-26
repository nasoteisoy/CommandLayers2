/* Command Layers 2 - lean command chain: Battalion > Company > Platoon */
(function () {
  'use strict';
  const CL = window.CL;
  if (!CL) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const NAMES = {
    seize: 'Seize', clear: 'Clear', hold: 'Hold', screen: 'Screen', recon: 'Recon', withdraw: 'Withdraw', regroup: 'Regroup',
    sbf: 'Support', reserve: 'Reserve', assault: 'Assault', cutoff: 'Cut-off', move: 'Move', suppress: 'Suppress', overwatch: 'Overwatch'
  };
  const UI = { playerSide: 'GB', openCoy: new Set(), openPl: new Set(), panel: 'orders' };

  function typeName(t) { return NAMES[t] || ((CL.T[t] && CL.T[t][1]) || t || '-'); }
  function bns() { return UI.playerSide === 'DE' && CL.S.mirror ? CL.DBNS : CL.BNS; }
  function unitName(n) {
    if (!n) return 'Unit';
    if (n.level === 'bn') {
      const m = String(n.id).match(/^([BD])(\d)$/);
      const ord = m ? (m[2] === '1' ? '1st' : m[2] === '2' ? '2nd' : '3rd') : n.id;
      return ord + ' Battalion';
    }
    if (n.level === 'coy') return String(n.id) + ' Company';
    if (n.level === 'pl') {
      const u = CL.S.U[n.id];
      const pn = u && u.pn ? u.pn : '';
      return (pn ? pn + ' ' : '') + 'Platoon';
    }
    return CL.nodeName(n);
  }
  function hpOf(n) {
    try { return Math.round(CL.strength(CL.unitsUnder(n)) * 100); } catch (e) { return 100; }
  }
  function hpCls(p) { return p >= 70 ? '' : p >= 40 ? ' mid' : ' low'; }

  function objSelect(n) {
    const ds = CL.dispSpec(n);
    const types = (CL.TYPES[n.level] || []).slice();
    if (ds.type && !types.includes(ds.type)) types.push(ds.type);
    return '<select data-lact="type" data-nid="' + n.id + '" aria-label="Objective">' + types.map(t =>
      '<option value="' + t + '"' + (t === ds.type ? ' selected' : '') + '>' + esc(typeName(t)) + '</option>'
    ).join('') + '</select>';
  }
  function tgtSelect(n) {
    const ds = CL.dispSpec(n);
    const cur = ds.target ? CL.tName(ds.target) : '';
    const here = CL.nodePos(n);
    const feats = CL.FEATS.slice().sort((a, b) => Math.hypot(a.x - (here.x || 0), a.y - (here.y || 0)) - Math.hypot(b.x - (here.x || 0), b.y - (here.y || 0)));
    const opts = ['<option value="__map">Map Pick</option>'].concat(feats.map(f =>
      '<option value="' + f.id + '"' + (cur === f.name ? ' selected' : '') + '>' + esc(f.name) + '</option>'
    ));
    if (cur && !feats.some(f => f.name === cur)) opts.push('<option selected>' + esc(cur) + '</option>');
    return '<select data-lact="target" data-nid="' + n.id + '" aria-label="Target">' + opts.join('') + '</select>';
  }
  function row(n, extraBtn) {
    const hp = hpOf(n);
    return '<div class="urow lv-' + n.level + (CL.S.sel === n.id ? ' sel' : '') + '">' +
      '<button class="nm" data-lact="toggle" data-nid="' + n.id + '">' + (extraBtn || '') + '<span>' + esc(unitName(n)) + '</span></button>' +
      objSelect(n) + tgtSelect(n) +
      '<div class="hp' + hpCls(hp) + '" title="Health ' + hp + '%"><i style="width:' + hp + '%"></i></div>' +
    '</div>';
  }

  function renderChain() {
    if (UI.panel === 'reqs') { CL.S.tab = 'reqs'; $('pOrders').hidden = true; $('pReqs').hidden = false; $('pFeed').hidden = true; return; }
    $('pOrders').hidden = false; $('pReqs').hidden = true; $('pFeed').hidden = true;
    let h = '<div class="chain-h"><span>Unit</span><span>Objective</span><span>Target</span><span>Health</span></div><div class="chain">';
    for (const B of bns()) {
      const bn = CL.S.nodes[B.id];
      if (!bn) continue;
      h += row(bn, '');
      for (const cid of bn.kids) {
        const cn = CL.S.nodes[cid];
        if (!cn || !cn.type) continue;
        const open = UI.openCoy.has(cid);
        h += row(cn, '<span>' + (open ? 'v' : '>') + '</span>');
        if (!open) continue;
        for (const pid of cn.kids) {
          const pn = CL.S.nodes[pid];
          if (!pn || !pn.type) continue;
          h += row(pn, '');
        }
      }
    }
    h += '</div>';
    $('pOrders').innerHTML = h;
  }

  function applyEdit(nid, patch) {
    const n = CL.S.nodes[nid];
    if (!n) return;
    const prev = CL.S.pov;
    CL.S.pov = n.side || 'GB';
    if (CL.S.phase === 'plan' || (window.CLOnline && window.CLOnline.isPlanning())) {
      CL.applyProp(n, Object.assign({}, CL.dispSpec(n), patch), 'you');
    } else {
      CL.proposeEdit(n, patch, { lock: true });
    }
    CL.S.pov = prev;
    CL.S.sel = nid;
    CL.renderAll();
  }

  function onPanel(e) {
    const sel = e.target.closest('select[data-lact]');
    if (sel) return;
    const el = e.target.closest('[data-lact]');
    if (!el) return;
    e.stopPropagation();
    const nid = el.dataset.nid;
    const n = CL.S.nodes[nid];
    if (!n) return;
    if (el.dataset.lact === 'toggle') {
      CL.S.sel = nid;
      if (n.level === 'coy') { if (UI.openCoy.has(nid)) UI.openCoy.delete(nid); else UI.openCoy.add(nid); }
      if (n.level === 'bn') {
        const allOpen = n.kids.every(k => UI.openCoy.has(k));
        n.kids.forEach(k => { if (allOpen) UI.openCoy.delete(k); else UI.openCoy.add(k); });
      }
      CL.renderAll();
    }
  }
  $('pane').addEventListener('click', onPanel, true);
  $('pane').addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-lact]');
    if (!sel) return;
    e.stopPropagation();
    const nid = sel.dataset.nid;
    if (sel.dataset.lact === 'type') { applyEdit(nid, { type: sel.value }); return; }
    if (sel.dataset.lact === 'target') {
      if (sel.value === '__map') {
        CL.S.sel = nid;
        CL.S.pickMode = true;
        if (CL.S.sheet === 'full') CL.S.sheet = 'half';
        CL.renderAll();
        return;
      }
      const f = CL.FEAT[sel.value];
      if (f) applyEdit(nid, { target: { x: f.x, y: f.y } });
    }
  }, true);

  function drawArrows(cx, w2s) {
    if (CL.S.phase !== 'plan') return;
    cx.save();
    for (const B of bns()) {
      const n = CL.S.nodes[B.id];
      if (!n || !n.target) continue;
      const pos = CL.nodePos(n);
      if (!pos || !pos.x) continue;
      const [x0, y0] = w2s(pos.x, pos.y);
      const [x1, y1] = w2s(n.target.x, n.target.y);
      const dx = x1 - x0, dy = y1 - y0;
      if (Math.hypot(dx, dy) < 18) continue;
      const sel = CL.S.sel === B.id;
      const col = sel ? '#e0c36a' : 'rgba(150,180,220,.85)';
      const ang = Math.atan2(dy, dx);
      cx.strokeStyle = col; cx.lineWidth = sel ? 2.4 : 1.6; cx.setLineDash([7, 5]);
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1 - Math.cos(ang) * 10, y1 - Math.sin(ang) * 10); cx.stroke();
      cx.setLineDash([]);
    }
    cx.restore();
  }

  const SPEEDS = [1, 2, 4];
  function syncSpeed() {
    const b = $('bSpeed');
    if (!b) return;
    const s = CL.S.speed || 4;
    const near = SPEEDS.reduce((a, c) => Math.abs(c - s) < Math.abs(a - s) ? c : a, SPEEDS[0]);
    b.textContent = near + 'x';
  }
  $('bSpeed').onclick = () => {
    const cur = CL.S.speed || 4;
    let i = SPEEDS.findIndex(s => Math.abs(s - cur) < 0.2);
    i = (i + 1) % SPEEDS.length;
    CL.setSpeedV(CL.speedToV(SPEEDS[i]));
    syncSpeed();
  };
  $('bResetTop').onclick = () => { CL.restart(CL.S.seed); };
  $('pickCancel').onclick = () => { CL.S.pickMode = false; CL.renderAll(); };

  function syncPick() {
    const b = $('pickBanner');
    if (!b) return;
    if (CL.S.pickMode && CL.S.sel && CL.S.nodes[CL.S.sel]) {
      $('pickText').textContent = 'Tap the map to set the target for ' + unitName(CL.S.nodes[CL.S.sel]);
      b.hidden = false;
    } else b.hidden = true;
  }
  function syncStrip() {
    const strip = $('strip');
    if (!strip) return;
    const open = CL.S.reqs.filter(r => r.status === 'open').length;
    const last = CL.S.feed.length ? CL.S.feed[CL.S.feed.length - 1].text : '';
    if (UI.panel === 'reqs') {
      strip.innerHTML = '<span class="stxt">Requests</span><button id="stripBack">Back to Orders</button>';
      $('stripBack').onclick = () => { UI.panel = 'orders'; CL.S.tab = 'orders'; CL.renderAll(); };
      return;
    }
    strip.innerHTML = '<span class="stxt">' + esc(last) + '</span>' + (open ? '<button id="stripReq">Requests ' + open + '</button>' : '');
    if ($('stripReq')) $('stripReq').onclick = () => { UI.panel = 'reqs'; CL.S.tab = 'reqs'; CL.renderAll(); };
  }

  CL.renderOrdersCustom = renderChain;
  CL.onDrawOverlay = drawArrows;
  CL.onRender = () => {
    syncPick();
    syncStrip();
    syncSpeed();
    const bp = $('bPlay');
    if (bp) bp.textContent = CL.S.phase === 'plan' ? 'Play' : (CL.S.paused ? 'Play' : 'Pause');
    if (window.CLOnline && window.CLOnline.syncBar) window.CLOnline.syncBar();
  };

  window.CLUI = {
    UI,
    setPlayerSide(side) { UI.playerSide = side === 'DE' ? 'DE' : 'GB'; CL.renderAll(); }
  };

  // Companies start visible under each battalion; platoons open when a company is tapped.
  // Platoons stay collapsed until a company is tapped.
  if (!CL.S.sel) CL.S.sel = 'B1';
  CL.renderAll();
})();
