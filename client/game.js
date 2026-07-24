'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const menu = document.getElementById('menu');
  const lobby = document.getElementById('lobby');
  const arsenal = document.getElementById('arsenal');
  const statusEl = document.getElementById('status');
  const toastEl = document.getElementById('toast');
  const roomTitle = document.getElementById('roomTitle');
  const lobbyPlayers = document.getElementById('lobbyPlayers');
  const nameInput = document.getElementById('nameInput');
  const codeInput = document.getElementById('codeInput');
  const tacticalList = document.getElementById('tacticalList');
  const lethalList = document.getElementById('lethalList');
  const rarityInfo = document.getElementById('rarityInfo');
  const rarityBtn = document.getElementById('rarityBtn');

  const state = {
    socket: null,
    connected: false,
    joined: false,
    deployed: false,
    id: null,
    room: null,
    map: null,
    weapons: {},
    rarities: [],
    equipment: null,
    snapshot: null,
    previous: null,
    receivedAt: performance.now(),
    inputSeq: 0,
    keys: new Set(),
    mouse: { x: innerWidth / 2, y: innerHeight / 2, down: false },
    camera: { x: 0, y: 0 },
    scale: 1,
    toastTimer: 0,
    lastMessageKey: '',
    recoil: 0,
    shake: 0,
    effectSeen: new Map(),
    localEffects: [],
    nearest: null,
    reconnectTimer: 0,
    serverUrl: window.CLEARLINE_SERVER_URL || 'ws://localhost:10000/ws',
  };

  const rarityColors = {
    common: '#d6ddd7', uncommon: '#66c783', rare: '#5b9be8', epic: '#b06be5', legendary: '#e0a63d', mythic: '#e75f55',
  };
  const perkColors = { jug: '#d34d45', speed: '#59c68b', double: '#d3a64f', stamin: '#e0c24f', phd: '#8c6ed8' };

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();

  function showScreen(which) {
    menu.classList.toggle('active', which === 'menu');
    lobby.classList.toggle('active', which === 'lobby');
  }
  function toast(text, seconds = 1.6) {
    if (!text) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    state.toastTimer = seconds;
  }
  function setStatus(text) { statusEl.textContent = text; }
  function send(payload) {
    if (state.socket?.readyState === WebSocket.OPEN) state.socket.send(JSON.stringify(payload));
  }

  function connect() {
    clearTimeout(state.reconnectTimer);
    setStatus('Connecting to server…');
    let socket;
    try { socket = new WebSocket(state.serverUrl); }
    catch { setStatus('Invalid server URL. Update client/config.js.'); return; }
    state.socket = socket;
    socket.addEventListener('open', () => { state.connected = true; setStatus('Server online.'); });
    socket.addEventListener('message', (event) => {
      let message; try { message = JSON.parse(event.data); } catch { return; }
      handleMessage(message);
    });
    socket.addEventListener('close', () => {
      state.connected = false;
      setStatus('Connection lost. Reconnecting…');
      if (state.joined) toast('SERVER CONNECTION LOST', 3);
      state.reconnectTimer = setTimeout(connect, 1800);
    });
    socket.addEventListener('error', () => setStatus('Server unavailable. Check the Render service URL.'));
  }

  function handleMessage(message) {
    if (message.type === 'hello') { state.id = message.id; return; }
    if (message.type === 'error') { toast(message.message || 'SERVER ERROR'); return; }
    if (message.type === 'serverRestart') { toast('SERVER RESTARTING', 3); return; }
    if (message.type === 'joined') {
      state.id = message.id; state.room = message.room; state.map = message.map; state.weapons = message.weapons;
      state.rarities = message.rarities; state.equipment = message.equipment; state.joined = true; state.deployed = false;
      roomTitle.textContent = `ROOM ${state.room}`;
      showScreen('lobby');
      return;
    }
    if (message.type === 'snapshot') {
      state.previous = state.snapshot;
      state.snapshot = message;
      state.receivedAt = performance.now();
      updateLobby();
      consumeEffects(message.effects || []);
    }
  }

  function updateLobby() {
    if (!state.snapshot || state.deployed) return;
    lobbyPlayers.innerHTML = '';
    for (const player of state.snapshot.players || []) {
      const row = document.createElement('div'); row.className = 'lobby-player';
      row.innerHTML = `<strong>${escapeHtml(player.name)}</strong><span>${player.id === state.id ? 'YOU' : 'CONNECTED'}</span>`;
      lobbyPlayers.appendChild(row);
    }
  }
  function escapeHtml(text) { return String(text).replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c])); }

  function consumeEffects(effects) {
    const now = performance.now();
    for (const effect of effects) {
      const key = effect.id || `${effect.type}:${effect.x || 0}:${effect.y || 0}:${effect.text || ''}`;
      if (state.effectSeen.has(key)) continue;
      state.effectSeen.set(key, now);
      if (effect.type === 'message') toast(effect.text, Math.min(2.5, effect.ttl || 1.6));
      if (effect.type === 'shot') {
        state.localEffects.push({ type: 'tracer', x: effect.x, y: effect.y, angle: effect.angle, ttl: 0.1, pap: effect.pap });
        if (effect.x && localPlayer() && Math.hypot(effect.x - localPlayer().x, effect.y - localPlayer().y) < 80) state.recoil = Math.min(1, state.recoil + 0.2);
      }
      if (effect.type === 'kill') state.localEffects.push({ type: 'burst', x: effect.x, y: effect.y, ttl: 0.3, special: effect.special });
      if (effect.type === 'explosion') { state.localEffects.push({ type: 'explosion', x: effect.x, y: effect.y, radius: effect.radius, ttl: 0.4 }); state.shake = Math.max(state.shake, 7); }
      if (effect.type === 'fireZone' || effect.type === 'mine' || effect.type === 'delayedExplosion') state.localEffects.push({ ...effect, ttl: effect.ttl || 1 });
    }
    for (const [key, timestamp] of state.effectSeen) if (now - timestamp > 35000) state.effectSeen.delete(key);
  }

  document.getElementById('publicBtn').addEventListener('click', () => send({ type: 'matchmake', name: nameInput.value }));
  document.getElementById('privateBtn').addEventListener('click', () => send({ type: 'createPrivate', name: nameInput.value }));
  document.getElementById('joinBtn').addEventListener('click', () => send({ type: 'joinCode', name: nameInput.value, code: codeInput.value.trim().toUpperCase() }));
  document.getElementById('deployBtn').addEventListener('click', () => { state.deployed = true; showScreen(null); canvas.focus(); toast(`ROOM ${state.room}`, 2); });
  document.getElementById('leaveBtn').addEventListener('click', () => location.reload());
  document.getElementById('closeArsenal').addEventListener('click', () => arsenal.classList.remove('active'));
  rarityBtn.addEventListener('click', () => send({ type: 'command', command: 'rarityUpgrade' }));

  addEventListener('keydown', (event) => {
    if (!state.deployed) return;
    state.keys.add(event.code);
    if (event.code === 'KeyR') send({ type: 'command', command: 'reload' });
    if (event.code === 'KeyG') send({ type: 'command', command: 'tactical' });
    if (event.code === 'KeyV') send({ type: 'command', command: 'lethal' });
    if (event.code === 'Digit1' || event.code === 'Digit2') send({ type: 'command', command: 'switch', payload: { slot: Number(event.code.slice(-1)) - 1 } });
    if (event.code === 'Escape') arsenal.classList.remove('active');
  });
  addEventListener('keyup', (event) => state.keys.delete(event.code));
  canvas.addEventListener('pointermove', (event) => { state.mouse.x = event.clientX; state.mouse.y = event.clientY; });
  canvas.addEventListener('pointerdown', () => { state.mouse.down = true; });
  addEventListener('pointerup', () => { state.mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function inputLoop() {
    if (state.deployed && state.joined) {
      let x = 0; let y = 0;
      if (state.keys.has('KeyW')) y -= 1; if (state.keys.has('KeyS')) y += 1;
      if (state.keys.has('KeyA')) x -= 1; if (state.keys.has('KeyD')) x += 1;
      const player = localPlayer();
      let aim = player?.angle || 0;
      if (player) {
        const worldMouse = screenToWorld(state.mouse.x, state.mouse.y);
        aim = Math.atan2(worldMouse.y - player.y, worldMouse.x - player.x);
      }
      send({ type: 'input', seq: ++state.inputSeq, x, y, aim, fire: state.mouse.down && !arsenal.classList.contains('active'), sprint: state.keys.has('ShiftLeft') || state.keys.has('ShiftRight'), interact: state.keys.has('KeyE') });
      if (state.keys.has('KeyE') && nearestInteractable()?.type === 'arsenal') openArsenal();
    }
  }
  setInterval(inputLoop, 50);

  function localPlayer() { return state.snapshot?.players?.find((p) => p.id === state.id) || null; }
  function screenToWorld(x, y) { return { x: (x - innerWidth / 2) / state.scale + state.camera.x, y: (y - innerHeight / 2) / state.scale + state.camera.y }; }
  function worldToScreen(x, y) { return { x: (x - state.camera.x) * state.scale + innerWidth / 2, y: (y - state.camera.y) * state.scale + innerHeight / 2 }; }

  function nearestInteractable() {
    const player = localPlayer(); if (!player || !state.map) return null;
    if (state.snapshot?.boxResult) {
      const box = state.snapshot.boxResult; const d = Math.hypot(box.x - player.x, box.y - player.y);
      if (d < 115) return { type: 'boxResult', label: `TAKE ${box.name}`, x: box.x, y: box.y, detail: `${box.rarity.toUpperCase()} · ${box.remaining.toFixed(1)}s` };
    }
    let best = null; let distance = Infinity;
    for (const item of state.map.interactables) {
      const d = Math.hypot(item.x - player.x, item.y - player.y);
      if (d < (item.radius || 60) + 58 && d < distance) { best = item; distance = d; }
    }
    if (!best) {
      for (const teammate of state.snapshot?.players || []) if (teammate.id !== player.id && teammate.downed && Math.hypot(teammate.x - player.x, teammate.y - player.y) < 100) return { type: 'revive', label: `REVIVE ${teammate.name}`, x: teammate.x, y: teammate.y };
    }
    return best;
  }

  function openArsenal() {
    if (arsenal.classList.contains('active')) return;
    arsenal.classList.add('active');
    renderArsenal();
  }
  function renderArsenal() {
    const p = localPlayer(); if (!p || !state.equipment) return;
    tacticalList.innerHTML = ''; lethalList.innerHTML = '';
    for (const category of ['tactical', 'lethal']) {
      const host = category === 'tactical' ? tacticalList : lethalList;
      for (const [id, def] of Object.entries(state.equipment[category])) {
        const slot = p[category];
        const button = document.createElement('button'); button.type = 'button'; button.className = `shop-item${slot.type === id ? ' equipped' : ''}`;
        button.disabled = p.salvage < def.cost;
        button.innerHTML = `<strong>${escapeHtml(def.name)}</strong><small>${def.max} charge${def.max === 1 ? '' : 's'} · ${def.kills} kills recharge</small><span class="cost">${def.cost} SALVAGE</span>`;
        button.addEventListener('click', () => { send({ type: 'command', command: 'arsenalBuy', payload: { category, item: id } }); setTimeout(renderArsenal, 120); });
        host.appendChild(button);
      }
    }
    const weapon = p.weapon; const index = state.rarities.indexOf(weapon.rarity); const costs = [250, 500, 1000, 1500];
    rarityInfo.innerHTML = `<strong>${escapeHtml(weapon.name)}</strong><p>${weapon.rarity.toUpperCase()}${weapon.pap ? ` · PACK ${weapon.pap}` : ''}</p><div class="rarity-track">${state.rarities.map((_, i) => `<span class="${i <= index ? 'on' : ''}"></span>`).join('')}</div><small>${index >= state.rarities.length - 1 || weapon.rarity === 'mythic' ? 'MAXIMUM RARITY' : `${costs[index]} SALVAGE TO ${state.rarities[index + 1].toUpperCase()}`}</small>`;
    rarityBtn.disabled = weapon.rarity === 'mythic' || index >= state.rarities.length - 1 || p.salvage < costs[index];
  }

  function interpolateEntities(currentList, previousList) {
    const previousMap = new Map((previousList || []).map((x) => [x.id, x]));
    const alpha = Math.min(1, (performance.now() - state.receivedAt) / 70);
    return (currentList || []).map((current) => {
      const previous = previousMap.get(current.id); if (!previous) return current;
      return { ...current, x: previous.x + (current.x - previous.x) * alpha, y: previous.y + (current.y - previous.y) * alpha, angle: previous.angle == null ? current.angle : previous.angle + shortestAngle(current.angle - previous.angle) * alpha };
    });
  }
  function shortestAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  function draw() {
    requestAnimationFrame(draw);
    const dt = Math.min(0.05, (draw.last ? performance.now() - draw.last : 16) / 1000); draw.last = performance.now();
    if (state.toastTimer > 0) { state.toastTimer -= dt; if (state.toastTimer <= 0) toastEl.classList.remove('show'); }
    state.recoil = Math.max(0, state.recoil - dt * 4); state.shake = Math.max(0, state.shake - dt * 18);
    updateLocalEffects(dt);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!state.deployed || !state.snapshot || !state.map) { drawBackdrop(); return; }

    const player = localPlayer();
    if (player) {
      const smoothing = 1 - Math.pow(0.001, dt);
      state.camera.x += (player.x - state.camera.x) * smoothing;
      state.camera.y += (player.y - state.camera.y) * smoothing;
    }
    state.scale = clamp(Math.min(innerWidth / 1080, innerHeight / 700), 0.72, 1.12);
    const shakeX = (Math.random() - 0.5) * state.shake; const shakeY = (Math.random() - 0.5) * state.shake;
    ctx.save(); ctx.translate(shakeX, shakeY);
    drawWorld();
    const zombies = interpolateEntities(state.snapshot.zombies, state.previous?.zombies);
    const players = interpolateEntities(state.snapshot.players, state.previous?.players);
    drawBoxResult();
    drawEffectsUnder();
    drawZombies(zombies);
    drawPlayers(players);
    drawEffectsOver();
    drawInteractPrompt();
    ctx.restore();
    drawHUD(player);
    if (state.snapshot.gameOver) drawGameOver();
  }

  function drawBackdrop() {
    const g = ctx.createRadialGradient(innerWidth * .62, innerHeight * .34, 20, innerWidth * .62, innerHeight * .34, innerWidth * .65);
    g.addColorStop(0, '#18231d'); g.addColorStop(1, '#070a09'); ctx.fillStyle = g; ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.strokeStyle = 'rgba(255,255,255,.025)'; ctx.lineWidth = 1;
    for (let x = 0; x < innerWidth; x += 70) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, innerHeight); ctx.stroke(); }
    for (let y = 0; y < innerHeight; y += 70) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(innerWidth, y); ctx.stroke(); }
  }

  function drawWorld() {
    const m = state.map;
    const topLeft = worldToScreen(0, 0);
    ctx.fillStyle = '#111714'; ctx.fillRect(topLeft.x, topLeft.y, m.width * state.scale, m.height * state.scale);
    const zones = [
      { x: 40, y: 40, w: 1220, h: 850, fill: '#25302a', label: 'MEDICAL BLOCK' },
      { x: 1260, y: 40, w: 680, h: 850, fill: '#252c2b', label: 'RELAY COURT' },
      { x: 1940, y: 40, w: 1220, h: 850, fill: '#2c2e29', label: 'SPECIMEN BLOCK' },
      { x: 40, y: 890, w: 1220, h: 760, fill: '#202926', label: 'QUARANTINE YARD' },
      { x: 1260, y: 890, w: 680, h: 760, fill: '#2d352f', label: 'SIGNAL CORE' },
      { x: 1940, y: 890, w: 1220, h: 760, fill: '#252c28', label: 'SERVICE YARD' },
      { x: 40, y: 1650, w: 3120, h: 510, fill: '#202522', label: 'EVACUATION ROAD' },
    ];
    for (const z of zones) {
      const p = worldToScreen(z.x, z.y); ctx.fillStyle = z.fill; ctx.fillRect(p.x, p.y, z.w * state.scale, z.h * state.scale);
      ctx.fillStyle = 'rgba(225,235,228,.13)'; ctx.font = `${12 * state.scale}px ui-monospace,monospace`; ctx.textAlign = 'left'; ctx.fillText(z.label, p.x + 18 * state.scale, p.y + 28 * state.scale);
    }
    ctx.strokeStyle = 'rgba(214,228,218,.05)'; ctx.lineWidth = 1;
    for (let x = 80; x < m.width; x += 120) { const a = worldToScreen(x, 40); const b = worldToScreen(x, m.height - 40); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    for (let y = 80; y < m.height; y += 120) { const a = worldToScreen(40, y); const b = worldToScreen(m.width - 40, y); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    drawRoads();
    for (const wall of m.walls) drawRect(wall, '#5d6861', '#b7c2b9');
    for (const cover of m.cover) drawRect(cover, '#4a514c', '#888f89', 6);
    for (const item of m.interactables) drawMachine(item);
  }

  function drawRoads() {
    const roads = [{ x: 40, y: 860, w: 3120, h: 90 }, { x: 40, y: 1600, w: 3120, h: 90 }, { x: 1215, y: 40, w: 90, h: 2120 }, { x: 1895, y: 40, w: 90, h: 2120 }];
    for (const road of roads) { const p = worldToScreen(road.x, road.y); ctx.fillStyle = '#343a35'; ctx.fillRect(p.x, p.y, road.w * state.scale, road.h * state.scale); }
    ctx.strokeStyle = 'rgba(223,187,79,.28)'; ctx.lineWidth = 3 * state.scale; ctx.setLineDash([24 * state.scale, 20 * state.scale]);
    for (const y of [905, 1645]) { const a = worldToScreen(70, y); const b = worldToScreen(3130, y); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
  }

  function drawRect(rect, fill, edge, radius = 2) {
    const p = worldToScreen(rect.x, rect.y); const w = rect.w * state.scale; const h = rect.h * state.scale;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; roundRect(p.x + 5 * state.scale, p.y + 6 * state.scale, w, h, radius * state.scale, true);
    ctx.fillStyle = fill; roundRect(p.x, p.y, w, h, radius * state.scale, true);
    ctx.fillStyle = edge; if (w > h) ctx.fillRect(p.x, p.y, w, Math.min(4 * state.scale, h)); else ctx.fillRect(p.x, p.y, Math.min(4 * state.scale, w), h);
  }

  function drawMachine(item) {
    const p = worldToScreen(item.x, item.y); const s = state.scale;
    ctx.save(); ctx.translate(p.x, p.y);
    const color = item.type === 'perk' ? (perkColors[item.perk] || '#d5dcd6') : item.type === 'pap' ? '#68b9d6' : item.type === 'arsenal' ? '#dbb35c' : '#aeb9b0';
    ctx.fillStyle = 'rgba(0,0,0,.32)'; roundRect(-30 * s + 5, -36 * s + 7, 60 * s, 72 * s, 5 * s, true);
    ctx.fillStyle = '#303834'; roundRect(-30 * s, -36 * s, 60 * s, 72 * s, 5 * s, true);
    ctx.fillStyle = color; ctx.fillRect(-23 * s, -26 * s, 46 * s, 9 * s);
    ctx.strokeStyle = color; ctx.lineWidth = 2 * s; roundRect(-29 * s, -35 * s, 58 * s, 70 * s, 5 * s, false, true);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `800 ${8 * s}px ui-monospace,monospace`; ctx.textAlign = 'center'; ctx.fillText(item.label.split(' ')[0], 0, 12 * s);
    ctx.restore();
  }

  function drawPlayers(players) {
    for (const p of players) {
      const pos = worldToScreen(p.x, p.y); const s = state.scale; ctx.save(); ctx.translate(pos.x, pos.y); ctx.rotate(p.angle || 0);
      ctx.fillStyle = p.dead ? '#3d4540' : p.downed ? '#d29b45' : p.id === state.id ? '#dce7df' : '#72a8c8';
      ctx.beginPath(); ctx.arc(0, 0, 21 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#232825'; roundRect(-5 * s, -6 * s, 34 * s, 12 * s, 3 * s, true);
      ctx.fillStyle = p.weapon.pap ? '#70c7e7' : rarityColors[p.weapon.rarity] || '#fff'; ctx.fillRect(12 * s, -3 * s, 21 * s, 6 * s);
      ctx.restore();
      ctx.fillStyle = '#eef4ef'; ctx.font = `800 ${11 * s}px ui-monospace,monospace`; ctx.textAlign = 'center'; ctx.fillText(p.name, pos.x, pos.y - 31 * s);
      if (p.downed) {
        ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(pos.x - 28 * s, pos.y + 29 * s, 56 * s, 5 * s);
        ctx.fillStyle = '#d7ad52'; ctx.fillRect(pos.x - 28 * s, pos.y + 29 * s, 56 * s * p.revive, 5 * s);
      }
    }
  }

  function drawZombies(zombies) {
    for (const z of zombies) {
      const p = worldToScreen(z.x, z.y); const s = state.scale; const radius = z.type === 'brute' ? 34 : z.type === 'hound' ? 18 : 20;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x + 5 * s, p.y + 8 * s, radius * 1.05 * s, radius * .72 * s, 0, 0, Math.PI * 2); ctx.fill();
      if (z.type === 'hound') {
        ctx.fillStyle = z.hit ? '#d6a899' : '#6d342f'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 23 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#aa5948'; ctx.beginPath(); ctx.arc(p.x + 18 * s, p.y - 2 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
      } else if (z.type === 'brute') {
        ctx.fillStyle = z.hit ? '#dfbd9e' : '#52483e'; ctx.beginPath(); ctx.arc(p.x, p.y, 35 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8c5c45'; roundRect(p.x - 27 * s, p.y - 12 * s, 54 * s, 25 * s, 6 * s, true);
        drawEnemyHealth(p.x, p.y - 48 * s, 76 * s, z.hp / z.maxHp, '#c34e43');
      } else {
        ctx.fillStyle = z.type === 'armored' ? '#59605c' : '#536750'; ctx.beginPath(); ctx.arc(p.x, p.y, radius * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = z.hit ? '#e2c0a3' : '#879879'; ctx.beginPath(); ctx.arc(p.x + 5 * s, p.y - 10 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
        if (z.type === 'armored') { ctx.strokeStyle = '#aab3ad'; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.arc(p.x, p.y, 23 * s, -2.5, -.6); ctx.stroke(); }
      }
    }
  }

  function drawEnemyHealth(x, y, width, ratio, color) { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - width / 2, y, width, 5); ctx.fillStyle = color; ctx.fillRect(x - width / 2, y, width * Math.max(0, ratio), 5); }

  function drawBoxResult() {
    const result = state.snapshot?.boxResult; if (!result) return;
    const p = worldToScreen(result.x, result.y); const s = state.scale;
    const pulse = 1 + Math.sin(performance.now() / 130) * .08;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(pulse, pulse);
    ctx.fillStyle = rarityColors[result.rarity] || '#fff'; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(0, 0, 27 * s, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  function updateLocalEffects(dt) { for (const effect of state.localEffects) effect.ttl -= dt; state.localEffects = state.localEffects.filter((e) => e.ttl > 0); }
  function drawEffectsUnder() {
    for (const e of state.localEffects) {
      if (e.type === 'fireZone') { const p = worldToScreen(e.x, e.y); ctx.fillStyle = `rgba(217,103,47,${Math.min(.28, e.ttl * .28)})`; ctx.beginPath(); ctx.arc(p.x, p.y, (e.radius || 180) * state.scale, 0, Math.PI * 2); ctx.fill(); }
      if (e.type === 'mine') { const p = worldToScreen(e.x, e.y); ctx.strokeStyle = 'rgba(222,180,80,.5)'; ctx.beginPath(); ctx.arc(p.x, p.y, 16 * state.scale, 0, Math.PI * 2); ctx.stroke(); }
    }
  }
  function drawEffectsOver() {
    for (const e of state.localEffects) {
      const p = worldToScreen(e.x, e.y);
      if (e.type === 'tracer') { const end = worldToScreen(e.x + Math.cos(e.angle) * 360, e.y + Math.sin(e.angle) * 360); ctx.strokeStyle = e.pap ? 'rgba(103,210,242,.9)' : 'rgba(243,225,171,.75)'; ctx.lineWidth = e.pap ? 3 : 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(end.x, end.y); ctx.stroke(); }
      if (e.type === 'burst') { ctx.fillStyle = `rgba(173,210,168,${e.ttl * 2.5})`; ctx.beginPath(); ctx.arc(p.x, p.y, (1 - e.ttl) * 30 * state.scale, 0, Math.PI * 2); ctx.fill(); }
      if (e.type === 'explosion') { const progress = 1 - e.ttl / .4; ctx.strokeStyle = `rgba(239,167,80,${1 - progress})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, e.radius * state.scale * progress, 0, Math.PI * 2); ctx.stroke(); }
    }
  }

  function drawInteractPrompt() {
    const nearest = nearestInteractable(); state.nearest = nearest; if (!nearest) return;
    const player = localPlayer(); if (!player) return;
    let label = nearest.label || '';
    let detail = '';
    if (nearest.type === 'box') detail = '950 POINTS';
    if (nearest.type === 'pap') { const cost = [5000, 10000, 15000][player.weapon.pap] || 0; detail = player.weapon.pap >= 3 ? 'MAXIMUM TIER' : `${cost} POINTS`; }
    if (nearest.type === 'perk') detail = player.perks.includes(nearest.perk) ? 'OWNED' : `${nearest.cost} POINTS`;
    if (nearest.type === 'ammo') detail = `${nearest.cost} POINTS`;
    if (nearest.type === 'arsenal') detail = `${player.salvage} SALVAGE`;
    if (nearest.detail) detail = nearest.detail;
    const y = innerHeight * .72;
    ctx.textAlign = 'center'; ctx.font = '900 13px ui-monospace,monospace'; ctx.fillStyle = 'rgba(0,0,0,.72)'; roundRect(innerWidth / 2 - 150, y - 24, 300, 50, 3, true);
    ctx.fillStyle = '#fff'; ctx.fillText(`E  ${label}`, innerWidth / 2, y - 3);
    ctx.fillStyle = '#aeb9b1'; ctx.font = '800 10px ui-monospace,monospace'; ctx.fillText(detail, innerWidth / 2, y + 14);
  }

  function drawHUD(player) {
    if (!player) return;
    ctx.save(); ctx.textBaseline = 'alphabetic';
    // Wave.
    ctx.textAlign = 'right'; ctx.fillStyle = '#aeb9b1'; ctx.font = '900 11px ui-monospace,monospace'; ctx.fillText('WAVE', innerWidth - 30, 36);
    ctx.fillStyle = '#d84a43'; ctx.font = '1000 46px ui-monospace,monospace'; ctx.fillText(String(state.snapshot.wave || 0).padStart(2, '0'), innerWidth - 26, 78);
    const remaining = (state.snapshot.pending || 0) + (state.snapshot.zombies?.length || 0);
    if (remaining <= 3 && remaining > 0) { ctx.fillStyle = '#d8dfda'; ctx.font = '900 10px ui-monospace,monospace'; ctx.fillText(`${remaining} REMAINING`, innerWidth - 28, 96); }
    if (state.snapshot.betweenWaves > 0) { ctx.fillStyle = '#d8dfda'; ctx.font = '900 10px ui-monospace,monospace'; ctx.fillText(`NEXT ${state.snapshot.betweenWaves.toFixed(1)}`, innerWidth - 28, 96); }

    // Player resources.
    ctx.textAlign = 'left'; ctx.fillStyle = '#dfb34e'; ctx.font = '1000 27px ui-monospace,monospace'; ctx.fillText(player.points.toLocaleString(), 28, innerHeight - 76);
    ctx.fillStyle = '#9eaaa2'; ctx.font = '900 11px ui-monospace,monospace'; ctx.fillText(`${player.salvage} SALVAGE`, 30, innerHeight - 57);
    const healthRatio = Math.max(0, player.hp / player.maxHp); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(28, innerHeight - 42, 210, 11); ctx.fillStyle = player.downed ? '#d1a24b' : '#d5e1d8'; ctx.fillRect(28, innerHeight - 42, 210 * healthRatio, 11);
    ctx.fillStyle = '#cbd5ce'; ctx.font = '800 10px ui-monospace,monospace'; ctx.fillText(`${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`, 245, innerHeight - 33);

    // Teammates.
    let ty = innerHeight - 112;
    for (const mate of state.snapshot.players.filter((p) => p.id !== player.id)) {
      ctx.fillStyle = mate.dead ? '#5e6660' : mate.downed ? '#d1a24b' : '#77a9c7'; ctx.font = '900 10px ui-monospace,monospace'; ctx.fillText(mate.name, 28, ty);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(28, ty + 5, 110, 5); ctx.fillStyle = mate.downed ? '#d1a24b' : '#77a9c7'; ctx.fillRect(28, ty + 5, 110 * Math.max(0, mate.hp / mate.maxHp), 5); ty -= 25;
    }

    // Perks.
    const perks = player.perks || []; const perkWidth = 31; const startX = innerWidth / 2 - ((perks.length - 1) * perkWidth) / 2;
    perks.forEach((perk, index) => { const x = startX + index * perkWidth; ctx.fillStyle = perkColors[perk] || '#fff'; ctx.beginPath(); ctx.arc(x, innerHeight - 30, 11, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = '900 8px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText(perk.slice(0, 2).toUpperCase(), x, innerHeight - 27); });

    // Weapon and ammo.
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = '1000 31px ui-monospace,monospace'; ctx.fillText(`${player.weapon.ammo}`, innerWidth - 112, innerHeight - 62);
    ctx.fillStyle = '#99a69e'; ctx.font = '900 16px ui-monospace,monospace'; ctx.fillText(`| ${player.weapon.reserve}`, innerWidth - 28, innerHeight - 62);
    ctx.fillStyle = rarityColors[player.weapon.rarity] || '#fff'; ctx.font = '1000 13px ui-monospace,monospace'; ctx.fillText(player.weapon.name, innerWidth - 28, innerHeight - 40);
    ctx.fillStyle = '#a5b0a8'; ctx.font = '800 10px ui-monospace,monospace'; ctx.fillText(`${player.weapon.rarity.toUpperCase()}${player.weapon.pap ? ` · PACK ${player.weapon.pap}` : ''}`, innerWidth - 28, innerHeight - 24);

    drawEquipmentHUD(player);
    drawWeaponSlots(player);
    drawCrosshair();
    ctx.restore();
  }

  function drawEquipmentHUD(player) {
    const x = innerWidth - 315; const y = innerHeight - 58; ctx.textAlign = 'left';
    for (const [slot, key, offset] of [['tactical', 'G', 0], ['lethal', 'V', 78]]) {
      const equipment = player[slot];
      ctx.fillStyle = 'rgba(0,0,0,.45)'; roundRect(x + offset, y, 70, 35, 3, true);
      ctx.fillStyle = equipment.type ? '#d8dfda' : '#667068'; ctx.font = '900 9px ui-monospace,monospace'; ctx.fillText(`${key} ${equipment.type ? equipment.type.toUpperCase() : 'EMPTY'}`, x + offset + 6, y + 13);
      ctx.fillStyle = '#fff'; ctx.font = '1000 13px ui-monospace,monospace'; ctx.fillText(String(equipment.charges || 0), x + offset + 55, y + 27);
      if (equipment.type && equipment.charges <= 0) { const def = state.equipment?.[slot]?.[equipment.type]; ctx.fillStyle = '#9aa69e'; ctx.font = '800 8px ui-monospace,monospace'; ctx.fillText(`${equipment.progress}/${def?.kills || 0}`, x + offset + 6, y + 27); }
    }
  }

  function drawWeaponSlots(player) {
    const startX = innerWidth - 92; const y = innerHeight - 103;
    player.weapons.forEach((weapon, index) => { ctx.fillStyle = index === player.slot ? rarityColors[weapon.rarity] : 'rgba(255,255,255,.14)'; ctx.fillRect(startX + index * 30, y, 24, 5); });
  }
  function drawCrosshair() {
    const x = state.mouse.x; const y = state.mouse.y; const gap = 7 + state.recoil * 9;
    ctx.strokeStyle = 'rgba(241,246,242,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - gap - 6, y); ctx.lineTo(x - gap, y); ctx.moveTo(x + gap, y); ctx.lineTo(x + gap + 6, y); ctx.moveTo(x, y - gap - 6); ctx.lineTo(x, y - gap); ctx.moveTo(x, y + gap); ctx.lineTo(x, y + gap + 6); ctx.stroke();
  }
  function drawGameOver() {
    ctx.fillStyle = 'rgba(3,5,4,.74)'; ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.textAlign = 'center'; ctx.fillStyle = '#d84a43'; ctx.font = '1000 54px ui-monospace,monospace'; ctx.fillText('TEAM ELIMINATED', innerWidth / 2, innerHeight / 2 - 20);
    ctx.fillStyle = '#cbd5ce'; ctx.font = '900 13px ui-monospace,monospace'; ctx.fillText(`RESET IN ${Math.max(0, 10 - state.snapshot.gameOverTimer).toFixed(1)}`, innerWidth / 2, innerHeight / 2 + 16);
  }

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function roundRect(x, y, w, h, r, fill = false, stroke = false) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) ctx.fill(); if (stroke) ctx.stroke();
  }

  connect(); draw();
})();
