# Big Hustle: Christmas Bacchanal

One Guyana. Plenty Bacchanal. A TV-and-phone Guyanese property-trading party game (2–10 players).

- **Host:** laptop on the TV, open `/bighustle/`, click *Open a new room*, press F. Guests scan the QR.
- **Phones:** Play · Wallet · Empire · Bacchanal · News. Money is private until the finale.
- The TV browser is the authoritative game server (`js/engine.js`). Secret item powers never leave it until they fire.
- Networking reuses the hub's `../js/core.js` (PeerJS direct link + several public MQTT relays), room namespaced `bh-CODE`.
- Content (board, items, powers, cards, news) lives in `js/content.js`. Item art is inline SVG in `js/art.js`.
- `node test/sim.js 300` plays 300 headless games and checks that every G$ is accounted for.
- All money is fake. Satire, not facts.
