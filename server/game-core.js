'use strict';

const { randomUUID } = require('node:crypto');

const TICK_RATE = 30;
const SNAPSHOT_RATE = 15;
const DT = 1 / TICK_RATE;
const MAX_PLAYERS = 4;
const CELL = 80;
const PLAYER_RADIUS = 22;
const ZOMBIE_RADIUS = 20;
const OFFSCREEN_DISTANCE = 760;
const ROOM_RESET_SECONDS = 10;

const MAP = {
  name: 'SIGNAL YARD',
  width: 3200,
  height: 2200,
  spawn: { x: 600, y: 1640 },
  walls: [
    { x: 0, y: 0, w: 3200, h: 40 },
    { x: 0, y: 2160, w: 3200, h: 40 },
    { x: 0, y: 0, w: 40, h: 2200 },
    { x: 3160, y: 0, w: 40, h: 2200 },

    { x: 420, y: 300, w: 720, h: 36 },
    { x: 420, y: 300, w: 36, h: 480 },
    { x: 420, y: 744, w: 250, h: 36 },
    { x: 890, y: 744, w: 250, h: 36 },
    { x: 1104, y: 300, w: 36, h: 480 },

    { x: 1380, y: 240, w: 440, h: 36 },
    { x: 1380, y: 240, w: 36, h: 460 },
    { x: 1784, y: 240, w: 36, h: 460 },
    { x: 1380, y: 664, w: 150, h: 36 },
    { x: 1670, y: 664, w: 150, h: 36 },

    { x: 2100, y: 300, w: 680, h: 36 },
    { x: 2100, y: 300, w: 36, h: 480 },
    { x: 2100, y: 744, w: 250, h: 36 },
    { x: 2550, y: 744, w: 230, h: 36 },
    { x: 2744, y: 300, w: 36, h: 480 },

    { x: 700, y: 1040, w: 460, h: 36 },
    { x: 700, y: 1040, w: 36, h: 340 },
    { x: 1124, y: 1040, w: 36, h: 340 },
    { x: 700, y: 1344, w: 140, h: 36 },
    { x: 1020, y: 1344, w: 140, h: 36 },

    { x: 1340, y: 940, w: 520, h: 36 },
    { x: 1340, y: 940, w: 36, h: 520 },
    { x: 1824, y: 940, w: 36, h: 520 },
    { x: 1340, y: 1424, w: 170, h: 36 },
    { x: 1690, y: 1424, w: 170, h: 36 },

    { x: 2040, y: 1040, w: 460, h: 36 },
    { x: 2040, y: 1040, w: 36, h: 340 },
    { x: 2464, y: 1040, w: 36, h: 340 },
    { x: 2040, y: 1344, w: 140, h: 36 },
    { x: 2360, y: 1344, w: 140, h: 36 },

    { x: 420, y: 1680, w: 720, h: 36 },
    { x: 1380, y: 1640, w: 440, h: 36 },
    { x: 2100, y: 1680, w: 680, h: 36 },
  ],
  cover: [
    { x: 520, y: 900, w: 180, h: 42 },
    { x: 960, y: 900, w: 180, h: 42 },
    { x: 1440, y: 820, w: 160, h: 42 },
    { x: 1620, y: 820, w: 160, h: 42 },
    { x: 2200, y: 900, w: 180, h: 42 },
    { x: 2580, y: 900, w: 180, h: 42 },
    { x: 520, y: 1500, w: 180, h: 42 },
    { x: 960, y: 1500, w: 180, h: 42 },
    { x: 2200, y: 1500, w: 180, h: 42 },
    { x: 2580, y: 1500, w: 180, h: 42 },
  ],
  gates: [
    { x: 200, y: 200 }, { x: 1600, y: 170 }, { x: 3000, y: 200 },
    { x: 180, y: 1080 }, { x: 3020, y: 1080 },
    { x: 200, y: 2020 }, { x: 1600, y: 2020 }, { x: 3000, y: 2020 },
  ],
  interactables: [
    { id: 'box', type: 'box', label: 'MYSTERY BOX', x: 1530, y: 1160, radius: 64, cost: 950 },
    { id: 'pap', type: 'pap', label: 'PACK-A-PUNCH', x: 1600, y: 520, radius: 72 },
    { id: 'arsenal', type: 'arsenal', label: 'ARSENAL', x: 1600, y: 1840, radius: 72 },
    { id: 'jug', type: 'perk', perk: 'jug', label: 'JUGGERNOG', x: 580, y: 540, radius: 58, cost: 2500 },
    { id: 'speed', type: 'perk', perk: 'speed', label: 'SPEED COLA', x: 2600, y: 540, radius: 58, cost: 3000 },
    { id: 'double', type: 'perk', perk: 'double', label: 'DOUBLE TAP', x: 560, y: 1220, radius: 58, cost: 3000 },
    { id: 'stamin', type: 'perk', perk: 'stamin', label: 'STAMIN-UP', x: 2640, y: 1220, radius: 58, cost: 2500 },
    { id: 'phd', type: 'perk', perk: 'phd', label: 'PHD', x: 2640, y: 1840, radius: 58, cost: 2500 },
    { id: 'ammo', type: 'ammo', label: 'AMMO CRATE', x: 560, y: 1840, radius: 58, cost: 1000 },
  ],
};

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const RARITY_MULT = { common: 1, uncommon: 1.16, rare: 1.34, epic: 1.55, legendary: 1.8, mythic: 1 };
const PAP_MULT = [1, 2.45, 4.15, 6.25];

