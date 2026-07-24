# CLEARLINE: Zombies Online — Alpha 0.1

A separate 1–4 player browser game built from the Zombies direction only. There is no AI companion. The Render service owns the room, waves, zombies, player health, points, equipment, weapon state, and hit validation. Netlify hosts the browser client.

## Included in this alpha

- Public matchmaking and private five-character room codes
- Up to four human players
- Server-authoritative movement, firing, damage, ammunition, points, salvage, revives, waves, and enemy state
- Clean overhead map with shared collision geometry
- Offscreen-only zombie entrances
- Grid flow-field navigation with stuck recovery
- Normal zombies, armored infected, hound rounds, and a brute enemy
- Mystery Box with normal and Mythic Wonder Weapons
- Perks, Pack-a-Punch, ammo crate, weapon rarity upgrades, and rechargeable equipment
- Tactical equipment: Stun, Decoy, Monkey Bomb
- Lethal equipment: Frag, Molotov, Proximity Mine
- Equipment kills do not recharge equipment
- Clean edge-mounted HUD and compact Arsenal interface

## Local run

1. In `server`, run `npm install`.
2. Run `npm start`.
3. Serve the repository root or `client` directory with a local static server.
4. `client/config.js` defaults to `ws://localhost:10000/ws`.

Opening `client/index.html` directly may work in some browsers, but a local static server is more reliable.

## GitHub

Create a new repository such as `clearline-zombies-online`, then upload this entire folder or push it with GitHub Desktop. Keep `client`, `server`, `scripts`, `render.yaml`, and `netlify.toml` in the repository root.

## Render server

1. Create a Render Web Service from the GitHub repository.
2. Render can read `render.yaml`; otherwise use:
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check: `/health`
3. Set `ALLOWED_ORIGIN` to the final Netlify origin, for example `https://your-site.netlify.app`.
4. Copy the Render service URL. The browser connection will use `wss://.../ws`.

The server binds to `process.env.PORT` on `0.0.0.0` and includes WebSocket heartbeat and graceful shutdown handling.

## Netlify client

1. Import the same GitHub repository into Netlify.
2. Set the environment variable `GAME_SERVER_URL` to the Render service URL, such as `wss://your-render-service.onrender.com/ws`.
3. Netlify uses `netlify.toml` to run `node scripts/write-config.mjs` and publish `client`.
4. After the Netlify site exists, update Render's `ALLOWED_ORIGIN` to that exact HTTPS origin and redeploy the Render service.

## Architecture notes

- The server is authoritative. The browser sends input, not positions or damage claims.
- Room state is currently in memory. A Render restart resets active matches.
- Use a single Render instance for this alpha. Horizontal scaling requires shared room state and connection routing.
- The client reconnects after a dropped connection, but Alpha 0.1 does not restore a disconnected player's previous inventory.

## Controls

- WASD: move
- Mouse: aim
- Left click: fire
- Shift: sprint with Stamin-Up
- E: interact or revive
- R: reload
- G: tactical equipment
- V: lethal equipment
- 1–2: switch weapon
- Escape: close Arsenal

## Validation

Run from `server`:

```bash
npm run check
npm test
```
