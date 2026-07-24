'use strict';
const assert = require('node:assert/strict');
const { GameRoom, MAP, WEAPONS, RARITIES, EQUIPMENT } = require('./game-core');

function circleRectCollision(x, y, r, rect) {
  const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - cx; const dy = y - cy;
  return dx * dx + dy * dy < r * r;
}
function routeTest(room, start, target) {
  room.nav.rebuild([target]);
  const cx = Math.max(0, Math.min(room.nav.cols - 1, Math.floor(start.x / 80)));
  const cy = Math.max(0, Math.min(room.nav.rows - 1, Math.floor(start.y / 80)));
  return room.nav.distance[room.nav.index(cx, cy)] < 0x3fffffff;
}


const room = new GameRoom('VALID');
const targets = [
  { x: 600, y: 1640 }, { x: 1600, y: 1150 }, { x: 2620, y: 540 },
  { x: 620, y: 540 }, { x: 2600, y: 1800 },
];
let routes = 0;
for (const gate of MAP.gates) {
  for (const target of targets) {
    assert.equal(routeTest(room, gate, target), true, `route failed from ${gate.x},${gate.y} to ${target.x},${target.y}`);
    routes += 1;
  }
}

for (const item of MAP.interactables) {
  for (const rect of [...MAP.walls, ...MAP.cover]) {
    assert.equal(circleRectCollision(item.x, item.y, 34, rect), false, `${item.id} overlaps solid geometry`);
  }
}
for (const gate of MAP.gates) {
  for (const rect of [...MAP.walls, ...MAP.cover]) {
    assert.equal(circleRectCollision(gate.x, gate.y, 24, rect), false, `gate overlaps solid geometry`);
  }
}
assert.ok(Object.keys(WEAPONS).length >= 8);
assert.deepEqual(RARITIES, ['common', 'uncommon', 'rare', 'epic', 'legendary']);
assert.ok(EQUIPMENT.tactical.monkey.cost > EQUIPMENT.tactical.stun.cost);

const a = room.addPlayer('a', 'A', '1');
const b = room.addPlayer('b', 'B', '2');
a.x = 600; a.y = 1640; b.x = 2600; b.y = 540;
room.betweenWaves = 0;
for (let i = 0; i < 1800; i += 1) {
  room.updateInput('a', { seq: i, x: i % 120 < 60 ? 1 : -1, y: 0, aim: 0, fire: i % 3 === 0, interact: false });
  room.updateInput('b', { seq: i, x: 0, y: i % 160 < 80 ? 1 : -1, aim: Math.PI, fire: i % 4 === 0, interact: false });
  room.tick(1 / 30);
}
const snap = room.snapshot();
assert.equal(snap.players.length, 2);
assert.ok(snap.wave >= 1);
assert.ok(snap.zombies.length <= 42);
assert.ok(JSON.stringify(snap).length < 250000, 'snapshot unexpectedly large');

console.log(JSON.stringify({ ok: true, routeTests: routes, players: snap.players.length, wave: snap.wave, zombies: snap.zombies.length, snapshotBytes: JSON.stringify(snap).length }, null, 2));