const WEAPONS = {
  pistol: { name: 'SERVICE PISTOL', damage: 34, rpm: 320, mag: 8, reserve: 80, reload: 1.45, spread: 0.025, range: 720, semi: true },
  rifle: { name: 'MARAUDER', damage: 27, rpm: 640, mag: 30, reserve: 240, reload: 1.8, spread: 0.045, range: 850 },
  smg: { name: 'VOLT-9', damage: 22, rpm: 820, mag: 36, reserve: 270, reload: 1.55, spread: 0.065, range: 620 },
  shotgun: { name: 'TRENCHER', damage: 16, pellets: 8, rpm: 90, mag: 8, reserve: 64, reload: 2.1, spread: 0.19, range: 430, semi: true },
  dmr: { name: 'LANCER', damage: 68, rpm: 330, mag: 14, reserve: 112, reload: 1.7, spread: 0.018, range: 1050, semi: true, pierce: 2 },
  lmg: { name: 'ANCHOR', damage: 31, rpm: 560, mag: 72, reserve: 360, reload: 3.15, spread: 0.055, range: 870 },
  seeker: { name: 'SEEKER LASER', damage: 215, rpm: 160, mag: 12, reserve: 96, reload: 2.0, spread: 0.006, range: 1150, wonder: true, homing: true },
  arc: { name: 'ARC CHOIR', damage: 150, rpm: 110, mag: 9, reserve: 72, reload: 2.15, spread: 0.008, range: 920, wonder: true, chain: 5 },
  cryo: { name: 'CRYO BLOOM', damage: 245, rpm: 72, mag: 6, reserve: 42, reload: 2.4, spread: 0.012, range: 850, wonder: true, splash: 150 },
};

const BOX_POOL = ['rifle', 'smg', 'shotgun', 'dmr', 'lmg', 'rifle', 'smg', 'shotgun', 'dmr', 'lmg', 'seeker', 'arc', 'cryo'];
const PAP_NAMES = {
  pistol: 'MUSTANG & SALLY', rifle: 'SUNBREAK', smg: 'VOLT CASCADE', shotgun: 'GRAVE MAKER',
  dmr: 'DEAD CHANNEL', lmg: 'ENDLESS SIGNAL', seeker: 'SEEKER PRIME', arc: 'ARC CATHEDRAL', cryo: 'ABSOLUTE BLOOM',
};

const PERKS = {
  jug: { name: 'JUGGERNOG' }, speed: { name: 'SPEED COLA' }, double: { name: 'DOUBLE TAP' },
  stamin: { name: 'STAMIN-UP' }, phd: { name: 'PHD' },
};

const EQUIPMENT = {
  tactical: {
    stun: { name: 'STUN', cost: 250, kills: 18, max: 2 },
    decoy: { name: 'DECOY', cost: 400, kills: 28, max: 1 },
    monkey: { name: 'MONKEY BOMB', cost: 1000, kills: 50, max: 1 },
  },
  lethal: {
    frag: { name: 'FRAG', cost: 250, kills: 20, max: 2 },
    molotov: { name: 'MOLOTOV', cost: 400, kills: 26, max: 1 },
    mine: { name: 'PROXIMITY MINE', cost: 500, kills: 30, max: 1 },
  },
};

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function distSq(a, b) { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; }
function len(x, y) { return Math.hypot(x, y) || 1; }
function rand(min, max) { return min + Math.random() * (max - min); }
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
function safeName(value) { return String(value || 'OPERATOR').replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16) || 'OPERATOR'; }
function circleRectCollision(x, y, r, rect) {
  const cx = clamp(x, rect.x, rect.x + rect.w);
  const cy = clamp(y, rect.y, rect.y + rect.h);
  const dx = x - cx; const dy = y - cy;
  return dx * dx + dy * dy < r * r;
}
function isBlocked(x, y, radius = 20) {
  if (x - radius < 40 || y - radius < 40 || x + radius > MAP.width - 40 || y + radius > MAP.height - 40) return true;
  return MAP.walls.some((w) => circleRectCollision(x, y, radius, w)) || MAP.cover.some((w) => circleRectCollision(x, y, radius, w));
}
function moveWithCollision(entity, dx, dy, radius) {
  let nx = entity.x + dx;
  if (!isBlocked(nx, entity.y, radius)) entity.x = nx;
  let ny = entity.y + dy;
  if (!isBlocked(entity.x, ny, radius)) entity.y = ny;
}
function rayRectDistance(ox, oy, dx, dy, rect, maxRange) {
  let tmin = 0; let tmax = maxRange;
  const axes = [[ox, dx, rect.x, rect.x + rect.w], [oy, dy, rect.y, rect.y + rect.h]];
  for (const [o, d, min, max] of axes) {
    if (Math.abs(d) < 1e-8) { if (o < min || o > max) return Infinity; continue; }
    const t1 = (min - o) / d; const t2 = (max - o) / d;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax < tmin) return Infinity;
  }
  return tmin >= 0 ? tmin : Infinity;
}
function rayCircleDistance(ox, oy, dx, dy, cx, cy, radius) {
  const lx = cx - ox; const ly = cy - oy;
  const projection = lx * dx + ly * dy;
  if (projection < 0) return Infinity;
  const perpendicularSq = lx * lx + ly * ly - projection * projection;
  const radiusSq = radius * radius;
  if (perpendicularSq > radiusSq) return Infinity;
  return projection - Math.sqrt(Math.max(0, radiusSq - perpendicularSq));
}
function zombieHealth(wave, type = 'normal') {
  const early = 105 * Math.pow(1.18, Math.min(9, wave - 1));
  const late = wave <= 10 ? early : early * Math.pow(1.105, wave - 10);
  const typeMult = type === 'hound' ? 0.7 : type === 'brute' ? 8.5 : type === 'armored' ? 2.0 : 1;
  return Math.round(Math.min(late, 50000) * typeMult);
}
function wavePopulation(wave, players) {
  return Math.round((8 + wave * 4.1 + Math.pow(wave, 1.16) * 1.25) * (0.72 + players * 0.28));
}
function activeZombieCap(players, wave) { return Math.min(42, 18 + players * 6 + Math.floor(wave / 5) * 2); }
function weaponState(id, rarity = 'common') {
  const def = WEAPONS[id];
  return { id, ammo: def.mag, reserve: def.reserve, rarity: def.wonder ? 'mythic' : rarity, pap: 0 };
}
function publicPlayer(player) {
  const weapon = player.weapons[player.slot] || weaponState('pistol');
  return {
    id: player.id, name: player.name, x: Math.round(player.x * 10) / 10, y: Math.round(player.y * 10) / 10,
    angle: player.angle, hp: Math.ceil(player.hp), maxHp: player.maxHp, downed: player.downed,
    dead: player.dead, points: player.points, salvage: player.salvage, slot: player.slot,
    weapon: { ...weapon, name: weapon.pap ? PAP_NAMES[weapon.id] : WEAPONS[weapon.id].name },
    weapons: player.weapons.map((w) => ({ id: w.id, ammo: w.ammo, reserve: w.reserve, rarity: w.rarity, pap: w.pap, name: w.pap ? PAP_NAMES[w.id] : WEAPONS[w.id].name })),
    perks: [...player.perks], tactical: { ...player.tactical }, lethal: { ...player.lethal },
    reload: player.reloadTimer > 0, revive: player.reviveProgress,
  };
}

