/* Command Layers 2 — Start Screen, Open Games List (No Room Codes) & WEGO Simultaneous Online Multiplayer */
(function initOnline() {
  'use strict';
  const CL = window.CL;
  if (!CL) return;

  const FB_BASE = 'https://chummy-games-default-rtdb.firebaseio.com/commandLayers';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function getClientId() {
    let id = CL.store.get('cl2-cid', '');
    if (!id) {
      id = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      CL.store.set('cl2-cid', id);
    }
    return id;
  }

  function hashPw(pw) {
    if (!pw) return '';
    let h = 2166136261;
    for (let i = 0; i < pw.length; i++) { h ^= pw.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }

  const ST = {
    cid: getClientId(),
    name: CL.store.get('cl2-name', 'Commander'),
    active: null,       // { id, title, mode: '1v1'|'coop'|'local', turnLen, seed, role: 'host'|'guest', side: 'GB'|'DE', turn, phase: 'plan'|'wait'|'play', targetTime, localStep: 1|2 }
    games: [],
    fbError: null,
    pollTimer: null,
    lobbyOpen: false,
    showCreate: false,
  };

  async function fbReq(path, method, body) {
    const opts = { method: method || 'GET', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(FB_BASE + path + '.json', opts);
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  function captureSideOrders(side) {
    const bns = side === 'DE' ? CL.DBNS : CL.BNS;
    const out = {};
    for (const B of bns) {
      const n = CL.S.nodes[B.id];
      if (!n) continue;
      out[B.id] = { type: n.type, target: n.target ? { x: Math.round(n.target.x), y: Math.round(n.target.y) } : null, aggr: n.aggr };
    }
    return out;
  }

  function applySideOrders(side, orders) {
    if (!orders) return;
    const prevPov = CL.S.pov;
    CL.S.pov = side;
    for (const id in orders) {
      const n = CL.S.nodes[id];
      const o = orders[id];
      if (!n || !o) continue;
      n.aggr = o.aggr != null ? o.aggr : n.aggr;
      CL.applyProp(n, { type: o.type, target: o.target || n.target }, 'you');
    }
    CL.S.pov = prevPov;
  }

  function saveLocalCache(gameId, data) {
    try { CL.store.set('cl2-game-' + gameId, JSON.stringify(data)); } catch (e) {}
  }

  function stopPoll() {
    if (ST.pollTimer) { clearInterval(ST.pollTimer); ST.pollTimer = null; }
  }

  function syncBar() {
    const bar = $('onlineBar');
    if (!bar) return;
    if (!ST.active) { bar.hidden = true; return; }
    const g = ST.active;
    bar.hidden = false;
    const sideLabel = g.mode === 'coop' ? 'British Co-op' : (g.side === 'DE' ? 'German' : 'British');
    let statusTxt = '';
    let btnHtml = '';
    if (g.phase === 'plan') {
      statusTxt = g.mode === 'local'
        ? ('Player ' + g.localStep + ' (' + (g.localStep === 1 ? 'British' : 'German') + ') — Set orders, then tap Ready')
        : ('Turn ' + g.turn + ' Planning (' + sideLabel + ') — Edit orders, then tap Ready');
      btnHtml = '<button id="obReady" class="green">✅ Ready (Turn ' + g.turn + ')</button>';
    } else if (g.phase === 'wait') {
      statusTxt = 'Turn ' + g.turn + ' locked! Waiting for other commander…';
      btnHtml = '<button id="obCheck" class="gold">Check</button>';
    } else {
      const rem = Math.max(0, Math.ceil((g.targetTime || 0) - CL.S.time));
      statusTxt = 'Playing Turn ' + g.turn + ' (' + rem + 's left in turn)';
      btnHtml = '';
    }
    bar.innerHTML = '<div class="ob-info"><b>' + esc(g.title) + '</b><small>' + esc(statusTxt) + '</small></div>' +
      btnHtml + '<button id="obLobby">Lobby</button>';
    if ($('obReady')) $('obReady').onclick = submitTurnReady;
    if ($('obCheck')) $('obCheck').onclick = pollActiveGame;
    if ($('obLobby')) $('obLobby').onclick = () => openStartScreen(true);
  }

  function runTurnPlayback(turnNum, gbOrders, deOrders) {
    const g = ST.active;
    if (!g) return;
    g.phase = 'play';
    g.targetTime = turnNum * g.turnLen;
    applySideOrders('GB', gbOrders);
    if (g.mode !== 'coop') applySideOrders('DE', deOrders);
    if (CL.S.phase === 'plan') CL.startBattle();
    CL.S.paused = false;
    CL.renderAll();
    syncBar();
  }

  // Hook into game.js tick() to auto-pause cleanly at WEGO turn boundary
  CL.onTick = () => {
    const g = ST.active;
    if (!g || g.phase !== 'play') return;
    if (CL.S.time >= g.targetTime || CL.S.endMsg) {
      CL.S.paused = true;
      g.turn += 1;
      g.phase = 'plan';
      g.localStep = 1;
      if (g.mode === 'local' && window.CLUI) window.CLUI.setPlayerSide('GB');
      if (g.mode !== 'local') {
        fbReq('/games/' + g.id, 'PATCH', { turn: g.turn, updatedAt: Date.now() }).catch(() => {});
      }
      CL.renderAll();
      syncBar();
    }
  };

  async function submitTurnReady() {
    const g = ST.active;
    if (!g) return;
    if (g.mode === 'local') {
      if (g.localStep === 1) {
        g._localGB = captureSideOrders('GB');
        g.localStep = 2;
        if (window.CLUI) window.CLUI.setPlayerSide('DE');
        CL.select('D1', true);
        syncBar();
        return;
      } else {
        const deO = captureSideOrders('DE');
        if (window.CLUI) window.CLUI.setPlayerSide('GB');
        runTurnPlayback(g.turn, g._localGB, deO);
        return;
      }
    }

    const orders = captureSideOrders(g.side);
    const patch = {};
    if (g.role === 'host') { patch.hostReady = true; patch.hostOrders = orders; }
    else { patch.guestReady = true; patch.guestOrders = orders; }
    g.phase = 'wait';
    syncBar();
    try {
      await fbReq('/games/' + g.id + '/turns/t' + g.turn, 'PATCH', patch);
      await fbReq('/games/' + g.id, 'PATCH', { updatedAt: Date.now() });
      await pollActiveGame();
    } catch (e) {
      ST.fbError = 'Could not reach online server (' + e.message + ').';
      g.phase = 'plan';
      syncBar();
    }
  }

  async function pollActiveGame() {
    const g = ST.active;
    if (!g || g.mode === 'local' || g.phase !== 'wait') return;
    try {
      const tData = await fbReq('/games/' + g.id + '/turns/t' + g.turn, 'GET');
      if (tData && tData.hostReady && tData.guestReady) {
        const gbO = g.mode === 'coop' ? Object.assign({}, tData.hostOrders || {}, tData.guestOrders || {}) : (tData.hostOrders || {});
        const deO = g.mode === 'coop' ? null : (tData.guestOrders || {});
        runTurnPlayback(g.turn, gbO, deO);
      }
    } catch (e) {}
  }

  function startOnlineSession(gameId, data, role) {
    stopPoll();
    const isMirror = data.mode === '1v1';
    CL.S.modePref = isMirror ? 'mirror' : 'def';
    CL.disableDeAI = isMirror;
    CL.newScenario(data.seed || 1, null, isMirror ? 'mirror' : 'def');
    CL.fitCam();
    const side = (data.mode === '1v1' && role === 'guest') ? 'DE' : 'GB';
    if (window.CLUI) window.CLUI.setPlayerSide(side);

    // Deterministically replay completed turns so Save & Resume lands at exact state!
    const curTurn = data.turn || 1;
    const turns = data.turns || {};
    for (let t = 1; t < curTurn; t++) {
      const td = turns['t' + t];
      if (!td) break;
      const gbO = data.mode === 'coop' ? Object.assign({}, td.hostOrders || {}, td.guestOrders || {}) : (td.hostOrders || {});
      applySideOrders('GB', gbO);
      if (isMirror) applySideOrders('DE', td.guestOrders || {});
      if (CL.S.phase === 'plan') CL.startBattle();
      CL.S.paused = true;
      CL.fast(data.turnLen || 90);
    }
    CL.S.paused = true;

    const curTd = turns['t' + curTurn] || {};
    const alreadyReady = (role === 'host' && curTd.hostReady) || (role === 'guest' && curTd.guestReady);
    ST.active = {
      id: gameId,
      title: data.title || 'Online Game',
      mode: data.mode || '1v1',
      turnLen: data.turnLen || 90,
      seed: data.seed || 1,
      role: role,
      side: side,
      turn: curTurn,
      phase: alreadyReady ? 'wait' : 'plan',
      targetTime: curTurn * (data.turnLen || 90),
    };
    saveLocalCache(gameId, data);
    ST.pollTimer = setInterval(pollActiveGame, 3500);
    CL.closeOv();
    ST.lobbyOpen = false;
    CL.select(side === 'DE' ? 'D1' : 'B1', false);
    CL.renderAll();
    syncBar();
  }

  function startLocalPassAndPlay() {
    stopPoll();
    CL.S.modePref = 'mirror';
    CL.disableDeAI = true;
    const seed = Math.floor(Math.random() * 9000) + 100;
    CL.newScenario(seed, null, 'mirror');
    CL.fitCam();
    if (window.CLUI) window.CLUI.setPlayerSide('GB');
    ST.active = {
      id: 'local-' + seed,
      title: 'Pass & Play 1v1',
      mode: 'local',
      turnLen: 90,
      seed: seed,
      role: 'host',
      side: 'GB',
      turn: 1,
      phase: 'plan',
      localStep: 1,
      targetTime: 90,
    };
    CL.closeOv();
    ST.lobbyOpen = false;
    CL.renderAll();
    syncBar();
  }


  function levelPickerHTML() {
    const lv = CL.store.get('cl2-level', 'brigade') || 'brigade';
    let unit = CL.store.get('cl2-unit', 'B1') || 'B1';
    const seg = (items, attr, cur) => '<div class="lvl-seg">' + items.map(([k, l]) => '<button type="button" data-' + attr + '="' + k + '" class="' + (k === cur ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    let units = '';
    if (lv === 'battalion') units = seg([['B1', '1st Bn'], ['B2', '2nd Bn'], ['B3', '3rd Bn']], 'cmdunit', /^B[123]$/.test(unit) ? unit : 'B1');
    if (lv === 'company') units = seg(['A','B','C','D','E','F','G','H','I'].map(c => [c, c]), 'cmdunit', /^[A-I]$/.test(unit) ? unit : 'A');
    if (lv === 'platoon') {
      const pls = [];
      for (let i = 0; i < 9; i++) for (let p = 1; p <= 3; p++) {
        const id = 'P' + (i * 3 + p);
        const coy = 'ABCDEFGHI'[i];
        pls.push([id, coy + '-' + p]);
      }
      units = seg(pls, 'cmdunit', /^P\d+$/.test(unit) ? unit : 'P1');
    }
    return '<div class="lvl-box" id="cmdLevelPick"><div class="lvl-lbl">Command Level</div>' +
      seg([['brigade','Brigade'],['battalion','Battalion'],['company','Company'],['platoon','Platoon']], 'cmdlv', lv) +
      units + '</div>';
  }

  function readLevelChoice() {
    const level = (document.querySelector('[data-cmdlv].on') || {}).dataset;
    const unitBtn = document.querySelector('[data-cmdunit].on');
    const lv = level && level.cmdlv ? level.cmdlv : (CL.store.get('cl2-level', 'brigade') || 'brigade');
    let unit = unitBtn ? unitBtn.dataset.cmdunit : (CL.store.get('cl2-unit', 'B1') || 'B1');
    if (lv === 'brigade') unit = 'B1';
    if (lv === 'battalion' && !/^B[123]$/.test(unit)) unit = 'B1';
    if (lv === 'company' && !/^[A-I]$/.test(unit)) unit = 'A';
    if (lv === 'platoon' && !/^P\d+$/.test(unit)) unit = 'P1';
    return { lv, unit };
  }
  function startSinglePlay(mode) {
    stopPoll();
    ST.active = null;
    CL.disableDeAI = false;
    CL.S.modePref = mode === 'mirror' ? 'mirror' : 'def';
    CL.store.set('cl-mode', CL.S.modePref);
    CL.newScenario(CL.S.seed || 1, null, CL.S.modePref);
    if (window.CLUI) window.CLUI.setPlayerSide('GB');
    CL.fitCam();
    CL.closeOv();
    ST.lobbyOpen = false;
    const choice = readLevelChoice();
    if (window.CLUI && window.CLUI.setCommandLevel) window.CLUI.setCommandLevel(choice.lv, choice.unit);
    CL.select(choice.lv === 'brigade' ? 'B1' : choice.unit, false);
    CL.renderAll();
    syncBar();
  }

  async function fetchOpenGames() {
    ST.fbError = null;
    try {
      const raw = await fbReq('/games', 'GET');
      const list = [];
      if (raw && typeof raw === 'object') {
        for (const id in raw) {
          const g = raw[id];
          if (!g || !g.title) continue;
          list.push(Object.assign({ id: id }, g));
        }
      }
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      ST.games = list.slice(0, 30);
    } catch (e) {
      ST.games = [];
      ST.fbError = e.status === 401 || e.status === 403
        ? 'Online games database is waiting for permission. Single Play & Local Pass-and-Play work right away!'
        : 'Could not reach Online Games right now. You can still play Single Play or Local Pass-and-Play.';
    }
    if (ST.lobbyOpen) renderStartScreen();
  }

  async function createOnlineGame(title, playerName, mode, password, turnLen) {
    const cleanName = (playerName || 'Commander').trim().slice(0, 24) || 'Commander';
    const cleanTitle = (title || 'Normandy Sector').trim().slice(0, 36) || 'Normandy Sector';
    ST.name = cleanName;
    CL.store.set('cl2-name', cleanName);
    const id = 'g_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const data = {
      title: cleanTitle,
      mode: mode,
      turnLen: Number(turnLen) || 90,
      seed: Math.floor(Math.random() * 9000) + 100,
      turn: 1,
      status: 'open',
      pwHash: hashPw(password || ''),
      hasPw: Boolean(password && password.length > 0),
      host: { id: ST.cid, name: cleanName },
      guest: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      turns: {}
    };
    try {
      await fbReq('/games/' + id, 'PUT', data);
      ST.showCreate = false;
      startOnlineSession(id, data, 'host');
    } catch (e) {
      ST.fbError = 'Could not create online game (' + e.message + '). Try Single Play or Local Pass-and-Play.';
      renderStartScreen();
    }
  }

  async function joinOrResumeGame(game) {
    const isHost = game.host && game.host.id === ST.cid;
    const isGuest = game.guest && game.guest.id === ST.cid;
    if (isHost) { startOnlineSession(game.id, game, 'host'); return; }
    if (isGuest) { startOnlineSession(game.id, game, 'guest'); return; }
    if (game.hasPw) {
      const entered = window.prompt('This game has a password. Enter password to join:');
      if (entered === null) return;
      if (hashPw(entered) !== game.pwHash) {
        window.alert('Incorrect password.');
        return;
      }
    }
    const guestObj = { id: ST.cid, name: ST.name || 'Commander 2' };
    try {
      await fbReq('/games/' + game.id, 'PATCH', { guest: guestObj, status: 'active', updatedAt: Date.now() });
      const updated = Object.assign({}, game, { guest: guestObj, status: 'active' });
      startOnlineSession(game.id, updated, 'guest');
    } catch (e) {
      ST.fbError = 'Could not join game (' + e.message + ').';
      renderStartScreen();
    }
  }

  function renderStartScreen() {
    const hasSave = Boolean(CL.store.get('cl-slot1', '') || CL.store.get('cl-slot2', ''));
    let gamesHtml = '';
    if (ST.fbError) {
      gamesHtml = '<div class="ic-box ic-warn">' + esc(ST.fbError) + '</div>';
    } else if (!ST.games.length) {
      gamesHtml = '<div class="empty" style="padding:10px 4px">No open online games yet. Tap <b>Create Online Game</b> to start one!</div>';
    } else {
      gamesHtml = ST.games.map((g) => {
        const isMine = (g.host && g.host.id === ST.cid) || (g.guest && g.guest.id === ST.cid);
        const isFull = Boolean(g.guest) && !isMine;
        const modePill = g.mode === 'coop' ? '<span class="pill pill-green">Co-op</span>' : '<span class="pill pill-blue">1v1 Mirror</span>';
        const lockPill = g.hasPw ? '<span class="pill pill-gold">Password</span>' : '';
        const stTxt = isMine ? ('Your game · Turn ' + (g.turn || 1)) : (g.guest ? ('In progress · Turn ' + (g.turn || 1)) : 'Open · Waiting for Player 2');
        const btnLbl = isMine ? 'Resume' : (isFull ? 'Full' : 'Join');
        return '<div class="game-row">' +
          '<div class="gr-info"><b>' + esc(g.title) + '</b><small>' + modePill + lockPill + 'Host: ' + esc((g.host && g.host.name) || 'Commander') + ' · ' + esc(stTxt) + '</small></div>' +
          '<button class="' + (isMine ? 'green' : 'blue') + '" data-gjoin="' + esc(g.id) + '"' + (isFull ? ' disabled' : '') + '>' + btnLbl + '</button>' +
        '</div>';
      }).join('');
    }

    const createForm = ST.showCreate ? (
      '<div class="ov-sec" style="border-color:var(--gold-hi)">' +
        '<h4>New Online Game</h4>' +
        '<div class="field"><label>Game Name</label><input id="cgTitle" value="Normandy Sector" maxlength="36"></div>' +
        '<div class="field"><label>Your Commander Name</label><input id="cgName" value="' + esc(ST.name) + '" maxlength="24"></div>' +
        '<div class="field"><label>Game Mode</label><select id="cgMode"><option value="1v1">1v1 Mirror (British vs German)</option><option value="coop">Co-op Brigade (2 Players vs AI)</option></select></div>' +
        '<div class="field"><label>Turn Length (Simultaneous WEGO)</label><select id="cgLen"><option value="60">60 seconds per turn (Fast)</option><option value="90" selected>90 seconds per turn (Standard)</option><option value="120">120 seconds per turn (Deep)</option></select></div>' +
        '<div class="field"><label>Optional Password (leave blank for public)</label><input id="cgPw" type="password" placeholder="Optional"></div>' +
        '<div class="btn-grid"><button id="cgCancel">Cancel</button><button id="cgGo" class="green">Create & Start</button></div>' +
      '</div>'
    ) : '';

    CL.openOv(
      '<h2>Command Layers 2</h2>' +
      '<p class="ov-sub">Simple, clear battalion command with easy objective editing and saveable online play.</p>' +
      '<div class="ov-sec">' +
        '<h4>Single Play</h4>' +
        levelPickerHTML() +
        '<div class="btn-grid">' +
          '<button id="spClassic" class="green">Play Classic</button>' +
          '<button id="spMirror" class="blue">Play Mirror</button>' +
        '</div>' +
        (hasSave ? '<div style="margin-top:8px"><button id="spLoad" style="width:100%">Load Saved Game</button></div>' : '') +
      '</div>' +
      createForm +
      '<div class="ov-sec">' +
        '<h4>Online Open Games <span style="flex:1"></span><button id="ogRefresh" style="min-height:30px;font-size:12px;padding:0 8px">Refresh</button></h4>' +
        gamesHtml +
        '<div class="btn-stack" style="margin-top:9px">' +
          (!ST.showCreate ? '<button id="ogNew" class="gold">Create Online Game</button>' : '') +
          '<button id="ogLocal">Local Pass-and-Play</button>' +
        '</div>' +
      '</div>' +
      '<div class="btn-grid">' +
        '<a class="btn-link" href="editor.html#bn">Edit Patterns</a>' +
        '<button id="stClose">Close</button>' +
      '</div>',
      'start-screen'
    );

    document.querySelectorAll('[data-cmdlv]').forEach((btn) => {
      btn.onclick = () => {
        const lv = btn.dataset.cmdlv;
        CL.store.set('cl2-level', lv);
        if (lv === 'battalion') CL.store.set('cl2-unit', 'B1');
        else if (lv === 'company') CL.store.set('cl2-unit', 'A');
        else if (lv === 'platoon') CL.store.set('cl2-unit', 'P1');
        else CL.store.set('cl2-unit', 'B1');
        renderStartScreen();
      };
    });
    document.querySelectorAll('[data-cmdunit]').forEach((btn) => {
      btn.onclick = () => { CL.store.set('cl2-unit', btn.dataset.cmdunit); renderStartScreen(); };
    });
    if ($('spClassic')) $('spClassic').onclick = () => startSinglePlay('def');
    if ($('spMirror')) $('spMirror').onclick = () => startSinglePlay('mirror');
    if ($('spLoad')) $('spLoad').onclick = () => { CL.loadPlan(1); CL.closeOv(); ST.lobbyOpen = false; };
    if ($('ogRefresh')) $('ogRefresh').onclick = fetchOpenGames;
    if ($('ogNew')) $('ogNew').onclick = () => { ST.showCreate = true; renderStartScreen(); };
    if ($('ogLocal')) $('ogLocal').onclick = startLocalPassAndPlay;
    if ($('cgCancel')) $('cgCancel').onclick = () => { ST.showCreate = false; renderStartScreen(); };
    if ($('cgGo')) $('cgGo').onclick = () => createOnlineGame($('cgTitle').value, $('cgName').value, $('cgMode').value, $('cgPw').value, $('cgLen').value);
    if ($('stClose')) $('stClose').onclick = () => { CL.closeOv(); ST.lobbyOpen = false; };
    document.querySelectorAll('[data-gjoin]').forEach((btn) => {
      btn.onclick = () => {
        const g = ST.games.find(x => x.id === btn.dataset.gjoin);
        if (g) joinOrResumeGame(g);
      };
    });
  }

  function openStartScreen(refresh) {
    ST.lobbyOpen = true;
    renderStartScreen();
    if (refresh !== false) fetchOpenGames();
  }

  $('bOnlineTop').onclick = () => openStartScreen(true);

  window.CLOnline = {
    ST,
    openStartScreen,
    fetchOpenGames,
    syncBar,
    isPlanning: () => Boolean(ST.active && ST.active.phase === 'plan'),
  };

  // Open Start Screen on boot so Single Play + Open Online Games are immediately clear
  openStartScreen(true);
})();