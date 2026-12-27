/* Lean objective-pattern editor. Edits the same doctrine the full editor saves. */
(function () {
  'use strict';
  const D = window.CLDoctrine;
  const ED = window.ED;
  if (!D || !ED) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const LEVELS = [['bn', 'Battalion'], ['coy', 'Company'], ['pl', 'Platoon']];
  const OBJS = [['seize', 'Seize'], ['clear', 'Clear'], ['hold', 'Hold'], ['screen', 'Screen'], ['recon', 'Recon'], ['withdraw', 'Withdraw'], ['regroup', 'Regroup']];
  const POS = [['front', 'Front'], ['left', 'Left Flank'], ['right', 'Right Flank'], ['support', 'Support'], ['reserve', 'Reserve']];
  const SUB = { bn: 'Company', coy: 'Platoon', pl: 'Section' };
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  const TYPE_L = { seize: 'Seize', clear: 'Clear', hold: 'Hold', screen: 'Screen', recon: 'Recon', withdraw: 'Withdraw', regroup: 'Regroup', sbf: 'Support', reserve: 'Reserve', assault: 'Assault', cutoff: 'Cut-off', move: 'Move', suppress: 'Suppress', overwatch: 'Overwatch' };

  const st = { level: 'bn', obj: 'seize', vi: 0 };
  function readHash() {
    const h = (location.hash || '').replace(/^#/, '');
    const m = h.match(/^(bn|coy|pl)(?::([a-z]+))?$/);
    if (!m) return;
    st.level = m[1];
    if (m[2]) st.obj = (m[1] === 'pl' && m[2] === 'assault') ? 'seize' : m[2];
  }
  readHash();

  function keyFor(level, obj) {
    if (level === 'pl' && obj === 'seize') return 'assault';
    return obj;
  }
  function block() {
    const doc = ED.doc;
    const k = keyFor(st.level, st.obj);
    return doc[st.level] && doc[st.level][k];
  }
  function subTypes() {
    const doc = ED.doc;
    if (st.level === 'bn') return doc.levels.coy;
    if (st.level === 'coy') return doc.levels.pl;
    return D.SEC_SM || ['move', 'suppress', 'assault', 'hold', 'overwatch'];
  }
  function posOf(role) {
    if (st.level === 'pl') {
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
  function setPos(role, pos) {
    if (st.level === 'pl') {
      if (pos === 'front') role.pos = { base: 'obj', side: 0, fwd: 0, pick: 0, look: 'none', lookFwd: 200 };
      else if (pos === 'left') role.pos = { base: 'obj', side: -30, fwd: 0, pick: 20, look: 'obj', lookFwd: 200 };
      else if (pos === 'right' || pos === 'flank') role.pos = { base: 'obj', side: 30, fwd: 0, pick: 20, look: 'obj', lookFwd: 200 };
      else if (pos === 'support') role.pos = { base: 'obj', side: 0, fwd: -20, pick: 30, look: 'obj', lookFwd: 200 };
      else role.pos = { base: 'pos', side: 0, fwd: -30, pick: 20, look: 'none', lookFwd: 200 };
      return;
    }
    const clone = D.clone;
    if (st.level === 'bn') {
      if (pos === 'front') role.place = { kind: 'objective' };
      else if (pos === 'left') role.place = Object.assign({ kind: 'flank' }, clone(D.BN_PLACE_DEF.flank), { dir: -1 });
      else if (pos === 'right' || pos === 'flank') role.place = Object.assign({ kind: 'flank' }, clone(D.BN_PLACE_DEF.flank), { dir: 1 });
      else if (pos === 'support') role.place = Object.assign({ kind: 'offset' }, clone(D.BN_PLACE_DEF.offset));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.BN_PLACE_DEF.behind));
    } else {
      if (pos === 'front') role.place = Object.assign({ kind: 'fup' }, clone(D.PLACE_DEF.fup));
      else if (pos === 'left') role.place = Object.assign({ kind: 'offset' }, clone(D.PLACE_DEF.offset), { side: -40 });
      else if (pos === 'right' || pos === 'flank') role.place = Object.assign({ kind: 'offset' }, clone(D.PLACE_DEF.offset), { side: 40 });
      else if (pos === 'support') role.place = Object.assign({ kind: 'fire' }, clone(D.PLACE_DEF.fire));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.PLACE_DEF.behind));
    }
  }
  function summary(v) {
    const bits = (v.roles || []).map((r, i) => ORD[i] + ' ' + SUB[st.level] + ': ' + (TYPE_L[r.type] || r.type) + ', ' + POS.find(p => p[0] === posOf(r))[1]);
    return bits.join('. ') + (bits.length ? '.' : 'No sub-units.');
  }

  function shortName(v, i) {
    const raw = (v && (v.name || v.label)) || ('Tactic ' + (i + 1));
    return String(raw).split(':')[0].trim() || raw;
  }
  function roleXY(r, i, n) {
    const pos = posOf(r);
    let x = 160, y = 118;
    if (pos === 'left') { x = 62; y = 108; }
    else if (pos === 'right') { x = 258; y = 108; }
    else if (pos === 'support') { x = 160; y = 150; }
    else if (pos === 'reserve') { x = 160; y = 188; }
    else { x = 160 + (i - (n - 1) / 2) * 46; y = 112; }
    const side = r.pos ? (r.pos.side || 0) : (r.place && r.place.side) || 0;
    const fwd = r.pos ? (r.pos.fwd || 0) : (r.place && r.place.fwd) || 0;
    if (r.pos || (r.place && (r.place.kind === 'offset' || r.place.kind === 'behind'))) {
      x += side * 1.15;
      y -= fwd * 0.7;
    }
    x += (i % 3) * 0; 
    return { x: Math.max(28, Math.min(292, x)), y: Math.max(46, Math.min(220, y)), i };
  }
  function roleColor(t) {
    if (t === 'assault' || t === 'seize' || t === 'clear') return '#e07a3a';
    if (t === 'suppress' || t === 'overwatch' || t === 'sbf') return '#5eb0d6';
    if (t === 'recon' || t === 'withdraw') return '#c8c2a0';
    return '#7dba6a';
  }
  function diagram(v) {
    const roles = v.roles || [];
    let s = '<svg id="tacticDiagram" viewBox="0 0 320 260" width="100%" height="180" role="img" aria-label="Tactic diagram">';
    s += '<rect x="0" y="0" width="320" height="260" fill="#1a2216"/>';
    for (let x = 20; x < 320; x += 30) s += '<line x1="' + x + '" y1="8" x2="' + x + '" y2="252" stroke="#2c3826" stroke-width="1"/>';
    for (let y = 16; y < 260; y += 30) s += '<line x1="8" y1="' + y + '" x2="312" y2="' + y + '" stroke="#2c3826" stroke-width="1"/>';
    s += '<line x1="36" y1="236" x2="284" y2="236" stroke="#d7d2b0" stroke-width="2" stroke-dasharray="6 4"/>';
    s += '<text x="160" y="252" text-anchor="middle" fill="#c9c3a4" font-size="10">Start line</text>';
    s += '<circle cx="160" cy="36" r="16" fill="none" stroke="#e0c36a" stroke-width="2"/>';
    s += '<text x="160" y="40" text-anchor="middle" fill="#e0c36a" font-size="10">OBJ</text>';
    s += '<line x1="160" y1="220" x2="160" y2="58" stroke="#8d9478" stroke-width="1.5" marker-end="url(#adv)"/>';
    s += '<defs><marker id="adv" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="#8d9478"/></marker></defs>';
    roles.forEach((r, i) => {
      const p = roleXY(r, i, roles.length);
      const same = roles.slice(0, i).filter(o => posOf(o) === posOf(r)).length;
      if (same) { p.x += same * 36; p.y += same * 16; }
      const col = roleColor(r.type);
      const dash = (r.type === 'recon' || r.type === 'withdraw') ? ' stroke-dasharray="5 4"' : '';
      const tx = 160, ty = (r.type === 'suppress' || r.type === 'overwatch' || r.type === 'sbf' || r.type === 'hold') ? 52 : 40;
      s += '<line data-arrow="' + i + '" x1="' + p.x + '" y1="' + (p.y - 12) + '" x2="' + tx + '" y2="' + ty + '" stroke="' + col + '" stroke-width="2"' + dash + '/>';
      s += '<rect data-sub="' + i + '" data-pos="' + posOf(r) + '" data-role="' + r.type + '" x="' + (p.x - 16) + '" y="' + (p.y - 10) + '" width="32" height="20" rx="2" fill="#24301c" stroke="' + col + '" stroke-width="2"/>';
      s += '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" fill="#eef0e2" font-size="11">' + (i + 1) + '</text>';
      s += '<text x="' + p.x + '" y="' + (p.y + 24) + '" text-anchor="middle" fill="' + col + '" font-size="10">' + (i + 1) + ': ' + esc(TYPE_L[r.type] || r.type) + '</text>';
    });
    s += '</svg>';
    return s;
  }

  function renderLean() {
    if (document.body.classList.contains('advanced')) { $('lean').innerHTML = ''; return; }
    const b = block();
    let h = '<div class="pk"><span class="lbl">Level</span>' + LEVELS.map(([k, l]) => '<button data-lv="' + k + '" class="' + (st.level === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="pk"><span class="lbl">Objective</span>' + OBJS.map(([k, l]) => '<button data-ob="' + k + '" class="' + (st.obj === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    if (!b || !b.variants || !b.variants.length) {
      $('lean').innerHTML = h + '<p class="sum">No pattern for this objective yet.</p>';
      bindLean();
      return;
    }
    if (st.vi >= b.variants.length) st.vi = 0;
    h += '<div class="pk"><span class="lbl">Tactic</span>' + b.variants.map((v, i) => '<button data-vi="' + i + '" class="' + (st.vi === i ? 'on' : '') + '">' + esc(shortName(v, i)) + '</button>').join('') + '<button data-newtac="1">+ New Tactic</button></div>';
    const v = b.variants[st.vi];
    if (v.custom) h += '<div class="pk"><span class="lbl">Tactic Name</span><input id="tacName" maxlength="40" value="' + esc(v.name || v.label || '') + '"><button data-deltac="1">Delete</button></div>';
    h += diagram(v);
    h += '<p class="sum">' + esc(summary(v)) + '</p>';
    const types = subTypes();
    (v.roles || []).forEach((r, i) => {
      const opts = types.slice();
      if (r.type && !opts.includes(r.type)) opts.push(r.type);
      h += '<div class="slot"><b>' + ORD[i] + ' ' + SUB[st.level] + '</b>' +
        '<select data-rt="' + i + '" aria-label="Objective">' + opts.map(t => '<option value="' + t + '"' + (t === r.type ? ' selected' : '') + '>' + esc(TYPE_L[t] || t) + '</option>').join('') + '</select>' +
        '<select data-rp="' + i + '" aria-label="Position">' + POS.map(([k, l]) => '<option value="' + k + '"' + (posOf(r) === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>';
    });
    if ((v.roles || []).length < 4) h += '<button data-add="1">Add sub-unit</button>';
    $('lean').innerHTML = h;
    bindLean();
  }
  function bindLean() {
    const root = $('lean');
    root.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { st.level = b.dataset.lv; st.vi = 0; renderLean(); });
    root.querySelectorAll('[data-ob]').forEach(b => b.onclick = () => { st.obj = b.dataset.ob; st.vi = 0; renderLean(); });
    root.querySelectorAll('[data-vi]').forEach(b => b.onclick = () => { st.vi = +b.dataset.vi; renderLean(); });
    root.querySelectorAll('[data-rt]').forEach(s => s.onchange = () => { block().variants[st.vi].roles[+s.dataset.rt].type = s.value; if (ED.save) ED.save(); renderLean(); });
    root.querySelectorAll('[data-rp]').forEach(s => s.onchange = () => { setPos(block().variants[st.vi].roles[+s.dataset.rp], s.value); if (ED.save) ED.save(); renderLean(); });
    const neu = root.querySelector('[data-newtac]');
    if (neu) neu.onclick = () => {
      const b = block();
      const src = b.variants[st.vi] || b.variants[0];
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = 'custom-' + Date.now().toString(36);
      copy.name = 'New Tactic';
      copy.label = 'New Tactic';
      copy.custom = true;
      b.variants.push(copy);
      st.vi = b.variants.length - 1;
      if (ED.save) ED.save();
      renderLean();
    };
    const del = root.querySelector('[data-deltac]');
    if (del) del.onclick = () => {
      const b = block();
      if (!b.variants[st.vi] || !b.variants[st.vi].custom) return;
      b.variants.splice(st.vi, 1);
      st.vi = 0;
      if (ED.save) ED.save();
      renderLean();
    };
    const name = root.querySelector('#tacName');
    if (name) name.onchange = () => {
      const v = block().variants[st.vi];
      v.name = name.value.trim() || 'New Tactic';
      v.label = v.name;
      if (ED.save) ED.save();
      renderLean();
    };
    const add = root.querySelector('[data-add]');
    if (add) add.onclick = () => {
      const v = block().variants[st.vi];
      const src = v.roles[v.roles.length - 1];
      v.roles.push(JSON.parse(JSON.stringify(src)));
      renderLean();
    };
  }
  $('advBtn').onclick = () => {
    document.body.classList.toggle('advanced');
    $('advBtn').textContent = document.body.classList.contains('advanced') ? 'Simple' : 'Advanced';
    if (document.body.classList.contains('advanced')) ED.render();
    renderLean();
  };
  const presets = $('presets');
  // keep preset buttons usable in simple mode by cloning them into lean header via existing preset bar when advanced; also mirror presets above lean
  const bar = document.createElement('div');
  bar.className = 'presets';
  bar.id = 'leanPresets';
  bar.innerHTML = '<span class="plbl">Presets</span><button data-lpreset="balanced">Balanced</button><button data-lpreset="fireFirst">Fire First</button><button data-lpreset="fastAttack">Fast Attack</button><button data-lpreset="toughDefense">Tough Defense</button>';
  $('lean').before(bar);
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lpreset]');
    if (!b) return;
    const name = b.dataset.lpreset;
    const fresh = D.defaults();
    const doc = ED.doc;
    for (const k of Object.keys(doc)) delete doc[k];
    Object.assign(doc, fresh);
    if (name === 'fireFirst') {
      if (doc.score && doc.score.coy) doc.score.coy.noSup = (doc.score.coy.noSup || -20) - 18;
      if (doc.score && doc.score.bn) doc.score.bn.noSup = (doc.score.bn.noSup || -18) - 16;
    } else if (name === 'fastAttack') {
      if (doc.score && doc.score.coy) doc.score.coy.noSup = Math.min(-4, (doc.score.coy.noSup || -20) + 12);
      if (doc.score && doc.score.bn) doc.score.bn.flank = (doc.score.bn.flank || 12) + 10;
    } else if (name === 'toughDefense') {
      if (doc.score && doc.score.bn) doc.score.bn.reserve = (doc.score.bn.reserve || 10) + 12;
    }
    renderLean();
  });
  window.addEventListener('hashchange', () => { readHash(); st.vi = 0; renderLean(); });
  renderLean();
})();
