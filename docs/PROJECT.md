# Project overview

## Purpose

An independent, unofficial virtual tabletop for playing miniature wargames with friends. The project grew out of a Trench Crusade playtesting workflow. It provides a shared battlefield, measurable movement, line of sight (LOS), player-controlled dice, editable unit profiles and scenario scoring. Keep the presentation original and the rules assistance configurable.

The player should be able to complete the ordinary sequence of an activation without doing arithmetic or repeatedly opening the rulebook. Where a special rule or unusual terrain arrangement is difficult to automate, give players a clear way to adjudicate it together, record the outcome and undo mistakes.

## Current baseline

- Release: v0.17.1.
- Default: a 48″ × 36″ board with five 3″ objectives, two redoubts, four faction-neutral deployment ruins and L-shaped sandbag lines, two sample warbands (Pacific Rim and Blood & Execute) and a 1,000-ducat cap. Players can switch to Relic Hunt or choose the 700-ducat cap before deployment.
- Two seats (A and B) and Shared / hotseat. Hotseat is the main manual testing workflow.
- Top-down and fixed quarter-turn 3D views, alternating deployment, drag previews, LOS, staged dice, basic combat, undo, editable warbands and automatic scoring for the default scenario.
- 129 Node tests plus optional Chromium checks. A full tactical playtest remains open.
- Live rooms currently reside in the server's memory. Local warband and weapon drafts reside in browser local storage. There is no authenticated multiplayer identity, durable match storage or public hosting.