class NavigationGrid {
  constructor() {
    this.cols = Math.ceil(MAP.width / CELL);
    this.rows = Math.ceil(MAP.height / CELL);
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.distance = new Int32Array(this.cols * this.rows);
    this.buildBlocked();
  }
  index(cx, cy) { return cy * this.cols + cx; }
  valid(cx, cy) { return cx >= 0 && cy >= 0 && cx < this.cols && cy < this.rows; }
  buildBlocked() {
    for (let cy = 0; cy < this.rows; cy += 1) {
      for (let cx = 0; cx < this.cols; cx += 1) {
        const x = cx * CELL + CELL / 2; const y = cy * CELL + CELL / 2;
        this.blocked[this.index(cx, cy)] = isBlocked(x, y, 28) ? 1 : 0;
      }
    }
  }
  nearestOpen(cx, cy) {
    if (this.valid(cx, cy) && !this.blocked[this.index(cx, cy)]) return [cx, cy];
    for (let r = 1; r <= 5; r += 1) {
      for (let y = cy - r; y <= cy + r; y += 1) for (let x = cx - r; x <= cx + r; x += 1) {
        if (this.valid(x, y) && !this.blocked[this.index(x, y)]) return [x, y];
      }
    }
    return null;
  }
  rebuild(players) {
    this.distance.fill(0x3fffffff);
    const qx = new Int16Array(this.cols * this.rows);
    const qy = new Int16Array(this.cols * this.rows);
    let head = 0; let tail = 0;
    for (const p of players) {
      const cell = this.nearestOpen(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
      if (!cell) continue;
      const [cx, cy] = cell; const idx = this.index(cx, cy);
      if (this.distance[idx] === 0) continue;
      this.distance[idx] = 0; qx[tail] = cx; qy[tail] = cy; tail += 1;
    }
    const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    while (head < tail) {
      const cx = qx[head]; const cy = qy[head]; head += 1;
      const base = this.distance[this.index(cx, cy)];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx; const ny = cy + dy;
        if (!this.valid(nx, ny)) continue;
        const ni = this.index(nx, ny);
        if (this.blocked[ni]) continue;
        if (dx && dy) {
          if (this.blocked[this.index(cx + dx, cy)] || this.blocked[this.index(cx, cy + dy)]) continue;
        }
        const score = base + (dx && dy ? 14 : 10);
        if (score < this.distance[ni]) { this.distance[ni] = score; qx[tail] = nx; qy[tail] = ny; tail += 1; }
      }
    }
  }
  direction(x, y) {
    const cx = clamp(Math.floor(x / CELL), 0, this.cols - 1);
    const cy = clamp(Math.floor(y / CELL), 0, this.rows - 1);
    let best = this.distance[this.index(cx, cy)]; let bestCell = null;
    const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx; const ny = cy + dy;
      if (!this.valid(nx, ny)) continue;
      if (dx && dy && (this.blocked[this.index(cx + dx, cy)] || this.blocked[this.index(cx, cy + dy)])) continue;
      const ni = this.index(nx, ny);
      if (this.blocked[ni]) continue;
      const score = this.distance[ni];
      if (score < best) { best = score; bestCell = [nx, ny]; }
    }
    if (!bestCell) return null;
    const tx = bestCell[0] * CELL + CELL / 2; const ty = bestCell[1] * CELL + CELL / 2;
    const magnitude = len(tx - x, ty - y);
    return { x: (tx - x) / magnitude, y: (ty - y) / magnitude, score: best };
  }
}

