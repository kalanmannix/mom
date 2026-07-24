'use strict';

const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { WebSocketServer, WebSocket } = require('ws');
const { RoomManager, TICK_RATE, SNAPSHOT_RATE, MAX_PLAYERS, MAP, WEAPONS, RARITIES, PERKS, EQUIPMENT, safeName, randomUUID } = require('./game-core');

const PORT = Number(process.env.PORT || 10000);
const HOST = '0.0.0.0';
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGIN || '*').split(',').map((x) => x.trim()).filter(Boolean);
const SERVE_CLIENT = String(process.env.SERVE_CLIENT || 'false').toLowerCase() === 'true';

const app = express();
app.disable('x-powered-by');
app.get('/health', (_req, res) => res.json({ ok: true, rooms: manager.rooms.size, uptime: Math.round(process.uptime()) }));
app.get('/config', (_req, res) => res.json({ maxPlayers: MAX_PLAYERS, map: MAP.name }));
if (SERVE_CLIENT) app.use(express.static(path.join(__dirname, '..', 'client')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024, verifyClient: ({ origin }) => ALLOWED_ORIGINS.includes('*') || !origin || ALLOWED_ORIGINS.includes(origin) });
const manager = new RoomManager();
const clients = new Map();

function send(ws, payload) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); }
function leaveRoom(client) {
  if (!client.roomCode) return;
  const room = manager.get(client.roomCode); if (room) room.removePlayer(client.id);
  client.roomCode = null;
}
function joinRoom(client, room, name) {
  leaveRoom(client);
  if (!room || room.players.size >= MAX_PLAYERS) { send(client.ws, { type: 'error', message: 'ROOM FULL' }); return; }
  client.roomCode = room.code;
  room.addPlayer(client.id, safeName(name), client.sessionId);
  send(client.ws, { type: 'joined', id: client.id, sessionId: client.sessionId, room: room.code, map: MAP, weapons: WEAPONS, rarities: RARITIES, perks: PERKS, equipment: EQUIPMENT, maxPlayers: MAX_PLAYERS });
}

wss.on('connection', (ws) => {
  const client = { id: randomUUID(), sessionId: randomUUID(), ws, roomCode: null, messages: 0, windowStart: Date.now(), alive: true };
  clients.set(client.id, client);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  send(ws, { type: 'hello', id: client.id, sessionId: client.sessionId });

  ws.on('message', (buffer) => {
    if (buffer.length > 32 * 1024) return ws.close(1009, 'payload too large');
    const now = Date.now();
    if (now - client.windowStart > 1000) { client.windowStart = now; client.messages = 0; }
    client.messages += 1; if (client.messages > 90) return;
    let message; try { message = JSON.parse(buffer.toString('utf8')); } catch { return; }
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'matchmake') return joinRoom(client, manager.findPublicRoom(), message.name);
    if (message.type === 'createPrivate') return joinRoom(client, manager.createRoom({ public: false }), message.name);
    if (message.type === 'joinCode') {
      const room = manager.get(message.code); if (!room) return send(ws, { type: 'error', message: 'ROOM NOT FOUND' });
      return joinRoom(client, room, message.name);
    }
    const room = manager.get(client.roomCode); if (!room) return;
    if (message.type === 'input') room.updateInput(client.id, message);
    if (message.type === 'command') room.command(client.id, message.command, message.payload || {});
  });
  ws.on('close', () => { leaveRoom(client); clients.delete(client.id); });
  ws.on('error', () => { leaveRoom(client); clients.delete(client.id); });
});

setInterval(() => { for (const room of manager.rooms.values()) room.tick(1 / TICK_RATE); }, 1000 / TICK_RATE);
setInterval(() => {
  for (const client of clients.values()) {
    const room = manager.get(client.roomCode); if (room) send(client.ws, room.snapshot());
  }
}, 1000 / SNAPSHOT_RATE);
setInterval(() => manager.cleanup(), 30_000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 20_000);

function shutdown() {
  for (const ws of wss.clients) { send(ws, { type: 'serverRestart' }); ws.close(1012, 'service restart'); }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, HOST, () => console.log(`CLEARLINE Zombies server listening on ${HOST}:${PORT}`));
