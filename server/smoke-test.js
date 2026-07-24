'use strict';
const assert = require('node:assert/strict');
const { GameRoom, zombieHealth, wavePopulation, MAP } = require('./game-core');

const room = new GameRoom('TEST');
const a = room.addPlayer('a', 'MACE', 's1');
const b = room.addPlayer('b', 'ROOKLESS', 's2');
assert.equal(room.players.size, 2);
assert.equal(a.weapons[0].id, 'pistol');
assert.ok(zombieHealth(20) > zombieHealth(10));
assert.ok(wavePopulation(20, 4) > wavePopulation(10, 1));

room.betweenWaves = 0;
for (let i = 0; i < 180; i += 1) room.tick(1 / 30);
assert.equal(room.wave, 1);
assert.ok(room.pending >= 0);
for (const gate of MAP.gates) {
  const blocked = MAP.walls.some((w) => gate.x >= w.x && gate.x <= w.x + w.w && gate.y >= w.y && gate.y <= w.y + w.h);
  assert.equal(blocked, false, `gate blocked at ${gate.x},${gate.y}`);
}

room.command('a', 'arsenalBuy', { category: 'tactical', item: 'stun' });
assert.equal(a.tactical.type, null, 'cannot craft without salvage');
a.salvage = 1000;
room.command('a', 'arsenalBuy', { category: 'tactical', item: 'stun' });
assert.equal(a.tactical.type, 'stun');
assert.equal(a.tactical.charges, 2);

room.zombies.clear(); room.pending = 0; room.betweenWaves = 999;
a.points = 40000;
room.packAPunch(a); room.packAPunch(a); room.packAPunch(a);
assert.equal(a.weapons[0].pap, 3);
assert.equal(a.weapons[0].rarity, 'common');

b.dead = true; b.downed = false; a.dead = true; a.downed = false;
for (let i = 0; i < 310; i += 1) room.tick(1 / 30);
assert.equal(a.dead, false, 'room resets after game over');
console.log(JSON.stringify({ ok: true, wave: room.wave, players: room.players.size, navCells: room.nav.cols * room.nav.rows }, null, 2));