class GameRoom {
  constructor(code, options = {}) {
    this.code = code;
    this.public = options.public !== false;
    this.players = new Map();
    this.zombies = new Map();
    this.effects = [];
    this.wave = 0;
    this.pending = 0;
    this.spawnTimer = 0;
    this.betweenWaves = 2.5;
    this.gameOverTimer = 0;
    this.time = 0;
    this.navTimer = 0;
    this.nav = new NavigationGrid();
    this.boxResult = null;
    this.nextEntityId = 1;
    this.nextEffectId = 1;
    this.lastActivity = Date.now();
  }
  addEffect(effect) { this.effects.push({ id: `e${this.nextEffectId++}`, ...effect }); }
  addPlayer(id, name, sessionId) {
    const offset = this.players.size * 58;
    const player = {
      id, sessionId, name: safeName(name), x: MAP.spawn.x + offset, y: MAP.spawn.y,
      angle: 0, hp: 100, maxHp: 100, downed: false, dead: false, bleedout: 0, reviveProgress: 0,
      points: 500, salvage: 0, weapons: [weaponState('pistol')], slot: 0,
      perks: new Set(), tactical: { type: null, charges: 0, progress: 0 }, lethal: { type: null, charges: 0, progress: 0 },
      input: { x: 0, y: 0, aim: 0, fire: false, sprint: false, interact: false },
      lastSeq: 0, fireCooldown: 0, reloadTimer: 0, interactCooldown: 0, equipmentCooldown: 0,
      damageFlash: 0, lastHit: 0, connected: true,
    };
    this.players.set(id, player);
    this.lastActivity = Date.now();
    return player;
  }
  removePlayer(id) {
    this.players.delete(id);
    this.lastActivity = Date.now();
  }
  alivePlayers() { return [...this.players.values()].filter((p) => !p.dead); }
  activePlayers() { return [...this.players.values()].filter((p) => !p.dead && !p.downed); }
  updateInput(id, input) {
    const p = this.players.get(id); if (!p || p.dead) return;
    const seq = Number(input.seq) || 0; if (seq < p.lastSeq) return; p.lastSeq = seq;
    p.input.x = clamp(Number(input.x) || 0, -1, 1);
    p.input.y = clamp(Number(input.y) || 0, -1, 1);
    p.input.aim = Number.isFinite(Number(input.aim)) ? Number(input.aim) : p.angle;
    p.input.fire = Boolean(input.fire); p.input.sprint = Boolean(input.sprint); p.input.interact = Boolean(input.interact);
  }
  command(id, type, payload = {}) {
    const p = this.players.get(id); if (!p || p.dead) return;
    if (type === 'switch') p.slot = clamp(Math.floor(Number(payload.slot) || 0), 0, p.weapons.length - 1);
    if (type === 'reload') this.startReload(p);
    if (type === 'tactical') this.useEquipment(p, 'tactical');
    if (type === 'lethal') this.useEquipment(p, 'lethal');
    if (type === 'arsenalBuy') this.arsenalBuy(p, payload.category, payload.item);
    if (type === 'rarityUpgrade') this.upgradeRarity(p);
  }
  startReload(p) {
    const w = p.weapons[p.slot]; if (!w || p.reloadTimer > 0 || w.ammo >= WEAPONS[w.id].mag * (w.pap ? 1.5 : 1) || w.reserve <= 0) return;
    const speed = p.perks.has('speed') ? 0.68 : 1;
    p.reloadTimer = WEAPONS[w.id].reload * speed;
  }
  finishReload(p) {
    const w = p.weapons[p.slot]; if (!w) return;
    const cap = Math.round(WEAPONS[w.id].mag * (w.pap ? 1.5 : 1));
    const need = Math.max(0, cap - w.ammo); const take = Math.min(need, w.reserve);
    w.ammo += take; w.reserve -= take;
  }
  tick(dt = DT) {
    this.time += dt;
    this.lastActivity = Date.now();
    const active = this.activePlayers();
    if (active.length) {
      this.navTimer -= dt;
      if (this.navTimer <= 0) { this.nav.rebuild(active); this.navTimer = 0.75; }
    }
    for (const p of this.players.values()) this.updatePlayer(p, dt);
    this.updateWave(dt);
    for (const z of this.zombies.values()) this.updateZombie(z, dt);
    this.updateEffects(dt);
    this.resolveRevives(dt);
    if (this.players.size && this.alivePlayers().every((p) => p.dead)) {
      this.gameOverTimer += dt;
      if (this.gameOverTimer >= ROOM_RESET_SECONDS) this.resetRun();
    } else this.gameOverTimer = 0;
  }
  updatePlayer(p, dt) {
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.interactCooldown = Math.max(0, p.interactCooldown - dt);
    p.equipmentCooldown = Math.max(0, p.equipmentCooldown - dt);
    p.damageFlash = Math.max(0, p.damageFlash - dt);
    if (p.dead) return;
    if (p.downed) {
      p.bleedout -= dt; p.input.fire = false;
      if (p.bleedout <= 0) { p.dead = true; p.downed = false; this.addEffect({ type: 'message', text: `${p.name} ELIMINATED`, ttl: 2 }); }
      return;
    }
    if (p.reloadTimer > 0) {
      p.reloadTimer -= dt; if (p.reloadTimer <= 0) this.finishReload(p);
    }
    p.angle = p.input.aim;
    const mx = p.input.x; const my = p.input.y; const magnitude = Math.min(1, Math.hypot(mx, my));
    if (magnitude > 0) {
      const sprint = p.input.sprint && p.perks.has('stamin');
      const speed = sprint ? 300 : 235;
      moveWithCollision(p, (mx / magnitude) * speed * dt, (my / magnitude) * speed * dt, PLAYER_RADIUS);
    }
    if (p.input.fire) this.fireWeapon(p);
    if (p.input.interact && p.interactCooldown <= 0) { this.interact(p); p.interactCooldown = 0.18; }
  }
  fireWeapon(p) {
    const state = p.weapons[p.slot]; if (!state || p.reloadTimer > 0 || p.fireCooldown > 0) return;
    const def = WEAPONS[state.id];
    if (state.ammo <= 0) { this.startReload(p); return; }
    state.ammo -= 1;
    const doubleTap = p.perks.has('double') ? 1.1 : 1;
    p.fireCooldown = 60 / (def.rpm * doubleTap);
    const pellets = def.pellets || 1;
    for (let i = 0; i < pellets; i += 1) {
      const angle = p.angle + rand(-def.spread, def.spread);
      this.resolveShot(p, state, angle, def);
    }
    this.addEffect({ type: 'shot', x: p.x, y: p.y, angle: p.angle, weapon: state.id, pap: state.pap, ttl: 0.18 });
  }
  resolveShot(p, state, angle, def) {
    const dx = Math.cos(angle); const dy = Math.sin(angle);
    let wallDistance = def.range;
    for (const wall of [...MAP.walls, ...MAP.cover]) wallDistance = Math.min(wallDistance, rayRectDistance(p.x, p.y, dx, dy, wall, def.range));
    const candidates = [];
    for (const z of this.zombies.values()) {
      const d = rayCircleDistance(p.x, p.y, dx, dy, z.x, z.y, z.radius);
      if (d >= 0 && d <= wallDistance) candidates.push({ z, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    const hits = candidates.slice(0, def.pierce || 1);
    if (def.homing && !hits.length) {
      let nearest = null; let nearestScore = Infinity;
      for (const z of this.zombies.values()) {
        const d = distSq(p, z); if (d < nearestScore && d < def.range * def.range) { nearest = z; nearestScore = d; }
      }
      if (nearest) hits.push({ z: nearest, d: Math.sqrt(nearestScore) });
    }
    for (const hit of hits) this.damageZombie(hit.z, this.weaponDamage(p, state, def), p, 'weapon');
    if (def.chain && hits.length) {
      let current = hits[0].z; const used = new Set([current.id]);
      for (let i = 1; i < def.chain; i += 1) {
        let next = null; let best = 190 * 190;
        for (const z of this.zombies.values()) {
          if (used.has(z.id)) continue; const d = distSq(current, z); if (d < best) { best = d; next = z; }
        }
        if (!next) break; used.add(next.id); this.damageZombie(next, this.weaponDamage(p, state, def) * 0.72, p, 'weapon'); current = next;
      }
    }
    if (def.splash && hits.length) this.explosion(hits[0].z.x, hits[0].z.y, def.splash, this.weaponDamage(p, state, def) * 0.55, p, 'weapon');
  }
  weaponDamage(p, state, def) {
    const rarity = def.wonder ? 1 : (RARITY_MULT[state.rarity] || 1);
    const pap = PAP_MULT[state.pap] || 1;
    const doubleTap = p.perks.has('double') ? 1.2 : 1;
    return def.damage * rarity * pap * doubleTap;
  }
  damageZombie(z, amount, owner, source) {
    if (!z || z.hp <= 0) return;
    z.hp -= amount; z.hit = 0.12;
    if (z.hp <= 0) this.killZombie(z, owner, source);
  }
  killZombie(z, owner, source) {
    this.zombies.delete(z.id);
    owner.points += z.type === 'brute' ? 600 : z.type === 'armored' ? 160 : 90;
    if (Math.random() < (z.type === 'brute' ? 1 : z.type === 'armored' ? 0.22 : 0.07)) owner.salvage += 50;
    if (source !== 'equipment') {
      this.progressEquipment(owner.tactical, EQUIPMENT.tactical);
      this.progressEquipment(owner.lethal, EQUIPMENT.lethal);
    }
    this.addEffect({ type: 'kill', x: z.x, y: z.y, special: z.type, ttl: 0.35 });
  }
  progressEquipment(slot, defs) {
    if (!slot.type || slot.charges >= defs[slot.type].max) return;
    slot.progress += 1;
    if (slot.progress >= defs[slot.type].kills) { slot.progress = 0; slot.charges += 1; }
  }
  updateZombie(z, dt) {
    z.hit = Math.max(0, z.hit - dt); z.attackCooldown = Math.max(0, z.attackCooldown - dt);
    const targets = this.activePlayers(); if (!targets.length) return;
    let target = targets[0]; let targetDistance = distSq(z, target);
    for (const p of targets.slice(1)) { const d = distSq(z, p); if (d < targetDistance) { target = p; targetDistance = d; } }
    if (z.decoyTimer > 0 && z.decoyTarget) { z.decoyTimer -= dt; target = z.decoyTarget; targetDistance = distSq(z, target); }
    const directDistance = Math.sqrt(targetDistance);
    if (directDistance < z.radius + PLAYER_RADIUS + 12 && target.id) {
      if (z.attackCooldown <= 0) {
        const damage = z.type === 'brute' ? 48 : z.type === 'hound' ? 24 : 30;
        this.damagePlayer(target, damage); z.attackCooldown = z.type === 'hound' ? 0.95 : 1.15;
      }
      return;
    }
    let direction = this.nav.direction(z.x, z.y);
    if (!direction) {
      const d = len(target.x - z.x, target.y - z.y); direction = { x: (target.x - z.x) / d, y: (target.y - z.y) / d };
    }
    const speed = z.type === 'hound' ? 178 : z.type === 'brute' ? 78 : z.type === 'armored' ? 92 : 108 + Math.min(42, this.wave * 1.5);
    const oldX = z.x; const oldY = z.y;
    moveWithCollision(z, direction.x * speed * dt, direction.y * speed * dt, z.radius);
    const moved = Math.hypot(z.x - oldX, z.y - oldY);
    z.stuck = moved < speed * dt * 0.12 ? z.stuck + dt : Math.max(0, z.stuck - dt * 2);
    if (z.stuck > 2.5) {
      const side = Math.random() < 0.5 ? -1 : 1;
      moveWithCollision(z, -direction.y * side * speed * dt * 2.8, direction.x * side * speed * dt * 2.8, z.radius);
    }
    if (z.stuck > 7 && this.isOffscreenFromAll(z)) this.recycleZombie(z);
  }
  damagePlayer(p, amount) {
    if (!p || p.dead || p.downed) return;
    p.hp -= amount; p.damageFlash = 0.25;
    if (p.hp <= 0) { p.hp = 0; p.downed = true; p.bleedout = 22; p.reviveProgress = 0; this.addEffect({ type: 'message', text: `${p.name} DOWN`, ttl: 2 }); }
  }
  resolveRevives(dt) {
    for (const downed of this.players.values()) {
      if (!downed.downed || downed.dead) continue;
      let helper = null;
      for (const p of this.activePlayers()) if (p.input.interact && distSq(p, downed) < 95 * 95) { helper = p; break; }
      if (helper) {
        downed.reviveProgress += dt / 3;
        if (downed.reviveProgress >= 1) { downed.downed = false; downed.hp = Math.round(downed.maxHp * 0.55); downed.reviveProgress = 0; helper.points += 250; }
      } else downed.reviveProgress = Math.max(0, downed.reviveProgress - dt * 0.4);
    }
  }
  updateWave(dt) {
    if (!this.players.size || !this.activePlayers().length) return;
    if (this.pending <= 0 && this.zombies.size === 0) {
      this.betweenWaves -= dt;
      if (this.betweenWaves <= 0) this.startWave();
      return;
    }
    this.spawnTimer -= dt;
    const cap = activeZombieCap(this.activePlayers().length, this.wave);
    if (this.pending > 0 && this.zombies.size < cap && this.spawnTimer <= 0) {
      const spawned = this.spawnZombie();
      this.spawnTimer = spawned ? Math.max(0.12, 0.55 - this.wave * 0.012) : 0.18;
    }
  }
  startWave() {
    this.wave += 1;
    this.pending = wavePopulation(this.wave, Math.max(1, this.activePlayers().length));
    this.betweenWaves = 4;
    this.addEffect({ type: 'message', text: `WAVE ${this.wave}`, ttl: 2.2 });
  }
  chooseGate() {
    const players = this.activePlayers();
    const candidates = MAP.gates.filter((g) => players.every((p) => distSq(g, p) > OFFSCREEN_DISTANCE * OFFSCREEN_DISTANCE));
    if (candidates.length) return pick(candidates);
    return MAP.gates.slice().sort((a, b) => {
      const da = Math.min(...players.map((p) => distSq(a, p)));
      const db = Math.min(...players.map((p) => distSq(b, p)));
      return db - da;
    })[0] || null;
  }
  spawnZombie() {
    const gate = this.chooseGate(); if (!gate) return false;
    if (!this.activePlayers().every((p) => distSq(gate, p) > OFFSCREEN_DISTANCE * OFFSCREEN_DISTANCE)) return false;
    let type = 'normal';
    if (this.wave % 6 === 0) type = 'hound';
    else if (this.wave % 10 === 0 && this.pending === wavePopulation(this.wave, Math.max(1, this.activePlayers().length))) type = 'brute';
    else if (this.wave >= 8 && Math.random() < 0.09) type = 'armored';
    const id = `z${this.nextEntityId++}`;
    const radius = type === 'brute' ? 34 : type === 'hound' ? 18 : ZOMBIE_RADIUS;
    const z = { id, type, x: gate.x + rand(-35, 35), y: gate.y + rand(-35, 35), radius, hp: zombieHealth(this.wave, type), maxHp: zombieHealth(this.wave, type), attackCooldown: 0, stuck: 0, hit: 0, decoyTimer: 0, decoyTarget: null };
    if (isBlocked(z.x, z.y, z.radius)) return false;
    this.zombies.set(id, z); this.pending -= 1; return true;
  }
  recycleZombie(z) {
    const gate = this.chooseGate(); if (!gate) return;
    z.x = gate.x; z.y = gate.y; z.stuck = 0;
  }
  isOffscreenFromAll(entity) { return this.activePlayers().every((p) => distSq(entity, p) > OFFSCREEN_DISTANCE * OFFSCREEN_DISTANCE); }
  interact(p) {
    for (const teammate of this.players.values()) if (teammate.downed && distSq(p, teammate) < 95 * 95) return;
    if (this.boxResult && this.boxResult.expires > this.time && distSq(p, this.boxResult) < 110 * 110) { this.takeBoxResult(p); return; }
    let nearest = null; let best = Infinity;
    for (const item of MAP.interactables) { const d = distSq(p, item); if (d < (item.radius + 55) ** 2 && d < best) { nearest = item; best = d; } }
    if (!nearest) return;
    if (nearest.type === 'box') this.rollBox(p, nearest);
    if (nearest.type === 'pap') this.packAPunch(p);
    if (nearest.type === 'perk') this.buyPerk(p, nearest);
    if (nearest.type === 'ammo') this.buyAmmo(p, nearest);
  }
  rollBox(p, item) {
    if (this.boxResult && this.boxResult.expires > this.time) return;
    if (p.points < item.cost) return; p.points -= item.cost;
    const id = pick(BOX_POOL); const rarity = WEAPONS[id].wonder ? 'mythic' : pick(['uncommon', 'uncommon', 'rare', 'rare', 'epic']);
    this.boxResult = { id, rarity, x: item.x, y: item.y - 68, expires: this.time + 10 };
  }
  takeBoxResult(p) {
    const result = this.boxResult; if (!result) return;
    const existing = p.weapons.findIndex((w) => w.id === result.id);
    if (existing >= 0) p.weapons[existing] = weaponState(result.id, result.rarity);
    else if (p.weapons.length < 2) p.weapons.push(weaponState(result.id, result.rarity));
    else p.weapons[p.slot] = weaponState(result.id, result.rarity);
    this.boxResult = null;
  }
  packAPunch(p) {
    const w = p.weapons[p.slot]; if (!w) return;
    const costs = [5000, 10000, 15000]; if (w.pap >= 3 || p.points < costs[w.pap]) return;
    p.points -= costs[w.pap]; w.pap += 1; const def = WEAPONS[w.id]; w.ammo = Math.round(def.mag * 1.5); w.reserve = Math.round(def.reserve * 1.35);
  }
  buyPerk(p, item) {
    if (p.perks.has(item.perk) || p.points < item.cost) return; p.points -= item.cost; p.perks.add(item.perk);
    if (item.perk === 'jug') { p.maxHp = 250; p.hp = 250; }
  }
  buyAmmo(p, item) {
    if (p.points < item.cost) return; p.points -= item.cost;
    for (const w of p.weapons) { const def = WEAPONS[w.id]; w.ammo = Math.round(def.mag * (w.pap ? 1.5 : 1)); w.reserve = Math.round(def.reserve * (w.pap ? 1.35 : 1)); }
  }
  arsenalBuy(p, category, item) {
    const defs = EQUIPMENT[category]; if (!defs || !defs[item]) return;
    const def = defs[item]; if (p.salvage < def.cost) return; p.salvage -= def.cost;
    p[category] = { type: item, charges: def.max, progress: 0 };
  }
  upgradeRarity(p) {
    const w = p.weapons[p.slot]; if (!w || WEAPONS[w.id].wonder) return;
    const current = RARITIES.indexOf(w.rarity); if (current < 0 || current >= RARITIES.length - 1) return;
    const costs = [250, 500, 1000, 1500]; if (p.salvage < costs[current]) return;
    p.salvage -= costs[current]; w.rarity = RARITIES[current + 1];
  }
  useEquipment(p, category) {
    const slot = p[category]; const defs = EQUIPMENT[category];
    if (!slot.type || slot.charges <= 0 || p.equipmentCooldown > 0) return;
    slot.charges -= 1; p.equipmentCooldown = 0.35;
    const tx = p.x + Math.cos(p.angle) * 180; const ty = p.y + Math.sin(p.angle) * 180;
    if (category === 'tactical') {
      if (slot.type === 'stun') for (const z of this.zombies.values()) if (distSq(z, { x: tx, y: ty }) < 230 * 230) z.attackCooldown = Math.max(z.attackCooldown, 1.2);
      if (slot.type === 'decoy' || slot.type === 'monkey') {
        const duration = slot.type === 'monkey' ? 6 : 4;
        for (const z of this.zombies.values()) if (z.type !== 'brute') { z.decoyTimer = duration; z.decoyTarget = { x: tx, y: ty }; }
        if (slot.type === 'monkey') this.addEffect({ type: 'delayedExplosion', x: tx, y: ty, timer: duration, radius: 260, damage: zombieHealth(this.wave) * 0.92, owner: p.id, ttl: duration + 0.2 });
      }
    } else {
      if (slot.type === 'frag') this.explosion(tx, ty, 230, zombieHealth(this.wave) * 0.78, p, 'equipment');
      if (slot.type === 'molotov') this.addEffect({ type: 'fireZone', x: tx, y: ty, radius: 180, timer: 5, owner: p.id, tick: 0, ttl: 5 });
      if (slot.type === 'mine') this.addEffect({ type: 'mine', x: tx, y: ty, radius: 210, owner: p.id, ttl: 30 });
    }
  }
  explosion(x, y, radius, damage, owner, source) {
    for (const z of [...this.zombies.values()]) {
      const d = Math.sqrt(distSq(z, { x, y })); if (d > radius) continue;
      this.damageZombie(z, damage * (1 - d / radius * 0.45), owner, source);
    }
    if (source === 'equipment' && !owner.perks.has('phd')) {
      const d = Math.sqrt(distSq(owner, { x, y })); if (d < radius) this.damagePlayer(owner, 45 * (1 - d / radius));
    }
    this.addEffect({ type: 'explosion', x, y, radius, ttl: 0.4 });
  }
  updateEffects(dt) {
    const keep = [];
    for (const effect of this.effects) {
      effect.ttl -= dt;
      if (effect.type === 'delayedExplosion') {
        effect.timer -= dt;
        if (effect.timer <= 0 && !effect.done) { const p = this.players.get(effect.owner); if (p) this.explosion(effect.x, effect.y, effect.radius, effect.damage, p, 'equipment'); effect.done = true; }
      }
      if (effect.type === 'fireZone') {
        effect.timer -= dt; effect.tick -= dt;
        if (effect.tick <= 0) { const p = this.players.get(effect.owner); if (p) for (const z of [...this.zombies.values()]) if (distSq(z, effect) < effect.radius ** 2) this.damageZombie(z, zombieHealth(this.wave) * 0.11, p, 'equipment'); effect.tick = 0.5; }
      }
      if (effect.type === 'mine') {
        const target = [...this.zombies.values()].find((z) => distSq(z, effect) < 95 ** 2);
        if (target) { const p = this.players.get(effect.owner); if (p) this.explosion(effect.x, effect.y, effect.radius, zombieHealth(this.wave) * 0.9, p, 'equipment'); effect.ttl = 0; }
      }
      if (effect.ttl > 0) keep.push(effect);
    }
    this.effects = keep.slice(-80);
    if (this.boxResult && this.boxResult.expires <= this.time) this.boxResult = null;
  }
  resetRun() {
    this.zombies.clear(); this.effects.length = 0; this.wave = 0; this.pending = 0; this.betweenWaves = 3; this.boxResult = null;
    let index = 0;
    for (const p of this.players.values()) {
      p.x = MAP.spawn.x + index * 58; p.y = MAP.spawn.y; index += 1;
      p.hp = 100; p.maxHp = 100; p.downed = false; p.dead = false; p.bleedout = 0; p.points = 500; p.salvage = 0;
      p.weapons = [weaponState('pistol')]; p.slot = 0; p.perks.clear(); p.tactical = { type: null, charges: 0, progress: 0 }; p.lethal = { type: null, charges: 0, progress: 0 };
    }
  }
  snapshot() {
    return {
      type: 'snapshot', room: this.code, map: MAP.name, time: this.time, wave: this.wave, pending: this.pending,
      betweenWaves: this.pending <= 0 && this.zombies.size === 0 ? Math.max(0, this.betweenWaves) : 0,
      players: [...this.players.values()].map(publicPlayer),
      zombies: [...this.zombies.values()].map((z) => ({ id: z.id, type: z.type, x: Math.round(z.x * 10) / 10, y: Math.round(z.y * 10) / 10, hp: Math.max(0, Math.ceil(z.hp)), maxHp: z.maxHp, hit: z.hit })),
      effects: this.effects.map((e) => ({ ...e, owner: undefined })), boxResult: this.boxResult ? { id: this.boxResult.id, name: WEAPONS[this.boxResult.id].name, rarity: this.boxResult.rarity, x: this.boxResult.x, y: this.boxResult.y, remaining: Math.max(0, this.boxResult.expires - this.time) } : null,
      gameOver: this.players.size > 0 && this.alivePlayers().every((p) => p.dead), gameOverTimer: this.gameOverTimer,
    };
  }
}

class RoomManager {
  constructor() { this.rooms = new Map(); }
  createRoom(options = {}) {
    let code; do code = Math.random().toString(36).slice(2, 7).toUpperCase(); while (this.rooms.has(code));
    const room = new GameRoom(code, options); this.rooms.set(code, room); return room;
  }
  findPublicRoom() {
    return [...this.rooms.values()].find((room) => room.public && room.players.size < MAX_PLAYERS) || this.createRoom({ public: true });
  }
  get(code) { return this.rooms.get(String(code || '').toUpperCase()); }
  cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms) if (!room.players.size && now - room.lastActivity > 60_000) this.rooms.delete(code);
  }
}

module.exports = {
  TICK_RATE, SNAPSHOT_RATE, DT, MAX_PLAYERS, MAP, WEAPONS, RARITIES, RARITY_MULT, PAP_MULT, PERKS, EQUIPMENT,
  GameRoom, RoomManager, zombieHealth, wavePopulation, activeZombieCap, safeName, randomUUID,
};
