/* Live tactical drills. Uses the real battle engine. */
(function () {
  'use strict';
  const CL = window.CL;
  if (!CL) return;
  const $ = (id) => document.getElementById(id);
  const DRILLS = [
    {
      id: 1, scale: 'platoon', squad: true, title: '1. 1 Squad — Cover & LOS', until: 120,
      when: 'One squad is outnumbered or must hold ground under fire.',
      why: 'Incoming fire is Church 0.32x, Manor 0.34x, House 0.40x, Woods 0.55x, Hedge 0.60x, High Ground 0.85x, Open 1.0x. Buildings, deep woods, hedges, and ridge crests also block line of sight.',
      a: 'Hold in Open', b: 'Hold in Cover',
      unit: 'P13'
    },
    {
      id: 2, scale: 'platoon', squad: true, title: '2. 1 Squad — LMG Range (600 m) & Suppression', until: 160,
      when: 'One squad must close across open ground against a fresh enemy LMG.',
      why: 'Riflemen fire effectively inside 350 m. LMGs reach 600 m with 4 to 7 times the firepower. Suppress breaks enemy cohesion from outside rifle range so the assault is not cut down on the approach.',
      a: 'Rush Unsuppressed', b: 'Suppress First',
      unit: 'P13'
    },
    {
      id: 3, scale: 'platoon', title: '3. Platoon (3 Squads) — Pin & Flank vs Frontal Rush', until: 220,
      when: 'A platoon faces an enemy holding hard cover with an LMG.',
      why: 'Defenders in a Church take 0.32x fire while their LMG reaches 600 m. A frontal All in rush sends all 3 squads across open ground at 1.0x. Overwatch pins the enemy while flanking squads close from cover.',
      a: 'Run Frontal (All in)', b: 'Run Pin & Flank',
      unit: 'P13'
    },
    {
      id: 4, scale: 'company', title: '4. Company — Support-by-Fire & Reserve', until: 240,
      when: 'A company attacks a defended Crossroads or village with 3 platoons.',
      why: 'Sending all 3 platoons forward leaves nothing to exploit a gap or stop a counterattack. One platoon on Support and one in Reserve lets the company pin, punch through, and bring fresh cohesion forward.',
      a: 'All-Up Rush', b: 'SBF + Reserve',
      unit: 'E'
    },
    {
      id: 5, scale: 'battalion', title: '5. Battalion — Recon, Screen & Withdraw/Regroup', until: 240,
      when: 'Enemy positions are hidden behind fog of war, or a company is losing cohesion.',
      why: 'Recon and Screen spot contacts before assault companies walk into an ambush. Withdraw or Regroup pulls a shaken company out of fire so cohesion can recover.',
      a: 'Blind Seize', b: 'Recon + Seize',
      unit: 'B2'
    }
  ];
  const T = { on: false, drill: 1, prevLevel: 'brigade', prevUnit: 'B1', last: {}, side: null, running: false, switched: false };

  function feat(id) { return CL.FEAT[id]; }
  function setNode(id, type, fid) {
    const n = CL.S.nodes[id];
    if (!n) return;
    const f = feat(fid);
    if (!f) return;
    CL.applyProp(n, { type, target: { x: f.x, y: f.y }, pos: n.pos || null, gate: null }, 'you');
    n.locked = true;
  }
  function setAt(id, type, x, y) {
    const n = CL.S.nodes[id];
    if (!n) return;
    CL.applyProp(n, { type, target: { x, y }, pos: n.pos || null, gate: null }, 'you');
    n.locked = true;
  }
  function setKids(id, specs) {
    const n = CL.S.nodes[id];
    if (!n) return;
    n.kids.forEach((kid, i) => {
      const s = specs[i];
      if (!s) return;
      setNode(kid, s.type, s.at);
    });
  }
  function place(id, x, y) {
    const u = CL.S.U[id];
    if (!u) return;
    u.x = x; u.y = y; u.px = x; u.py = y;
  }
  function pruneSquad() {
    const keep = new Set(['P13', 'P13S1', 'G11']);
    CL.S.units = CL.S.units.filter(u => keep.has(u.id));
    for (const id of ['P13S2', 'P13S3']) delete CL.S.nodes[id];
    if (CL.S.nodes.P13) CL.S.nodes.P13.kids = (CL.S.nodes.P13.kids || []).filter(k => k === 'P13S1');
    const hq = CL.S.U.P13;
    if (hq) { hq.x = 1435; hq.y = 2600; hq.px = 1435; hq.py = 2600; }
  }
  function setupDrill(side) {
    const d = DRILLS[T.drill - 1];
    if (d.squad) pruneSquad();
    if (d.id === 1) {
      if (side === 'b') place('P13S1', 1600, 560);
      else place('P13S1', 1470, 700);
      T.anchor = side === 'b' ? { x: 1600, y: 560 } : { x: 1470, y: 700 };
      const u = CL.S.U.P13S1;
      setAt('P13S1', 'hold', u.x, u.y);
      setAt('P13', 'hold', u.x, u.y);
    } else if (d.id === 2) {
      place('P13S1', 1520, 900);
      if (side === 'a') setNode('P13S1', 'assault', 'church');
      else setNode('P13S1', 'suppress', 'church');
      setNode('P13', side === 'a' ? 'assault' : 'sbf', 'church');
    } else if (d.id === 3) {
      ['P13S1', 'P13S2', 'P13S3'].forEach((id, i) => place(id, 1411 + i * 24, 820));
      setNode('P13', 'assault', 'church');
      if (side === 'a') setKids('P13', [{ type: 'assault', at: 'church' }, { type: 'assault', at: 'church' }, { type: 'assault', at: 'church' }]);
      else setKids('P13', [{ type: 'overwatch', at: 'church' }, { type: 'assault', at: 'xroads' }, { type: 'assault', at: 'xroads' }]);
    } else if (d.id === 4) {
      setNode('E', 'seize', 'xroads');
      if (side === 'a') setKids('E', [{ type: 'assault', at: 'xroads' }, { type: 'assault', at: 'xroads' }, { type: 'assault', at: 'xroads' }]);
      else setKids('E', [{ type: 'assault', at: 'xroads' }, { type: 'sbf', at: 'xroads' }, { type: 'reserve', at: 'start2' }]);
    } else if (side === 'a') setNode('B2', 'seize', 'church');
    else {
      setNode('B2', 'recon', 'church');
      const coys = CL.S.nodes.B2 && CL.S.nodes.B2.kids;
      if (coys && coys[0]) setNode(coys[0], 'recon', 'church');
      if (coys && coys[1]) setNode(coys[1], 'seize', 'church');
    }
  }
  function stats() {
    const gb = CL.S.units.filter(u => u.side === 'GB' && u.kind === 'sec');
    const de = CL.S.units.filter(u => u.side === 'DE');
    const men = (arr) => arr.reduce((s, u) => s + (u.state === 'dead' || u.state === 'surr' ? 0 : u.men), 0);
    const coh = (arr) => {
      const live = arr.filter(u => u.state !== 'dead' && u.state !== 'surr');
      if (!live.length) return 0;
      return Math.round(live.reduce((s, u) => s + (u.coh || 0), 0) / live.length);
    };
    return { men: men(gb), coh: coh(gb), emen: men(de), ecoh: coh(de), t: Math.round(CL.S.time) };
  }
  function fmt(s) {
    if (!s) return '';
    return 'Men ' + s.men + ' · Coh ' + s.coh + ' · Enemy ' + s.emen + ' · Enemy coh ' + s.ecoh + ' · ' + s.t + 's';
  }
  function render() {
    const box = $('drillEd');
    if (!box) return;
    if (!T.on) { box.classList.remove('on'); box.innerHTML = ''; return; }
    box.classList.add('on');
    const d = DRILLS[T.drill - 1];
    const s = stats();
    const last = T.last[d.id];
    let h = '<div class="dr-strip">' + DRILLS.map(x => '<button type="button" data-drill="' + x.id + '" class="' + (x.id === T.drill ? 'on' : '') + '">' + x.title + '</button>').join('') + '</div>';
    h += '<p class="dr-line"><b>When:</b> ' + d.when + '</p>';
    h += '<p class="dr-line"><b>Why:</b> ' + d.why + '</p>';
    h += '<div class="dr-runs"><button type="button" data-run="a">' + d.a + '</button><button type="button" data-run="b" class="good">' + d.b + '</button></div>';
    h += '<div class="dr-runs"><button type="button" id="drPause">' + (CL.S.paused ? 'Play' : 'Pause') + '</button><button type="button" id="drEdit">Edit Tactic</button><button type="button" id="drExit">Exit</button></div>';
    h += '<div class="dr-score" id="drScore">Your Men ' + s.men + ' · Your Cohesion ' + s.coh + ' · Enemy Men ' + s.emen + ' · Enemy Cohesion ' + s.ecoh + ' · ' + s.t + 's</div>';
    if (last && last.prev && last.cur) h += '<div class="dr-cmp" id="drCmp">Last Run: ' + fmt(last.prev) + '<br>This Run: ' + fmt(last.cur) + '</div>';
    else if (last && last.cur) h += '<div class="dr-cmp" id="drCmp">This Run: ' + fmt(last.cur) + '</div>';
    box.innerHTML = h;
    box.querySelectorAll('[data-drill]').forEach(b => b.onclick = () => loadDrill(+b.dataset.drill));
    box.querySelectorAll('[data-run]').forEach(b => b.onclick = () => runSide(b.dataset.run));
    $('drPause').onclick = () => { CL.playPause(); render(); };
    $('drEdit').onclick = () => { if ($('bPatterns')) $('bPatterns').click(); };
    $('drExit').onclick = exitDrills;
  }
  function prep(id) {
    T.drill = id;
    const d = DRILLS[id - 1];
    CL.store.set('cl2-level', d.scale);
    CL.newScenario(1, null, 'def');
    if (window.CLUI && CLUI.setCommandLevel) CLUI.setCommandLevel(d.scale, d.unit);
    if (d.squad) pruneSquad();
    if (d.id === 1) { place('P13S1', 1470, 700); }
    if (d.id === 2) { place('P13S1', 1520, 900); }
    if (d.id === 3) ['P13S1', 'P13S2', 'P13S3'].forEach((sid, i) => place(sid, 1411 + i * 24, 820));
    CL.fitCam();
    CL.S.paused = true;
  }
  function loadDrill(id) {
    T.running = false;
    T.side = null;
    T.switched = false;
    prep(id);
    render();
    CL.renderAll();
  }
  function finishRun() {
    if (!T.running) return;
    T.running = false;
    CL.S.paused = true;
    const d = DRILLS[T.drill - 1];
    const cur = stats();
    const rec = T.last[d.id] || {};
    rec.prev = rec.cur || null;
    rec.cur = cur;
    T.last[d.id] = rec;
    render();
  }
  function runSide(side) {
    if (T.running) finishRun();
    prep(T.drill);
    setupDrill(side);
    CL.fitCam();
    if (CL.setSpeedV && CL.speedToV) CL.setSpeedV(CL.speedToV(4));
    if (CL.S.phase !== 'battle') CL.startBattle();
    CL.S.paused = false;
    T.side = side;
    T.running = true;
    T.switched = false;
    render();
  }
  function watch() {
    if (!T.on || !T.running) return;
    const d = DRILLS[T.drill - 1];
    if (d.id === 1 && T.anchor) {
      place('P13S1', T.anchor.x, T.anchor.y);
      const n = CL.S.nodes.P13S1;
      if (n && n.type !== 'hold') setAt('P13S1', 'hold', T.anchor.x, T.anchor.y);
    }
    if (d.id === 2 && T.side === 'b' && !T.switched) {
      place('P13S1', 1520, 900);
      const n = CL.S.nodes.P13S1;
      if (n && n.type !== 'suppress') setNode('P13S1', 'suppress', 'church');
      if (CL.S.time >= 70) {
        T.switched = true;
        setNode('P13S1', 'assault', 'church');
      }
    }
    if (CL.S.time >= d.until || CL.S.endMsg) finishRun();
  }
  function openDrills() {
    T.prevLevel = CL.store.get('cl2-level', 'brigade') || 'brigade';
    T.prevUnit = CL.store.get('cl2-unit', 'B1') || 'B1';
    T.on = true;
    CL.closeOv();
    if (window.CLOnline && CLOnline.ST) CLOnline.ST.lobbyOpen = false;
    document.body.classList.add('drill-on');
    $('sheet').classList.add('drill');
    if ($('pane')) $('pane').hidden = true;
    if ($('liveEd')) $('liveEd').classList.remove('on');
    loadDrill(1);
  }
  function exitDrills() {
    T.on = false;
    T.running = false;
    document.body.classList.remove('drill-on');
    $('sheet').classList.remove('drill');
    if ($('pane')) $('pane').hidden = false;
    render();
    CL.store.set('cl2-level', T.prevLevel);
    CL.store.set('cl2-unit', T.prevUnit);
    CL.newScenario(CL.S.seed || 1, null, 'def');
    if (window.CLUI && CLUI.setCommandLevel) CLUI.setCommandLevel(T.prevLevel, T.prevUnit);
    if (window.CLOnline) CLOnline.openStartScreen(true);
    CL.renderAll();
  }
  function tickScore() {
    if (!T.on) return;
    watch();
    const el = $('drScore');
    if (!el) return;
    const s = stats();
    el.textContent = 'Your Men ' + s.men + ' · Your Cohesion ' + s.coh + ' · Enemy Men ' + s.emen + ' · Enemy Cohesion ' + s.ecoh + ' · ' + s.t + 's';
  }
  setInterval(tickScore, 300);
  window.CLTactics = { openDrills, exitDrills, T, DRILLS };
})();
