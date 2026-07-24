import { writeFileSync } from 'node:fs';
const raw = process.env.GAME_SERVER_URL || 'ws://localhost:10000/ws';
const url = raw.replace(/\/$/, '').endsWith('/ws') ? raw.replace(/\/$/, '') : `${raw.replace(/\/$/, '')}/ws`;
writeFileSync('client/config.js', `window.CLEARLINE_SERVER_URL = ${JSON.stringify(url)};\n`, 'utf8');
console.log(`Wrote client/config.js for ${url}`);
