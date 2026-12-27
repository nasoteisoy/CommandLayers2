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
        '<a class="op-edit" href="' + href + '">Edit</a></div>';
      if (canVar && open) {
        h += '<div class="op-vars">' + vars.map((v) => {
          const nm = String(v.name || v.label || v.id).split(':')[0].trim();
          return '<div class="op-var"><button class="op-vpick" data-ovid="' + esc(v.id) + '" data-otype="' + t + '" data-nid="' + nid + '"><b>' + esc(nm) + '</b><small>' + esc(nm + ' — ' + variantSummary(level, v)) + '</small></button>' +
            '<a class="op-edit" href="' + href + '">Edit</a></div>';
        }).join('') + '</div>';
      }
      return h;
    }).join('');
    CL.openOv('<div class="op-head"><b>' + esc(unitName(n)) + '</b><button data-opclose="1">Close</button></div><div class="op-list">' + rows + '</div>', 'objpick');
    const box = $('ovBox');
    box.onclick = (e) => {
      const close = e.target.closest('[data-opclose]');
      if (close) { CL.closeOv(); return; }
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
