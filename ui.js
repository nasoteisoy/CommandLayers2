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
  const UI = { playerSide: 'GB', openCoy: new Set(), openPl: new Set(), panel: 'orders', cmdLevel: 'brigade', cmdUnit: 'B1' };

  function typeName(t) { return NAMES[t] || ((CL.T[t] && CL.T[t][1]) || t || '-'); }
  function bns() { return UI.playerSide === 'DE' && CL.S.mirror ? CL.DBNS : CL.BNS; }
  function unitName(n) {
    if (!n) return 'Unit';
    if (n.level === 'bde' || n.id === 'BRG') return 'Brigade';
    if (n.level === 'bn') {
      const m = String(n.id).match(/^([BD])(\d)$/);
      const ord = m ? (m[2] === '1' ? '1st' : m[2] === '2' ? '2nd' : '3rd') : n.id;
      return ord + ' Battalion';
    }
    if (n.level === 'coy') return String(n.id) + ' Company';
    if (n.level === 'pl') {
      const u = CL.S.U[n.id];
      const local = u && u.pn ? ((u.pn - 1) % 3) + 1 : '';
      return (n.coy || '') + '-' + local + ' Platoon';
    }
    if (n.level === 'sec') {
      const u = CL.S.U[n.id];
      return ((u && u.sn) || '') + ' Section';
    }
    return CL.nodeName(n);
  }
  function hpOf(n) {
    try { return Math.round(CL.strength(CL.unitsUnder(n)) * 100); } catch (e) { return 100; }
  }
  function hpCls(p) { return p >= 70 ? '' : p >= 40 ? ' mid' : ' low'; }

  function objSelect(n) {
    const ds = CL.dispSpec(n);
    const tac = n.vname ? ' · ' + String(n.vname).split(':')[0].trim() : '';
    return '<button class="pickbtn" data-lact="obj" data-nid="' + n.id + '" aria-label="Objective">' + esc(typeName(ds.type) + tac) + '</button>';
  }
  function tgtSelect(n) {
    const ds = CL.dispSpec(n);
    const cur = ds.target ? CL.tName(ds.target) : 'Set target';
    return '<button class="pickbtn tgtbtn" data-lact="target" data-nid="' + n.id + '" aria-label="Target">' + esc(cur) + '</button>';
  }
  function patternKey(level, type) {
    if (level === 'pl' && type === 'seize') return 'assault';
    return type;
  }
  function patternPreview(level, type) {
    const doc = CL.DOC;
    const block = doc && doc[level] && doc[level][patternKey(level, type)];
    const v = block && block.variants && block.variants[0];
    if (!v || !v.roles || !v.roles.length) return 'No sub-unit pattern';
    const sub = level === 'bn' ? 'Coy' : level === 'coy' ? 'Pl' : 'Sec';
    return v.roles.map((r, i) => (i + 1) + ' ' + sub + ' ' + typeName(r.type)).join(', ');
  }
  function variantsFor(level, type) {
    const doc = CL.DOC;
    const key = patternKey(level, type);
    const block = doc && doc[level] && doc[level][key];
    return (block && block.variants) || [];
  }
  function variantSummary(level, v) {
    const sub = level === 'bn' ? 'Coy' : level === 'coy' ? 'Pl' : 'Sec';
    return (v.roles || []).map((r, i) => (i + 1) + ' ' + sub + ': ' + typeName(r.type)).join(', ');
  }
  function openObjectivePicker(nid) {
    const n = CL.S.nodes[nid];
    if (!n) return;
    const ds = CL.dispSpec(n);
    const types = (CL.TYPES[n.level === 'bde' ? 'bn' : n.level] || []).slice();
    if (ds.type && !types.includes(ds.type)) types.push(ds.type);
    const level = n.level === 'bn' || n.level === 'coy' || n.level === 'pl' ? n.level : (n.level === 'sec' ? 'pl' : 'bn');
    const canVar = n.level === 'bn' || n.level === 'coy' || n.level === 'pl';
    const rows = types.map((t) => {
      const href = 'editor.html#' + level + ':' + patternKey(level, t);
      const vars = canVar ? variantsFor(level, t) : [];
      const open = UI.openObj === t;
      let h = '<div class="op-row' + (t === ds.type ? ' on' : '') + '">' +
        '<button class="op-pick" data-opick="' + t + '" data-nid="' + nid + '"><b>' + esc(typeName(t)) + '</b><small>' + esc(patternPreview(level, t)) + '</small></button>' +
        (canVar ? '<button class="op-exp" data-opexp="' + t + '" aria-label="Show tactics">' + vars.length + ' tactics ' + (open ? '▴' : '▾') + '</button>' : '') +
        '<button type="button" class="op-edit" data-liveedit="1" data-nid="' + nid + '" data-otype="' + t + '">Edit</button></div>';
      if (canVar && open) {
        h += '<div class="op-vars">' + vars.map((v) => {
          const nm = String(v.name || v.label || v.id).split(':')[0].trim();
          return '<div class="op-var"><button class="op-vpick" data-ovid="' + esc(v.id) + '" data-otype="' + t + '" data-nid="' + nid + '"><b>' + esc(nm) + '</b><small>' + esc(nm + ' — ' + variantSummary(level, v)) + '</small></button>' +
            '<button type="button" class="op-edit" data-liveedit="1" data-nid="' + nid + '" data-otype="' + t + '" data-ovid="' + esc(v.id) + '">Edit</button></div>';
        }).join('') + '</div>';
      }
      return h;
    }).join('');
    CL.openOv('<div class="op-head"><b>' + esc(unitName(n)) + '</b><button data-opclose="1">Close</button></div><div class="op-list">' + rows + '</div>', 'objpick');
    const box = $('ovBox');
    box.onclick = (e) => {
      const close = e.target.closest('[data-opclose]');
      if (close) { CL.closeOv(); return; }
      const live = e.target.closest('[data-liveedit]');
      if (live) {
        CL.closeOv();
        openLiveEditor(live.dataset.nid, live.dataset.otype, live.dataset.ovid || '');
        return;
      }
      const exp = e.target.closest('[data-opexp]');
      if (exp) { UI.openObj = UI.openObj === exp.dataset.opexp ? '' : exp.dataset.opexp; openObjectivePicker(nid); return; }
      const vp = e.target.closest('[data-ovid]');
      if (vp) {
        CL.closeOv();
        applyEdit(vp.dataset.nid, { type: vp.dataset.otype, vid: vp.dataset.ovid });
        return;
      }
      const pick = e.target.closest('[data-opick]');
      if (!pick) return;
      CL.closeOv();
      applyEdit(pick.dataset.nid, { type: pick.dataset.opick, vid: '' });
    };
  }
  function row(n, extraBtn) {
    const hp = hpOf(n);
    return '<div class="urow lv-' + n.level + (CL.S.sel === n.id ? ' sel' : '') + '">' +
      '<button class="nm" data-lact="toggle" data-nid="' + n.id + '">' + (extraBtn || '') + '<span>' + esc(unitName(n)) + '</span></button>' +
      objSelect(n) + tgtSelect(n) +
      '<div class="hp' + hpCls(hp) + '" title="Health ' + hp + '%"><i style="width:' + hp + '%"></i></div>' +
    '</div>';
  }

  function ensureBrigade() {
    if (!CL.S.nodes.BRG) {
      const b1 = CL.S.nodes.B1;
      CL.S.nodes.BRG = { id: 'BRG', level: 'bde', coy: 'BRG', parent: null, kids: ['B1', 'B2', 'B3'], type: (b1 && b1.type) || 'seize', target: b1 && b1.target ? { x: b1.target.x, y: b1.target.y } : null, pos: null, gate: null, prio: 1, aggr: 1, locked: false, manual: false, auto: false, status: 'planned', prog: 0, q: 50, coh: 90, notes: [], flash: 0, ghost: null, changedT: -99, shown: null, ignored: null, byYou: false, rejected: false, orig: null, t0: 0, e0: 0, done: false, side: 'GB', bn: 'BRG' };
    }
    return CL.S.nodes.BRG;
  }
  function applyBrigade(patch) {
    const br = ensureBrigade();
    if (patch.type) br.type = patch.type;
    if (patch.target) br.target = { x: patch.target.x, y: patch.target.y };
    br.manual = true;
    for (const id of ['B1', 'B2', 'B3']) {
      const bn = CL.S.nodes[id];
      if (!bn || bn.locked) continue;
      const next = Object.assign({}, CL.dispSpec(bn), { type: br.type || bn.type });
      if (br.target) next.target = { x: br.target.x, y: br.target.y };
      CL.applyProp(bn, next, 'you');
    }
  }
  function renderChain() {
    if (UI.panel === 'reqs') { CL.S.tab = 'reqs'; $('pOrders').hidden = true; $('pReqs').hidden = false; $('pFeed').hidden = true; return; }
    $('pOrders').hidden = false; $('pReqs').hidden = true; $('pFeed').hidden = true;
    let h = '<div class="chain-h"><span>Unit</span><span>Objective</span><span>Target</span><span>Health</span></div><div class="chain">';
    const level = UI.cmdLevel || 'brigade';
    if (level === 'brigade') {
      const br = ensureBrigade();
      h += row(br, '');
    }
    if (level === 'platoon') {
      const pn = CL.S.nodes[UI.cmdUnit];
      if (pn) {
        h += row(pn, '');
        for (const sid of pn.kids) {
          const sn = CL.S.nodes[sid];
          if (sn) h += row(sn, '');
        }
      }
    } else if (level === 'company') {
      const cn = CL.S.nodes[UI.cmdUnit];
      if (cn) {
        h += row(cn, '');
        for (const pid of cn.kids) {
          const p = CL.S.nodes[pid];
          if (!p) continue;
          const open = UI.openPl.has(pid);
          h += row(p, '<span>' + (open ? 'v' : '>') + '</span>');
          if (!open) continue;
          for (const sid of p.kids) {
            const sn = CL.S.nodes[sid];
            if (sn) h += row(sn, '');
          }
        }
      }
    } else if (level === 'battalion') {
      const bn = CL.S.nodes[UI.cmdUnit];
      if (bn) {
        h += row(bn, '');
        for (const cid of bn.kids) {
          const cn = CL.S.nodes[cid];
          if (!cn) continue;
          const open = UI.openCoy.has(cid);
          h += row(cn, '<span>' + (open ? 'v' : '>') + '</span>');
          if (!open) continue;
          for (const pid of cn.kids) {
            const p = CL.S.nodes[pid];
            if (p) h += row(p, '');
          }
        }
      }
    } else {
      for (const B of bns()) {
        const bn = CL.S.nodes[B.id];
        if (!bn) continue;
        h += row(bn, '');
        for (const cid of bn.kids) {
          const cn = CL.S.nodes[cid];
          if (!cn) continue;
          const open = UI.openCoy.has(cid);
          h += row(cn, '<span>' + (open ? 'v' : '>') + '</span>');
          if (!open) continue;
          for (const pid of cn.kids) {
            const pn = CL.S.nodes[pid];
            if (pn) h += row(pn, '');
          }
        }
      }
    }
    h += '</div>';
    $('pOrders').innerHTML = h;
  }

  function applyEdit(nid, patch) {
    if (nid === 'BRG') { applyBrigade(patch); CL.S.sel = 'BRG'; CL.renderAll(); return; }
    const n = CL.S.nodes[nid];
    if (!n) return;
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'vid')) {
      n.forceVid = patch.vid || '';
      patch = Object.assign({}, patch);
      delete patch.vid;
    }
    const prev = CL.S.pov;
    CL.S.pov = n.side || 'GB';
    if (CL.S.phase === 'plan' || (window.CLOnline && window.CLOnline.isPlanning())) {
      CL.applyProp(n, Object.assign({}, CL.dispSpec(n), patch), 'you');
    } else {
      CL.proposeEdit(n, patch, { lock: true });
    }
    CL.S.pov = prev;
    CL.S.sel = nid;
    if (UI.cmdLevel && UI.cmdLevel !== 'brigade') {
      n.locked = true;
      if (n.level === 'coy' || n.level === 'pl') {
        // keep the player's own sub-unit orders if they already set them
      }
    }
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
    if (el.dataset.lact === 'obj') { openObjectivePicker(nid); return; }
    if (el.dataset.lact === 'target') {
      CL.S.sel = nid;
      CL.S.pickMode = true;
      UI.sheetBeforePick = CL.S.sheet;
      UI.camBeforePick = { x: CL.cam.x, y: CL.cam.y, z: CL.cam.z, fit: CL.cam.fit };
      CL.S.sheet = 'min';
      CL.fitCam();
      CL.renderAll();
      return;
    }
    if (el.dataset.lact === 'toggle') {
      CL.S.sel = nid;
      if (n.level === 'coy') { if (UI.openCoy.has(nid)) UI.openCoy.delete(nid); else UI.openCoy.add(nid); }
      if (n.level === 'pl') { if (UI.openPl.has(nid)) UI.openPl.delete(nid); else UI.openPl.add(nid); }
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

  function drawPickRings(cx, w2s) {
    if (!CL.S.pickMode) return;
    cx.save();
    const box = CL.S.battleBox;
    for (const f of CL.FEATS) {
      if (f.start) continue;
      if (box && (f.x < box.x0 || f.x > box.x1 || f.y < box.y0 || f.y > box.y1)) continue;
      const [x, y] = w2s(f.x, f.y);
      cx.strokeStyle = 'rgba(232, 211, 138, .95)';
      cx.lineWidth = 2;
      cx.beginPath();
      cx.arc(x, y, Math.max(12, (f.r || 40) * (CL.cam.z || 1) * 0.55), 0, Math.PI * 2);
      cx.stroke();
    }
    cx.restore();
  }
  function drawArrows(cx, w2s) {
    drawPickRings(cx, w2s);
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
  function zoomBy(f) {
    const c = CL.cam;
    const zmin = Math.min(c.vw / CL.WW, c.vh / CL.WH) * 0.9;
    c.z = Math.max(zmin, Math.min(8, c.z * f));
    c.fit = false;
    CL.renderAll();
  }
  if ($('bZoomIn')) $('bZoomIn').onclick = () => zoomBy(1.35);
  if ($('bZoomOut')) $('bZoomOut').onclick = () => zoomBy(1 / 1.35);
  $('bResetTop').onclick = () => { CL.restart(CL.S.seed); };
  function restoreCamAfterPick() {
    const c = UI.camBeforePick;
    UI.camBeforePick = null;
    if (!c || !UI.cmdLevel || UI.cmdLevel === 'brigade') return;
    CL.cam.x = c.x; CL.cam.y = c.y; CL.cam.z = c.z; CL.cam.fit = c.fit;
  }
  $('pickCancel').onclick = () => {
    CL.S.pickMode = false;
    if (UI.sheetBeforePick) CL.S.sheet = UI.sheetBeforePick;
    restoreCamAfterPick();
    CL.renderAll();
  };
  // Target pick commits inside the map tap handler so pinch, wheel, and pan stay intact.
  CL.pickTargetAt = (wx, wy) => {
    if (!CL.S.pickMode || !CL.S.sel || !CL.S.nodes[CL.S.sel]) return false;
    let best = null, bd = 1e9;
    const box = CL.S.battleBox;
    for (const f of CL.FEATS) {
      if (box && (f.x < box.x0 || f.x > box.x1 || f.y < box.y0 || f.y > box.y1)) continue;
      const d = Math.hypot(f.x - wx, f.y - wy);
      if (d < bd) { bd = d; best = f; }
    }
    const target = best && bd <= 220 ? { x: best.x, y: best.y } : { x: wx, y: wy };
    const nid = CL.S.sel;
    CL.S.pickMode = false;
    if (UI.sheetBeforePick) CL.S.sheet = UI.sheetBeforePick;
    applyEdit(nid, { target });
    restoreCamAfterPick();
    CL.renderAll();
    return true;
  };

  function syncPick() {
    const b = $('pickBanner');
    if (!b) return;
    if (CL.S.pickMode && CL.S.sel && CL.S.nodes[CL.S.sel]) {
      $('pickText').textContent = 'Tap map to set target for ' + unitName(CL.S.nodes[CL.S.sel]);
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
    const lvName = UI.cmdLevel === 'battalion' ? 'Battalion' : UI.cmdLevel === 'company' ? 'Company' : UI.cmdLevel === 'platoon' ? 'Platoon' : 'Brigade';
    strip.innerHTML = '<span class="stxt">' + esc(last) + '</span><button id="stripLevel">Level: ' + lvName + '</button>' + (open ? '<button id="stripReq">Requests ' + open + '</button>' : '');
    if ($('stripLevel')) $('stripLevel').onclick = () => { if (window.CLOnline) window.CLOnline.openStartScreen(true); };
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

  function commandedIds() {
    const id = UI.cmdUnit;
    const n = CL.S.nodes[id];
    if (!n || UI.cmdLevel === 'brigade') return CL.BNS.map(b => b.id);
    const ids = [id];
    if (n.kids) ids.push(...n.kids);
    return ids;
  }
  function frameCommand() { CL.fitCam(); }
  const prevOverlay = CL.onDrawOverlay;
  CL.onDrawOverlay = (cx, w2s, cam, now) => {
    if (prevOverlay) prevOverlay(cx, w2s, cam, now);
    if (typeof LE !== 'undefined' && LE.open) drawLivePreview(cx, w2s);
    if (!UI.cmdLevel || UI.cmdLevel === 'brigade') return;
    const n = CL.S.nodes[UI.cmdUnit];
    if (!n) return;
    const p = CL.nodePos(n);
    if (!p || !p.x) return;
    const [x, y] = w2s(p.x, p.y);
    cx.save();
    cx.strokeStyle = '#8ec5ff';
    cx.lineWidth = 2;
    cx.beginPath();
    cx.arc(x, y, 18, 0, Math.PI * 2);
    cx.stroke();
    cx.restore();
  };


  function drawLivePreview(cx, w2s) {
    const unit = LE.nid && CL.S.nodes[LE.nid];
    if (!unit || !unit.kids) return;
    cx.save();
    unit.kids.forEach((kid, i) => {
      const sn = CL.S.nodes[kid];
      if (!sn) return;
      const from = CL.nodePos(sn);
      const ds = CL.dispSpec(sn);
      const to = ds.pos || ds.target;
      if (!from || !from.x || !to) return;
      const [x0, y0] = w2s(from.x, from.y);
      const [x1, y1] = w2s(to.x, to.y);
      const t = ds.type;
      const col = (t === 'assault' || t === 'seize' || t === 'clear') ? '#e07a3a' : (t === 'suppress' || t === 'overwatch' || t === 'sbf') ? '#5eb0d6' : '#7dba6a';
      cx.strokeStyle = col;
      cx.lineWidth = 2;
      cx.setLineDash(t === 'recon' || t === 'withdraw' ? [5, 4] : []);
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1, y1); cx.stroke();
      cx.setLineDash([]);
      const label = (i + 1) + ': ' + typeName(t);
      cx.font = '11px sans-serif';
      const w = cx.measureText(label).width + 6;
      cx.fillStyle = 'rgba(0,0,0,.55)';
      cx.fillRect(x0 + 8, y0 - 16, w, 14);
      cx.fillStyle = col;
      cx.fillText(label, x0 + 11, y0 - 5);
    });
    cx.restore();
  }
  const LE = { open: false, level: 'pl', obj: 'assault', vi: 0, nid: null };
  const LE_POS = [['front', 'Front'], ['left', 'Left Flank'], ['right', 'Right Flank'], ['support', 'Support'], ['reserve', 'Reserve']];
  const LE_ORD = ['1st', '2nd', '3rd', '4th'];
  const LE_SUB = { bn: 'Company', coy: 'Platoon', pl: 'Section' };
  function leKey(level, obj) { return level === 'pl' && obj === 'seize' ? 'assault' : obj; }
  function leBlock() {
    const doc = CL.DOC;
    const k = leKey(LE.level, LE.obj);
    return doc[LE.level] && doc[LE.level][k];
  }
  function leTypes(level) {
    if (level === 'bn') return CL.TYPES.bn || [];
    if (level === 'coy') return CL.TYPES.coy || [];
    return CL.TYPES.pl || [];
  }
  function leSubTypes() {
    if (LE.level === 'bn') return CL.TYPES.coy || [];
    if (LE.level === 'coy') return CL.TYPES.pl || [];
    return CL.TYPES.sec || ['move', 'suppress', 'assault', 'hold', 'overwatch'];
  }
  function lePosOf(role) {
    if (LE.level === 'pl') {
      const p = role.pos;
      if (!p) return 'front';
      if ((p.fwd || 0) <= -28) return 'reserve';
      if ((p.side || 0) <= -24) return 'left';
      if ((p.side || 0) >= 24) return 'right';
      if ((p.fwd || 0) < -8 || role.type === 'overwatch' || role.type === 'suppress') return 'support';
      return 'front';
    }
    const k = role.place && role.place.kind;
    if (k === 'flank') return (role.place.dir || 1) < 0 ? 'left' : 'right';
    if (k === 'behind') return 'reserve';
    if (k === 'fire') return 'support';
    if (k === 'offset') {
      if (role.type === 'sbf' || role.type === 'support') return 'support';
      return (role.place.side || 0) < 0 ? 'left' : 'right';
    }
    return 'front';
  }
  function leSetPos(role, pos) {
    const D = window.CLDoctrine;
    const clone = (o) => JSON.parse(JSON.stringify(o || {}));
    if (LE.level === 'pl') {
      if (pos === 'front') role.pos = { base: 'obj', side: 0, fwd: 0, pick: 0, look: 'none', lookFwd: 200 };
      else if (pos === 'left') role.pos = { base: 'obj', side: -30, fwd: 0, pick: 20, look: 'obj', lookFwd: 200 };
      else if (pos === 'right') role.pos = { base: 'obj', side: 30, fwd: 0, pick: 20, look: 'obj', lookFwd: 200 };
      else if (pos === 'support') role.pos = { base: 'obj', side: 0, fwd: -20, pick: 30, look: 'obj', lookFwd: 200 };
      else role.pos = { base: 'pos', side: 0, fwd: -30, pick: 20, look: 'none', lookFwd: 200 };
      return;
    }
    if (LE.level === 'bn') {
      if (pos === 'front') role.place = { kind: 'objective' };
      else if (pos === 'left') role.place = Object.assign({ kind: 'flank' }, clone(D.BN_PLACE_DEF.flank), { dir: -1 });
      else if (pos === 'right') role.place = Object.assign({ kind: 'flank' }, clone(D.BN_PLACE_DEF.flank), { dir: 1 });
      else if (pos === 'support') role.place = Object.assign({ kind: 'offset' }, clone(D.BN_PLACE_DEF.offset));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.BN_PLACE_DEF.behind));
    } else {
      if (pos === 'front') role.place = Object.assign({ kind: 'fup' }, clone(D.PLACE_DEF.fup));
      else if (pos === 'left') role.place = Object.assign({ kind: 'offset' }, clone(D.PLACE_DEF.offset), { side: -40 });
      else if (pos === 'right') role.place = Object.assign({ kind: 'offset' }, clone(D.PLACE_DEF.offset), { side: 40 });
      else if (pos === 'support') role.place = Object.assign({ kind: 'fire' }, clone(D.PLACE_DEF.fire));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.PLACE_DEF.behind));
    }
  }
  function leObjType() {
    return LE.level === 'pl' && LE.obj === 'seize' ? 'assault' : LE.obj;
  }
  function persistAndApply() {
    const b = leBlock();
    const v = b && b.variants[LE.vi];
    window.CLDoctrine.save(CL.DOC);
    if (CL.adoptDoctrine) CL.adoptDoctrine();
    const vid = v && v.id;
    const type = leObjType();
    const selected = LE.nid && CL.S.nodes[LE.nid];
    for (const id in CL.S.nodes) {
      const n = CL.S.nodes[id];
      if (!n || n.side === 'DE') continue;
      if (n.level !== LE.level) continue;
      const sameObj = n.type === type || (LE.level === 'pl' && type === 'assault' && n.type === 'assault');
      const selectedMatch = selected && n.id === selected.id;
      const running = sameObj && vid && (n.forceVid === vid || (v && n.vname && (n.vname === v.name || n.vname === v.label)));
      if (!selectedMatch && !running) continue;
      if (selectedMatch && n.level !== LE.level) continue;
      n.forceVid = vid || '';
      const patch = { type: selectedMatch ? type : n.type };
      const prev = CL.S.pov;
      CL.S.pov = n.side || 'GB';
      CL.applyProp(n, Object.assign({}, CL.dispSpec(n), patch), 'you');
      CL.S.pov = prev;
      n.locked = true;
    }
    CL.renderAll();
    renderLiveEditor();
  }
  function renderLiveEditor() {
    const box = $('liveEd');
    if (!box) return;
    if (!LE.open) { box.classList.remove('on'); box.innerHTML = ''; return; }
    box.classList.add('on');
    const b = leBlock();
    if (b && b.variants && LE.vi >= b.variants.length) LE.vi = 0;
    const v = b && b.variants[LE.vi];
    const levels = [['bn', 'Battalion'], ['coy', 'Company'], ['pl', 'Platoon']];
    let h = '<div class="le-row">' + levels.map(([k, l]) => '<button type="button" data-lel="' + k + '" class="' + (LE.level === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    const objs = leTypes(LE.level);
    h += '<div class="le-row">' + objs.map(t => {
      const key = LE.level === 'pl' && t === 'assault' ? 'assault' : t;
      const on = leKey(LE.level, LE.obj) === key || LE.obj === t;
      return '<button type="button" data-leo="' + t + '" class="' + (on ? 'on' : '') + '">' + esc(typeName(t)) + '</button>';
    }).join('') + '</div>';
    if (b && b.variants) {
      h += '<div class="le-row">' + b.variants.map((vv, i) => '<button type="button" data-lev="' + i + '" class="' + (LE.vi === i ? 'on' : '') + '">' + esc(String(vv.name || vv.label || ('Tactic ' + (i + 1))).split(':')[0]) + '</button>').join('') + '<button type="button" data-lenew="1">+ New Tactic</button></div>';
    }
    if (v && v.custom) {
      h += '<div class="le-row"><input id="tacLiveName" maxlength="40" value="' + esc(v.name || v.label || '') + '"><button type="button" data-ledel="1">Delete</button></div>';
    }
    const types = leSubTypes();
    if (v) (v.roles || []).forEach((r, i) => {
      const opts = types.slice();
      if (r.type && !opts.includes(r.type)) opts.push(r.type);
      h += '<div class="le-slot"><b>' + LE_ORD[i] + ' ' + LE_SUB[LE.level] + '</b>' +
        '<select data-lert="' + i + '" aria-label="Action">' + opts.map(t => '<option value="' + t + '"' + (t === r.type ? ' selected' : '') + '>' + esc(typeName(t)) + '</option>').join('') + '</select>' +
        '<select data-lerp="' + i + '" aria-label="Position">' + LE_POS.map(([k, l]) => '<option value="' + k + '"' + (lePosOf(r) === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>';
    });
    h += '<div class="le-actions"><button type="button" data-lereset="1">Reset</button><button type="button" data-ledone="1">Done</button></div>';
    box.innerHTML = h;
    box.querySelectorAll('[data-lel]').forEach(btn => btn.onclick = () => { LE.level = btn.dataset.lel; LE.vi = 0; LE.obj = leTypes(LE.level)[0] || 'seize'; persistAndApply(); });
    box.querySelectorAll('[data-leo]').forEach(btn => btn.onclick = () => { LE.obj = btn.dataset.leo; LE.vi = 0; persistAndApply(); });
    box.querySelectorAll('[data-lev]').forEach(btn => btn.onclick = () => { LE.vi = +btn.dataset.lev; persistAndApply(); });
    const neu = box.querySelector('[data-lenew]');
    if (neu) neu.onclick = () => {
      const blk = leBlock();
      const src = blk.variants[LE.vi] || blk.variants[0];
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = 'custom-' + Date.now().toString(36);
      copy.name = 'New Tactic';
      copy.label = 'New Tactic';
      copy.custom = true;
      blk.variants.push(copy);
      LE.vi = blk.variants.length - 1;
      persistAndApply();
    };
    const del = box.querySelector('[data-ledel]');
    if (del) del.onclick = () => {
      const blk = leBlock();
      if (!blk.variants[LE.vi] || !blk.variants[LE.vi].custom) return;
      blk.variants.splice(LE.vi, 1);
      LE.vi = 0;
      persistAndApply();
    };
    const name = box.querySelector('#tacLiveName');
    if (name) name.onchange = () => {
      const vv = leBlock().variants[LE.vi];
      vv.name = name.value.trim() || 'New Tactic';
      vv.label = vv.name;
      persistAndApply();
    };
    box.querySelectorAll('[data-lert]').forEach(s => s.onchange = () => { leBlock().variants[LE.vi].roles[+s.dataset.lert].type = s.value; persistAndApply(); });
    box.querySelectorAll('[data-lerp]').forEach(s => s.onchange = () => { leSetPos(leBlock().variants[LE.vi].roles[+s.dataset.lerp], s.value); persistAndApply(); });
    const reset = box.querySelector('[data-lereset]');
    if (reset) reset.onclick = () => {
      const fresh = window.CLDoctrine.defaults();
      const k = leKey(LE.level, LE.obj);
      const blk = leBlock();
      if (fresh[LE.level] && fresh[LE.level][k] && blk) {
        const customs = (blk.variants || []).filter(x => x.custom);
        blk.variants = JSON.parse(JSON.stringify(fresh[LE.level][k].variants)).concat(customs);
      }
      LE.vi = 0;
      persistAndApply();
    };
    const done = box.querySelector('[data-ledone]');
    if (done) done.onclick = () => closeLiveEditor();
  }
  function openLiveEditor(nid, otype, vid) {
    const n = (nid && CL.S.nodes[nid]) || (CL.S.sel && CL.S.nodes[CL.S.sel]) || null;
    LE.nid = n ? n.id : (UI.cmdUnit || null);
    let level = n && (n.level === 'bn' || n.level === 'coy' || n.level === 'pl') ? n.level : null;
    if (!level) {
      const cmd = UI.cmdLevel;
      level = cmd === 'platoon' ? 'pl' : cmd === 'company' ? 'coy' : 'bn';
      if (cmd === 'platoon') LE.nid = UI.cmdUnit;
      else if (cmd === 'company') LE.nid = UI.cmdUnit;
      else if (cmd === 'battalion') LE.nid = UI.cmdUnit;
      else LE.nid = 'B1';
    }
    if (n && n.level === 'sec') { level = 'pl'; LE.nid = n.parent; }
    if (n && n.level === 'bde') { level = 'bn'; LE.nid = 'B1'; }
    LE.level = level;
    const unit = CL.S.nodes[LE.nid];
    LE.obj = otype || (unit && unit.type) || (level === 'pl' ? 'assault' : 'seize');
    if (LE.level === 'pl' && LE.obj === 'seize') LE.obj = 'assault';
    const b = leBlock();
    LE.vi = 0;
    if (b && b.variants) {
      const want = vid || (unit && unit.forceVid) || '';
      const idx = b.variants.findIndex(v => v.id === want || (unit && unit.vname && (v.name === unit.vname || v.label === unit.vname)));
      if (idx >= 0) LE.vi = idx;
    }
    LE.open = true;
    $('sheet').classList.add('live'); document.body.classList.add('live-edit');
    $('pane').hidden = true;
    renderLiveEditor();
    persistAndApply();
  }
  function closeLiveEditor() {
    LE.open = false;
    $('sheet').classList.remove('live'); document.body.classList.remove('live-edit');
    $('pane').hidden = false;
    renderLiveEditor();
    CL.renderAll();
  }
  if ($('bPatterns')) $('bPatterns').onclick = (e) => { e.preventDefault(); openLiveEditor(CL.S.sel); };


  window.CLUI = {
    UI,
    setPlayerSide(side) { UI.playerSide = side === 'DE' ? 'DE' : 'GB'; CL.renderAll(); },
    setCommandLevel(level, unit) {
      UI.cmdLevel = level || 'brigade';
      UI.cmdUnit = unit || (level === 'company' ? 'A' : level === 'platoon' ? 'P1' : 'B1');
      CL.store.set('cl2-level', UI.cmdLevel);
      CL.store.set('cl2-unit', UI.cmdUnit);
      frameCommand();
      CL.renderAll();
    },
    getCommandLevel() { return { level: UI.cmdLevel, unit: UI.cmdUnit }; }
  };

  // Companies start visible under each battalion; platoons open when a company is tapped.
  // Platoons stay collapsed until a company is tapped.
  if (!CL.S.sel) CL.S.sel = 'B1';
  CL.renderAll();
})();
