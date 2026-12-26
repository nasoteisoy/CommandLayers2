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
  const POS = [['front', 'Front'], ['flank', 'Flank'], ['support', 'Support'], ['reserve', 'Reserve']];
  const SUB = { bn: 'Company', coy: 'Platoon', pl: 'Section' };
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  const TYPE_L = { seize: 'Seize', clear: 'Clear', hold: 'Hold', screen: 'Screen', recon: 'Recon', withdraw: 'Withdraw', regroup: 'Regroup', sbf: 'Support', reserve: 'Reserve', assault: 'Assault', cutoff: 'Cut-off', move: 'Move', suppress: 'Suppress', overwatch: 'Overwatch' };

  const st = { level: 'bn', obj: 'seize', vi: 0 };
  (function readHash() {
    const h = (location.hash || '').replace(/^#/, '');
    const m = h.match(/^(bn|coy|pl)(?::([a-z]+))?$/);
    if (!m) return;
    st.level = m[1];
    if (m[2]) st.obj = (m[1] === 'pl' && m[2] === 'assault') ? 'seize' : m[2];
  })();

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
      if ((p.fwd || 0) < -8) return 'reserve';
      if (Math.abs(p.side || 0) >= 24) return 'flank';
      if (role.type === 'overwatch' || role.type === 'suppress') return 'support';
      return 'front';
    }
    const k = role.place && role.place.kind;
    if (k === 'flank') return 'flank';
    if (k === 'behind') return 'reserve';
    if (k === 'fire') return 'support';
    if (k === 'offset') return role.type === 'sbf' || role.type === 'support' ? 'support' : 'flank';
    return 'front';
  }
  function setPos(role, pos) {
    if (st.level === 'pl') {
      if (pos === 'front') role.pos = { base: 'obj', side: 0, fwd: 0, pick: 0, look: 'none', lookFwd: 200 };
      else if (pos === 'flank') role.pos = { base: 'obj', side: 30, fwd: 0, pick: 20, look: 'obj', lookFwd: 200 };
      else if (pos === 'support') role.pos = { base: 'obj', side: 0, fwd: -20, pick: 30, look: 'obj', lookFwd: 200 };
      else role.pos = { base: 'pos', side: 0, fwd: -30, pick: 20, look: 'none', lookFwd: 200 };
      return;
    }
    const clone = D.clone;
    if (st.level === 'bn') {
      if (pos === 'front') role.place = { kind: 'objective' };
      else if (pos === 'flank') role.place = Object.assign({ kind: 'flank' }, clone(D.BN_PLACE_DEF.flank));
      else if (pos === 'support') role.place = Object.assign({ kind: 'offset' }, clone(D.BN_PLACE_DEF.offset));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.BN_PLACE_DEF.behind));
    } else {
      if (pos === 'front') role.place = Object.assign({ kind: 'fup' }, clone(D.PLACE_DEF.fup));
      else if (pos === 'flank') role.place = Object.assign({ kind: 'offset' }, clone(D.PLACE_DEF.offset), { side: 40 });
      else if (pos === 'support') role.place = Object.assign({ kind: 'fire' }, clone(D.PLACE_DEF.fire));
      else role.place = Object.assign({ kind: 'behind' }, clone(D.PLACE_DEF.behind));
    }
  }
  function summary(v) {
    const bits = (v.roles || []).map((r, i) => ORD[i] + ' ' + SUB[st.level] + ': ' + (TYPE_L[r.type] || r.type) + ', ' + POS.find(p => p[0] === posOf(r))[1]);
    return bits.join('. ') + (bits.length ? '.' : 'No sub-units.');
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
    h += '<div class="pk"><span class="lbl">Pattern</span>' + b.variants.map((v, i) => '<button data-vi="' + i + '" class="' + (st.vi === i ? 'on' : '') + '">' + (i + 1) + '</button>').join('') + '</div>';
    const v = b.variants[st.vi];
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
    root.querySelectorAll('[data-rt]').forEach(s => s.onchange = () => { block().variants[st.vi].roles[+s.dataset.rt].type = s.value; renderLean(); });
    root.querySelectorAll('[data-rp]').forEach(s => s.onchange = () => { setPos(block().variants[st.vi].roles[+s.dataset.rp], s.value); renderLean(); });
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
  renderLean();
})();
