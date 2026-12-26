/* Command Layers 2 — Simple View, Plain-English Objective Editor, Plan Arrows & Info Cards */
(function initSimpleUI() {
  'use strict';
  const CL = window.CL;
  if (!CL) return;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const ACTION_META = {
    seize:     { icon: '⚔', name: 'Attack',   one: 'Capture this place with covering fire and an assault.', good: 'Takes key villages and pushes the enemy back.', warn: 'Risky if your unit is tired or has no covering fire.' },
    clear:     { icon: '🧹', name: 'Clear',    one: 'Sweep enemies out of this area step by step.', good: 'Great for woods, ridges, and mopping up pockets.', warn: 'Slower than a direct attack if enemies dig in.' },
    defend:    { icon: '🛡', name: 'Defend',   one: 'Dig in and stop any enemy trying to take this ground.', good: 'Strong cover bonus and saves your troops.', warn: 'Your unit will not push forward to capture new spots.' },
    hold:      { icon: '⚓', name: 'Hold',     one: 'Stay at this position and keep control of it.', good: 'Simple way to lock down a captured village.', warn: 'Vulnerable if enemies flank from the side.' },
    recon:     { icon: '👁', name: 'Scout',    one: 'Move forward carefully to spot hidden enemies.', good: 'Reveals enemies early so your other units can plan.', warn: 'Light fighting strength—pull back if fired on.' },
    sbf:       { icon: '🔥', name: 'Support',  one: 'Shoot at enemies from cover to pin them down.', good: 'Makes it much safer for friendly units to attack.', warn: 'Needs a clear view of the target to be effective.' },
    suppress:  { icon: '🔥', name: 'Pin Fire', one: 'Pour steady fire on enemies to keep their heads down.', good: 'Stops enemies from shooting back accurately.', warn: 'Does not capture the objective by itself.' },
    overwatch: { icon: '👀', name: 'Watch',    one: 'Watch an area from cover and shoot enemies who move.', good: 'Protects advancing teammates from surprise ambushes.', warn: 'Stays behind the front line.' },
    regroup:   { icon: '💚', name: 'Regroup',  one: 'Pause in cover to catch breath and rebuild unit energy.', good: 'Restores Energy (Cohesion) so attacks succeed.', warn: 'Takes a couple of minutes before they move again.' },
    move:      { icon: '➜', name: 'Move',     one: 'March directly to a new spot on the map.', good: 'Fastest way to reposition your troops.', warn: 'Troops are more exposed while marching in the open.' },
    reserve:   { icon: '⏳', name: 'Reserve',  one: 'Wait safely behind the line ready to help where needed.', good: 'Keeps fresh troops ready for counter-attacks.', warn: 'Not helping on the front line until you give a new order.' },
    screen:    { icon: '🚧', name: 'Guard',    one: 'Spread out to watch a flank and warn of enemies.', good: 'Prevents surprise attacks from the side.', warn: 'Too thin to stop a full battalion attack alone.' },
    assault:   { icon: '⚡', name: 'Assault',  one: 'Close in fast to drive pinned enemies off the spot.', good: 'Finishes off suppressed enemies quickly.', warn: 'Very costly if the enemy is not pinned first.' },
  };

  const STATUS_META = {
    planned:  { label: 'Ready',    cls: 'st-ready' },
    moving:   { label: 'Moving',   cls: 'st-moving' },
    engaging: { label: 'Fighting', cls: 'st-fighting' },
    achieved: { label: 'Done',     cls: 'st-done' },
    failed:   { label: 'Blocked',  cls: 'st-blocked' },
    changed:  { label: 'Updated',  cls: 'st-fighting' },
  };

  const STAT_INFO = {
    health: {
      icon: '❤️',
      title: 'Unit Health (Troops Left)',
      one: 'Shows what percent of soldiers in this unit are still able to fight.',
      good: 'Green (70%+) means the unit is strong and ready for tough fights.',
      warn: 'Red (under 40%) means heavy losses—switch to Defend or Regroup.'
    },
    energy: {
      icon: '⚡',
      title: 'Unit Energy (Cohesion)',
      one: 'Shows how organized and ready the soldiers are to work together.',
      good: 'High Energy (Green) lets your unit move fast and attack smoothly.',
      warn: 'Low Energy (Red/Gold) makes attacks stall—tap Regroup to recharge.'
    },
    commander: {
      icon: '🎖',
      title: 'Unit Commander',
      one: 'Each Battalion and Company has a commander with their own judgment and style.',
      good: 'Good commanders warn you before a risky plan and suggest smart fixes.',
      warn: 'Bold or stubborn commanders may push back if they think an order is bad.'
    },
    overview: {
      icon: '🗺',
      title: 'How Command Layers 2 Works',
      one: 'Give simple objectives to your 3 Battalions and watch their companies and platoons carry them out.',
      good: 'Blue = Your units, Green = Healthy/Done, Gold = Goal/Target, Red = Enemy/Danger.',
      warn: 'Tap any Battalion card, pick an Action and Target, then press Play (or Ready in Online games).'
    }
  };

  const UI = {
    simpleMode: true,
    showArrows: true,
    expandedCoys: new Set(),
    playerSide: 'GB',
    speaking: false,
  };

  function actionInfo(type) {
    return ACTION_META[type] || {
      icon: (CL.T[type] && CL.T[type][0]) || '◎',
      name: (CL.T[type] && CL.T[type][1]) || type,
      one: 'Carry out this military task.',
      good: 'Follows your current battle plan.',
      warn: 'Watch enemy fire along the way.'
    };
  }

  function friendlyUnitName(n) {
    if (!n) return 'Unit';
    if (n.level === 'bn') {
      const m = n.id.match(/^([BD])(\d)$/);
      if (m) {
        const ord = m[2] === '1' ? '1st' : m[2] === '2' ? '2nd' : '3rd';
        return m[1] === 'D' ? (ord + ' German Battalion') : (ord + ' Battalion');
      }
    }
    if (n.level === 'coy') {
      return CL.nodeName(n).replace(/\bCoy\b/i, 'Company').replace(/\bBn\b/i, 'Battalion');
    }
    return CL.nodeName(n).replace(/\bBn\b/g, 'Battalion').replace(/\bCoy\b/g, 'Company').replace(/\bPl\b/g, 'Platoon').replace(/\bSec\b/g, 'Squad');
  }

  function plainMood(c) {
    if (!c) return 'Steady';
    const parts = [];
    if (c.judg >= 0.65) parts.push('Sharp');
    else if (c.judg <= 0.35) parts.push('Uncertain');
    else parts.push('Steady');
    if (c.obed >= 0.65) parts.push('Loyal');
    else if (c.obed <= 0.35) parts.push('Independent');
    return parts.join(' · ');
  }

  function describeNodePlan(n) {
    const ds = CL.dispSpec(n);
    const act = actionInfo(ds.type);
    const tgt = ds.target ? CL.tName(ds.target) : 'position';
    if (n.level === 'bn' && n.kids && n.kids.length) {
      const bits = n.kids.map((cid) => {
        const cn = CL.S.nodes[cid];
        if (!cn || !cn.type) return null;
        const ca = actionInfo(cn.type);
        const ct = cn.target ? CL.tName(cn.target) : '';
        const shortC = cid.replace(/^D/, '') + ' Co';
        return shortC + ' ' + ca.name.toLowerCase() + 's' + (ct ? ' ' + ct : '');
      }).filter(Boolean);
      return {
        headline: friendlyUnitName(n) + ' will ' + act.name + ' ' + tgt,
        detail: bits.length ? (bits.join(' · ') + '.') : act.one
      };
    }
    return {
      headline: act.icon + ' ' + act.name + ' ' + tgt,
      detail: act.one
    };
  }

  function barCls(pct) {
    return pct >= 70 ? 'bar-green' : pct >= 40 ? 'bar-gold' : 'bar-red';
  }

  function getAdvice(n) {
    const warns = CL.warnsOf ? CL.warnsOf(n) : [];
    const coh = Math.round(CL.cohOf(n));
    if (coh < 55 && n.type !== 'regroup') {
      return { text: 'Low energy (' + coh + '%) — troops are tired and may stall.', fixLabel: '💚 Regroup', fixAction: 'regroup' };
    }
    if (warns.length) {
      const w = warns[0];
      if (/fire|support/i.test(w)) {
        return { text: 'Needs covering fire before attacking.', fixLabel: '🛡 Careful Style', fixAction: 'careful' };
      }
      return { text: w, fixLabel: '🛡 Careful Style', fixAction: 'careful' };
    }
    return null;
  }

  function getPlayerBns() {
    return UI.playerSide === 'DE' && CL.S.mirror ? CL.DBNS : CL.BNS;
  }

  function renderSimpleEditor(n) {
    const ds = CL.dispSpec(n);
    const allowedTypes = CL.TYPES[n.level] || ['seize', 'defend', 'recon', 'regroup'];
    const typeChips = allowedTypes.map((t) => {
      const a = actionInfo(t);
      return '<button class="ch' + (t === ds.type ? ' on' : '') + '" data-sact="type" data-nid="' + n.id + '" data-val="' + t + '">' + a.icon + ' ' + esc(a.name) + '</button>';
    }).join('');

    const here = CL.nodePos(n).x ? CL.nodePos(n) : (ds.target || { x: 1500, y: 500 });
    const curTargetName = ds.target ? CL.tName(ds.target) : '';
    const sortedFeats = CL.FEATS.slice().sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y));
    const shownFeats = CL.S.moreFeats ? sortedFeats : sortedFeats.filter((f, i) => i < 6 || f.name === curTargetName);
    const featChips = shownFeats.map((f) => '<button class="ch' + (curTargetName === f.name ? ' on' : '') + '" data-sact="feat" data-nid="' + n.id + '" data-val="' + f.id + '">' + f.icon + ' ' + esc(f.name) + '</button>').join('') +
      (sortedFeats.length > shownFeats.length ? '<button class="ch" data-sact="moreFeats" data-nid="' + n.id + '">＋ More</button>' : '');

    const styleLabels = [['🛡 Careful', 0], ['⚖ Balanced', 1], ['⚡ Bold', 2]];
    const styleBtns = styleLabels.map(([lbl, idx]) => '<button class="' + (n.aggr === idx ? 'on' : '') + '" data-sact="aggr" data-nid="' + n.id + '" data-val="' + idx + '">' + lbl + '</button>').join('');

    const isBn = n.level === 'bn';
    const showCoys = isBn && UI.expandedCoys.has(n.id);
    let coysHtml = '';
    if (showCoys && n.kids && n.kids.length) {
      coysHtml = '<div class="coys-wrap">' + n.kids.map((cid) => {
        const cn = CL.S.nodes[cid];
        if (!cn) return '';
        const cds = CL.dispSpec(cn);
        const ca = actionInfo(cds.type);
        const ct = cds.target ? CL.tName(cds.target) : 'area';
        const isSel = CL.S.sel === cid;
        return '<div class="coy-mini' + (isSel ? ' sel' : '') + '" data-sact="select" data-nid="' + cid + '">' +
          '<div class="cm-txt"><b>' + esc(friendlyUnitName(cn)) + '</b><small>' + ca.icon + ' ' + esc(ca.name) + ' ' + esc(ct) + ' · Energy ' + Math.round(CL.cohOf(cn)) + '%</small></div>' +
          '<button class="info-btn" data-sact="info" data-nid="' + cid + '" aria-label="Company info">ⓘ</button></div>';
      }).join('') + '</div>';
    }

    return '<div class="obj-editor">' +
      '<div class="step-lbl">1. What should they do?</div>' +
      '<div class="chips">' + typeChips + '</div>' +
      '<div class="step-lbl">2. Where should they go?</div>' +
      '<div class="chips"><button class="ch gold-ch' + (CL.S.pickMode && CL.S.sel === n.id ? ' on' : '') + '" data-sact="pickMap" data-nid="' + n.id + '">📍 Tap Map</button>' + featChips + '</div>' +
      '<div class="step-lbl">3. Fighting style</div>' +
      '<div class="style-seg">' + styleBtns + '</div>' +
      '<div class="card-foot">' +
        (isBn ? '<button data-sact="toggleCoys" data-nid="' + n.id + '">' + (showCoys ? '▾ Hide Companies' : '▸ Companies (' + n.kids.length + ')') + '</button>' : '<button data-sact="select" data-nid="' + n.parent + '">↑ Back to Battalion</button>') +
        '<a class="btn-link" href="editor.html#' + (n.level === 'bn' ? 'bn' : 'coy') + '">🛠 Edit Rules</a>' +
        '<button data-sact="info" data-nid="' + n.id + '">ⓘ Info</button>' +
      '</div>' + coysHtml + '</div>';
  }

  function renderSimpleOrders() {
    const modeBar = '<div class="mode-bar">' +
      '<div class="seg-pill" role="tablist" aria-label="View mode">' +
        '<button class="' + (UI.simpleMode ? 'on' : '') + '" data-sact="mode" data-val="simple">Simple View</button>' +
        '<button class="' + (!UI.simpleMode ? 'on' : '') + '" data-sact="mode" data-val="tree">Full Tree</button>' +
      '</div><span class="sp"></span>' +
      '<a class="btn-link" href="editor.html#bn">🛠 Edit Objectives</a></div>';

    if (!UI.simpleMode) {
      const selNode = CL.S.sel && CL.S.nodes[CL.S.sel];
      const ed = selNode && selNode.type ? ('<div class="bn-card sel"><div class="bn-head"><div class="bn-badge">' + esc(selNode.id) + '</div><div class="bn-title"><b>' + esc(friendlyUnitName(selNode)) + '</b><small>' + esc(describeNodePlan(selNode).headline) + '</small></div><button class="info-btn" data-sact="info" data-nid="' + selNode.id + '">ⓘ</button></div>' + renderSimpleEditor(selNode) + '</div>') : '';
      $('pOrders').innerHTML = modeBar + ed + '<div class="tree">' + CL.treeHTML() + '</div>';
      return;
    }

    const bns = getPlayerBns();
    const selNode = CL.S.sel ? CL.S.nodes[CL.S.sel] : null;
    let coyTopHtml = '';
    if (selNode && selNode.level !== 'bn') {
      const plan = describeNodePlan(selNode);
      const st = STATUS_META[selNode.status] || STATUS_META.planned;
      const coh = Math.round(CL.cohOf(selNode));
      const hp = Math.round(CL.strength(CL.unitsUnder(selNode)) * 100);
      coyTopHtml = '<div class="bn-card sel">' +
        '<div class="bn-head" data-sact="select" data-nid="' + selNode.id + '">' +
          '<div class="bn-badge">' + esc(selNode.id) + '</div>' +
          '<div class="bn-title"><b>' + esc(friendlyUnitName(selNode)) + '</b><small>' + esc(CL.cname(CL.cmdrOf(selNode))) + ' · ' + plainMood(CL.cmdrOf(selNode)) + '</small></div>' +
          '<span class="st-pill ' + st.cls + '">' + st.label + '</span>' +
          '<button class="info-btn" data-sact="info" data-nid="' + selNode.id + '" aria-label="Unit info">ⓘ</button></div>' +
        '<div class="plan-sum"><div class="obj-line">' + esc(plan.headline) + '</div>' + esc(plan.detail) + '</div>' +
        '<div class="stat-row">' +
          '<div class="stat-box" data-sact="statInfo" data-val="health"><div class="stat-top"><span>❤️ Health</span><span>' + hp + '%</span></div><div class="bar-track"><div class="bar-fill ' + barCls(hp) + '" style="width:' + hp + '%"></div></div></div>' +
          '<div class="stat-box" data-sact="statInfo" data-val="energy"><div class="stat-top"><span>⚡ Energy</span><span>' + coh + '%</span></div><div class="bar-track"><div class="bar-fill ' + barCls(coh) + '" style="width:' + coh + '%"></div></div></div>' +
        '</div>' + renderSimpleEditor(selNode) + '</div>';
    }

    const cardsHtml = bns.map((B, idx) => {
      const n = CL.S.nodes[B.id];
      if (!n) return '';
      const isSel = CL.S.sel === B.id;
      const st = STATUS_META[n.status] || STATUS_META.planned;
      const plan = describeNodePlan(n);
      const hp = Math.round(CL.strength(CL.unitsUnder(n)) * 100);
      const coh = Math.round(CL.cohOf(n));
      const cmdr = CL.cmdrOf(n);
      const adv = getAdvice(n);
      const ord = idx === 0 ? '1st' : idx === 1 ? '2nd' : '3rd';
      return '<div class="bn-card' + (isSel ? ' sel' : '') + '">' +
        '<div class="bn-head" data-sact="select" data-nid="' + B.id + '">' +
          '<div class="bn-badge' + (UI.playerSide === 'DE' ? ' de' : '') + '">' + ord + '</div>' +
          '<div class="bn-title"><b>' + esc(friendlyUnitName(n)) + '</b><small>' + esc(CL.cname(cmdr)) + ' · ' + plainMood(cmdr) + '</small></div>' +
          '<span class="st-pill ' + st.cls + '">' + st.label + '</span>' +
          '<button class="info-btn" data-sact="info" data-nid="' + B.id + '" aria-label="Battalion info">ⓘ</button>' +
        '</div>' +
        '<div class="plan-sum" data-sact="select" data-nid="' + B.id + '" style="cursor:pointer">' +
          '<div class="obj-line">' + esc(plan.headline) + '</div><div>' + esc(plan.detail) + '</div>' +
        '</div>' +
        '<div class="stat-row">' +
          '<div class="stat-box" data-sact="statInfo" data-val="health"><div class="stat-top"><span>❤️ Health</span><span>' + hp + '%</span></div><div class="bar-track"><div class="bar-fill ' + barCls(hp) + '" style="width:' + hp + '%"></div></div></div>' +
          '<div class="stat-box" data-sact="statInfo" data-val="energy"><div class="stat-top"><span>⚡ Energy</span><span>' + coh + '%</span></div><div class="bar-track"><div class="bar-fill ' + barCls(coh) + '" style="width:' + coh + '%"></div></div></div>' +
        '</div>' +
        (adv ? '<div class="advice-box"><span class="adv-txt">⚠ ' + esc(adv.text) + '</span><button data-sact="quickFix" data-nid="' + B.id + '" data-val="' + adv.fixAction + '">' + adv.fixLabel + '</button></div>' : '') +
        (isSel ? renderSimpleEditor(n) : '<div style="margin-top:6px"><button class="ch" style="width:100%" data-sact="select" data-nid="' + B.id + '">✎ Edit ' + esc(friendlyUnitName(n)) + ' Objective</button></div>') +
      '</div>';
    }).join('');

    $('pOrders').innerHTML = modeBar + coyTopHtml + cardsHtml;
  }

  function drawPlanArrows(cx, w2s) {
    if (!UI.showArrows) return;
    const bns = getPlayerBns();
    cx.save();
    for (const B of bns) {
      const n = CL.S.nodes[B.id];
      if (!n || !n.target) continue;
      const pos = CL.nodePos(n);
      if (!pos || !pos.x) continue;
      const isSel = CL.S.sel === B.id || (CL.S.sel && n.kids && n.kids.includes(CL.S.sel));
      const [x0, y0] = w2s(pos.x, pos.y);
      const [x1, y1] = w2s(n.target.x, n.target.y);
      const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy);
      if (dist < 18) continue;
      const col = isSel ? '#fbbf24' : '#60a5fa';
      const ang = Math.atan2(dy, dx);
      const ex = x1 - Math.cos(ang) * 14, ey = y1 - Math.sin(ang) * 14;
      cx.strokeStyle = 'rgba(0,0,0,0.55)';
      cx.lineWidth = isSel ? 7 : 5;
      cx.setLineDash(isSel ? [] : [10, 6]);
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(ex, ey); cx.stroke();
      cx.strokeStyle = col;
      cx.lineWidth = isSel ? 4 : 2.6;
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(ex, ey); cx.stroke();
      cx.setLineDash([]);
      const hl = isSel ? 13 : 10;
      cx.fillStyle = col;
      cx.beginPath();
      cx.moveTo(x1, y1);
      cx.lineTo(x1 - hl * Math.cos(ang - 0.45), y1 - hl * Math.sin(ang - 0.45));
      cx.lineTo(x1 - hl * Math.cos(ang + 0.45), y1 - hl * Math.sin(ang + 0.45));
      cx.closePath(); cx.fill();
      cx.strokeStyle = col; cx.lineWidth = isSel ? 2.5 : 1.6;
      cx.beginPath(); cx.arc(x1, y1, isSel ? 14 : 10, 0, Math.PI * 2); cx.stroke();
    }
    cx.restore();
  }

  function speakText(text, btnEl) {
    if (!('speechSynthesis' in window)) {
      if (btnEl) btnEl.textContent = '🔊 Read Aloud';
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.0;
      u.onend = () => { UI.speaking = false; if (btnEl) btnEl.textContent = '🔊 Read Aloud'; };
      u.onerror = () => { UI.speaking = false; if (btnEl) btnEl.textContent = '🔊 Read Aloud'; };
      UI.speaking = true;
      if (btnEl) btnEl.textContent = '⏹ Stop';
      window.speechSynthesis.speak(u);
    } catch (e) {
      if (btnEl) btnEl.textContent = '🔊 Read Aloud';
    }
  }

  function openInfoCard(key) {
    let data = STAT_INFO[key];
    if (!data && CL.S.nodes[key]) {
      const n = CL.S.nodes[key];
      const ds = CL.dispSpec(n);
      const act = actionInfo(ds.type);
      const plan = describeNodePlan(n);
      const hp = Math.round(CL.strength(CL.unitsUnder(n)) * 100);
      const coh = Math.round(CL.cohOf(n));
      data = {
        icon: act.icon,
        title: friendlyUnitName(n) + ' — ' + act.name,
        one: plan.headline + '. ' + act.one,
        good: act.good + ' (Health ' + hp + '%, Energy ' + coh + '%.)',
        warn: act.warn
      };
    }
    if (!data) data = STAT_INFO.overview;

    const spoken = data.title + '. ' + data.one + ' Helps you: ' + data.good + ' Watch out: ' + data.warn;
    CL.openOv(
      '<div class="ic-head"><div class="ic-icon">' + data.icon + '</div><div><h3>' + esc(data.title) + '</h3><small style="color:var(--dim)">Plain-English Info Card</small></div></div>' +
      '<p class="ic-one">' + esc(data.one) + '</p>' +
      '<div class="ic-box ic-good"><b>✅ Helps you:</b> ' + esc(data.good) + '</div>' +
      '<div class="ic-box ic-warn"><b>⚠ Watch out:</b> ' + esc(data.warn) + '</div>' +
      '<div class="ic-acts"><button id="icSpeak" class="blue">🔊 Read Aloud</button><button id="icClose">✕ Close</button></div>',
      'info-card'
    );
    const spBtn = $('icSpeak');
    if (spBtn) {
      spBtn.onclick = () => {
        if (UI.speaking && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel(); UI.speaking = false; spBtn.textContent = '🔊 Read Aloud';
        } else {
          speakText(spoken, spBtn);
        }
      };
    }
    const clBtn = $('icClose');
    if (clBtn) clBtn.onclick = () => {
      if ('speechSynthesis' in window) try { window.speechSynthesis.cancel(); } catch (e) {}
      UI.speaking = false;
      CL.closeOv();
    };
  }

  const GUIDE_STEPS = [
    { icon: '👆', title: 'Step 1 of 3 · Tap a Battalion', body: 'Tap 1st, 2nd, or 3rd Battalion in the panel (or on the map). Blue = Your units, Gold = Target, Green = Healthy, Red = Enemy or Danger.' },
    { icon: '🎯', title: 'Step 2 of 3 · Pick an Action & Target', body: 'Choose what they should do (Attack, Defend, Scout, Regroup) and tap a Place chip—or tap 📍 Tap Map and touch anywhere on the map. Tap 🛠 Edit Objectives anytime to customize how plans work!' },
    { icon: '▶', title: 'Step 3 of 3 · Press Play (or Ready Online)', body: 'Press ▶ Play to watch your troops carry out your plan. In Online Games, tap ✅ Ready to lock your turn simultaneously with the other player!' }
  ];

  function openQuickGuide(step) {
    const idx = step || 0;
    const s = GUIDE_STEPS[idx] || GUIDE_STEPS[0];
    CL.openOv(
      '<div class="ic-head"><div class="ic-icon">' + s.icon + '</div><div><h3>' + esc(s.title) + '</h3><small style="color:var(--dim)">Quick 3-Step Guide</small></div></div>' +
      '<p class="ic-one">' + esc(s.body) + '</p>' +
      '<div class="ic-acts">' +
        (idx > 0 ? '<button id="qgPrev">← Back</button>' : '<button id="qgSkip">Skip</button>') +
        (idx < GUIDE_STEPS.length - 1 ? '<button id="qgNext" class="green">Next →</button>' : '<button id="qgDone" class="green">✓ Got It!</button>') +
      '</div>',
      'guide'
    );
    if ($('qgSkip')) $('qgSkip').onclick = () => { CL.store.set('cl2-guide', '1'); CL.closeOv(); };
    if ($('qgPrev')) $('qgPrev').onclick = () => openQuickGuide(idx - 1);
    if ($('qgNext')) $('qgNext').onclick = () => openQuickGuide(idx + 1);
    if ($('qgDone')) $('qgDone').onclick = () => { CL.store.set('cl2-guide', '1'); CL.closeOv(); };
  }

  function applySimpleEdit(nid, patch) {
    const n = CL.S.nodes[nid];
    if (!n) return;
    const prevPov = CL.S.pov;
    CL.S.pov = n.side || 'GB';
    if (CL.S.phase === 'plan' || (window.CLOnline && window.CLOnline.isPlanning())) {
      const next = Object.assign({}, CL.dispSpec(n), patch);
      CL.applyProp(n, next, 'you');
    } else {
      CL.proposeEdit(n, patch, { lock: true });
    }
    CL.S.pov = prevPov;
    CL.renderAll();
  }

  function syncPickBanner() {
    const b = $('pickBanner');
    if (!b) return;
    if (CL.S.pickMode && CL.S.sel && CL.S.nodes[CL.S.sel]) {
      $('pickText').textContent = '📍 Tap the map to set target for ' + friendlyUnitName(CL.S.nodes[CL.S.sel]);
      b.hidden = false;
    } else {
      b.hidden = true;
    }
  }

  $('pOrders').addEventListener('click', (e) => {
    const el = e.target.closest('[data-sact]');
    if (!el) return;
    e.stopPropagation();
    const act = el.dataset.sact;
    const nid = el.dataset.nid;
    const val = el.dataset.val;
    if (act === 'mode') { UI.simpleMode = val === 'simple'; CL.renderAll(); return; }
    if (act === 'select') { CL.select(nid, true); return; }
    if (act === 'info') { openInfoCard(nid); return; }
    if (act === 'statInfo') { openInfoCard(val); return; }
    if (act === 'type') { applySimpleEdit(nid, { type: val }); return; }
    if (act === 'feat') { const f = CL.FEAT[val]; if (f) applySimpleEdit(nid, { target: { x: f.x, y: f.y } }); return; }
    if (act === 'moreFeats') { CL.S.moreFeats = !CL.S.moreFeats; CL.renderAll(); return; }
    if (act === 'pickMap') { CL.S.sel = nid; CL.S.pickMode = !CL.S.pickMode; if (CL.S.pickMode && CL.S.sheet === 'full') CL.S.sheet = 'half'; CL.renderAll(); return; }
    if (act === 'aggr') { const n = CL.S.nodes[nid]; if (n) { n.aggr = +val; CL.renderAll(); } return; }
    if (act === 'toggleCoys') { if (UI.expandedCoys.has(nid)) UI.expandedCoys.delete(nid); else UI.expandedCoys.add(nid); CL.renderAll(); return; }
    if (act === 'quickFix') {
      if (val === 'regroup') applySimpleEdit(nid, { type: 'regroup' });
      else if (val === 'careful') { const n = CL.S.nodes[nid]; if (n) { n.aggr = 0; CL.renderAll(); } }
      return;
    }
  }, true);

  $('bArrows').onclick = () => {
    UI.showArrows = !UI.showArrows;
    $('bArrows').classList.toggle('on', UI.showArrows);
    $('bArrows').setAttribute('aria-pressed', String(UI.showArrows));
  };
  $('bMapInfo').onclick = () => openInfoCard(CL.S.sel || 'overview');
  $('bHelpTop').onclick = () => openQuickGuide(0);
  $('pickCancel').onclick = () => { CL.S.pickMode = false; CL.renderAll(); };

  CL.renderOrdersCustom = renderSimpleOrders;
  CL.onDrawOverlay = drawPlanArrows;
  CL.onRender = () => {
    syncPickBanner();
    if (window.CLOnline && window.CLOnline.syncBar) window.CLOnline.syncBar();
  };

  window.CLUI = {
    UI,
    openInfoCard,
    openQuickGuide,
    friendlyUnitName,
    describeNodePlan,
    setPlayerSide(side) {
      UI.playerSide = side === 'DE' ? 'DE' : 'GB';
      CL.S.reveal = false;
      CL.renderAll();
    }
  };

  CL.renderAll();
})();