Private remote testing uses [Tailscale and a temporary shared password](../README.md#private-online-play-with-a-friend). Run `npm run playtest` on main between sessions for a fast-forward update and launch, or `npm run online` for the installed build. The normal LAN server remains unauthenticated.

The server embeds four resolved presets in the Warbands editor. The unit picker uses the same profiles. Drafts keep their local v1 storage key. Optional hit, risky and focus fields default to neutral for older drafts. The server validates submitted loadouts in src/ridge.cjs before deployment.

public/companion.js converts Trench Companion JSON locally. The browser and server both use reviewCompanion to resolve typed IDs and validate individual completions. The shared builder supplies catalog profiles. An import retains the supplied effective values and separates unrecognized reference data from executable effects. Each array entry receives its own seat-specific model ID on load. Keep private exports outside the repository.

data/resolve.cjs builds Pacific Rim and Blood & Execute from catalog v1 and adapts Say It With Me and OP through data/legacy.cjs. Default reserves and loadBand use the same resolver. Selecting a preset affects local drafts only. Loading still uses the validated loadBand command.

The shared geometry module exposes keyword descriptions, hand and Heavy checks, aura range and special target eligibility. src/ridge.cjs validates submitted weapon traits. src/engine.cjs stages first-activation choices and combat rolls. Store new weapon behavior as validated fields and keep the player-facing guide aligned with the engine.

src/room.cjs holds injuryReview separately from pending so the result stays visible without discarding the next reaction. closeInjury checks the roll key and rolling seat.

## Run and update

Requires Node.js 18 or later and Git. From the repository folder in Git Bash:

```sh
npm start
```

Open http://localhost:3000/?room=demo . Two tabs with the same room ID share the battle. Select Shared / hotseat for solo testing, or A and B on separate tabs for a two-seat test.

To fetch a new release, stop the existing server with Ctrl+C, then run:

```sh
git pull
npm start
```

Use Ctrl+Shift+R once in the browser if a stale page persists. Confirm the Live version badge. Restarting clears live matches, so update between games. If port 3000 is already occupied, shut down the specific old server or start on another port (for example, `PORT=3001 npm start` in Git Bash).

For development:

```sh
npm test
```

There are no runtime npm dependencies.

## Design tools

The four [project skills](../AGENTS.md#project-skills) and [design guide](DESIGN.md) come with the repository. Start Codex in the repository root. Example request — `$trench-ui check whether a player can see every ledge choice at 1280 × 720`.

For optional [Impeccable](https://github.com/pbakaus/impeccable) and [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) references, run `python tools/setup_design_skills.py` with Python 3 and Git. This downloads pinned revisions to ignored project-local folders under .agents/skills and includes the upstream license files. It leaves existing installations alone. Review external code before running it. No global installation, hooks or game runtime dependencies are required. Reopen the project to refresh skill discovery if needed.

For visual testing use Python with Playwright and Chromium. From Git Bash, capture the first set before editing and the second after editing.

```bash
TRENCH_SCREENSHOTS=.visual-checks/before python tests/browser_smoke.py
TRENCH_SCREENSHOTS=.visual-checks/after python tests/browser_smoke.py
python tools/compare_ui.py .visual-checks/before .visual-checks/after
```

Open `.visual-checks/comparison.html` locally. Each capture run replaces the PNGs in the chosen folder. The report embeds the images and compares file bytes. Review differences visually before declaring a regression.

## Code map

| File | Responsibility |
| --- | --- |
| `server.cjs` | Node HTTP server, room identifiers, revision checks, JSON commands, server-sent events (SSE). Serves a matched page and geometry script for each run. |
| `src/room.cjs` | Room creation, atomic command application, private scenario selections, grouped action history and agreed undo. |
| `src/engine.cjs` | Authoritative model/action state, stage validation, dice generation, marker spending, movement and combat resolution. Supports injected random number generation for tests. |
| `src/ridge.cjs` | Scenario selection, deployment, roster loading and validation, recruitment cap. |
| `src/high-ground.cjs` | Default objective scenario, secret priorities, round scoring, deed events and victory determination. |
| `public/geometry.js` | Shared inch-based geometry for client previews and engine decisions. Also holds several rules-assistance helpers. |
| `public/miniatures.js` | Original equipment-based SVG standees and profile portraits, served locally. |
| `public/index.html` | Current browser interface, SVG board, orthographic camera and inverse pointer projection, pointer and keyboard handling, role-specific prompts, dice animation, roster and local library editor. |
| `data/`, `src/presets.cjs` | Versioned definitions, validated resolver and editable presets. See [catalog guide](../data/README.md). |
| `data/bands.json` | Legacy sample records. Only Say It With Me and the existing Castigator display name are read for current rosters. |
| `tests/engine.test.cjs` | Deterministic rules, geometry and undo regressions. |
| `tests/integration.test.cjs` | Real HTTP/SSE room isolation, stale requests and two-seat synchronization. |
| `tests/preview.test.cjs` | Page-script and pointer workflow tests using a simulated DOM and room transport. |
| `tests/high-ground.test.cjs` | Default scenario geometry, priority privacy, scoring, victory and undo. |

## State and command flow

The client renders a public room state and proposes actions. The server validates each command against its revision and pending decision. A successful command replaces the committed state and broadcasts it. A stale command is rejected with the current state. Dragging previews locally. An exact same-level Move or Dash sends the command on release unless Shift is held.

Actions with several steps share an undo checkpoint. Keep private priority choices outside the public state until the appropriate reveal. Side selection provides coordination between friends; clients can switch sides, so it must never be treated as authentication.

The board stores real horizontal coordinates and elevation. Camera projection is a visual transform only. The client and engine use the same geometry functions. When changing board dimensions, check deployment, terrain, boundary enforcement, SVG viewBox, zoom, projected coordinates, pointers and both views.

## Design decisions to preserve

- Map size and units matter. The grid is a reference, while movement and range use continuous inches and measured bases.
- Use true base size and an approximate physical body height. Keep labels compact and reveal full kit on selection. The visible marker may be smaller than its measured base.
- Maintain live LOS during movement previews, a cancel/retry path, and explicit decisions for shortened routes, reactions and ledges.
- Keep the entire board visible at Fit without scrolling. Wide uses unoccupied edge space while preserving the SVG aspect ratio. Keep the side panel and action controls compact; support hiding the roster.
- Move and successful Dash share planning logic. Charge and Disengage spend the Move allowance. Retain staged decisions when movement crosses terrain.
- Players explicitly click to roll dice. Use opponent and owner prompts in the correct order. Keep the roll and outcome visible briefly, then proceed automatically when there is no further decision.
- Provide manual corrections and agreed takebacks. Never require an override for a supported ordinary action.
- Validate rules against a supplied reference when exact fidelity matters. Existing code behavior, house rules and approximations are documented in [RULES.md](IMPLEMENTED-RULES.md).

## Project handoff

Start with [AGENTS.md](../AGENTS.md). Follow its task-specific reading table; this overview and the detailed rules/backlog are references, not mandatory startup reads. The current branch and tests establish implementation status. [README.md](../README.md) is the player-facing guide.

Treat later user playtest feedback as a new requirement. Keep the status documents in sync when a feature changes. Do not publish uploaded reference books, copied artwork, credentials or other private materials with the repository.
