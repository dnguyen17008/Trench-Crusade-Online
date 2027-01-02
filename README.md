# Trench Crusade Online

An unofficial browser tabletop for playing Trench Crusade with a friend. Build or import a warband, deploy on a shared map, and resolve movement, attacks, and dice rolls together. Bring your own rules. No official art or rulebook is included.

## Quick start

The host needs [Node.js 18+](https://nodejs.org/) and Git. No npm dependencies are required.

```sh
git clone https://github.com/KaitoDread/Trench-Crusade-Online.git
cd Trench-Crusade-Online
npm start
```

Open [the demo room](http://localhost:3000/?room=demo) in two tabs to try both sides. For a fresh match, select **New room**.

> **Use a trusted network.** The default server allows LAN access without a password. Never expose it to the public internet. Stopping or restarting the server clears all matches.

## Private online play with a friend

1. Both players install [Tailscale](https://tailscale.com/download) and sign in with separate accounts. [Share the host PC](https://tailscale.com/kb/1084/sharing) with your friend and restrict access to TCP port 3000. Keep router port forwarding off.
2. On the host, stop any local server and run `npm run online` in the game folder. To update from Git first, use `npm run playtest` instead.
3. Send your friend the printed room link and password privately. Both players open the same link, sign in as `play`, choose opposite sides **A** and **B**, and check that both show **Live**.

Keep the host awake and the terminal open. The password covers every room, and players can switch sides. Share it only with trusted friends.

## Your first match

Choose a scenario before placing any models.

| Scenario | Objective |
| --- | --- |
| **The High Ground** (default) | Hold numbered platforms for 2 VP each per turn. |
| **Relic Hunt** | Claim relics within 1″. Relics 1–2 disappear after turn 1 and 3–4 after turn 2. Central relics 5–6 remain. Claims earn 1 VP each, doubling in turns 4–5. |

1. Open **Warband library**. Pick a preset, use **Catalog builder**, or import a Trench Companion roster with **Import JSON**.
2. Check your side and select **Load into room**. Wait for both players to load their warbands before placing the first model.
3. Leave **Guide on** for deployment and activation prompts. Use **Advanced** for manual rolls and corrections.

Drafts stay in your browser. Other players can inspect loaded rosters, including equipment and campaign records. Review imported data before sharing.

## Further reading
[Add a model or faction](data/packs/README.md) · [v0.3 master library plan](docs/v0.3/README.md)

- [Implemented rules](docs/IMPLEMENTED-RULES.md) · [Manual exceptions](docs/RULES.md)
- [Project overview](docs/PROJECT.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md)
- [Testing](docs/TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Agent instructions](AGENTS.md)

Run `npm test` from the game folder to check the automated suite.
