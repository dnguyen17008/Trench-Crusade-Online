# v0.3 — Master Library Roadmap

Players choose a faction and budget, recruit models, equip them and deploy distinct miniatures. Authors add content through JSON and optional artwork. Codex implements new mechanics and tests how they interact.

## How to run a batch

Start with the next open LIB batch in docs/v0.3/README.md. Give Codex its ID, any new rulings and the data branch to review. Run npm run validate:data -- --details and npm test. Record what passed, what remains manual and any unresolved decisions before advancing.

## LIB-01 — Library foundation · Complete on prep/v0.3-library

Commit 2e59f2b adds content packs, VS Code field suggestions, validation, optional portraits and miniature PNGs. Models can join a warband without a preset. Existing IDs, presets and saves remain in use.

Verified with and without the practice faction. Each run passed 377 tests with four skips. In Chromium, the 45D Ranger equipped a 10D rifle, deployed with a custom image and retained the 24″ range. Follow data/packs/README.md to repeat the exercise.

## LIB-02 — Ducat and Glory budgets · Next

Let the host choose limits before deployment. Retain 700D and 1,000D presets. Show both players the same limits and remaining balances. Test exact limits and one unit over in each currency, including direct server requests, roster changes and reconnects.

## LIB-03 — Recruitment and equipment restrictions

Move mandatory kits, recruitment limits, discounts and faction exceptions into validated definitions. Separate advisory warnings from blocked purchases. Check legal and illegal combinations, duplicate items and unchanged preset totals.

## LIB-04 — Model profiles and artwork

Show base and equipped statistics, cost, rules and artwork before purchase. Verify that two copies of one model can have different names, equipment and battlefield states. Check art fallback, base dimensions and matching views on both clients.

## LIB-05 — Reusable effects

Implement approved mechanics through registered server handlers. Document triggers, allowed sources, choices, ordering and reset scope. Test stacking, cancellation, expiry, Undo and both seats. Leave unresolved effects manual.

## LIB-06 — Faction migration and release checks

Migrate one faction at a time. Check Companion mappings, glossary links, saved drafts and existing rosters before retiring legacy records.

For release, add a second independently authored faction using only JSON and artwork. Recruit under a custom budget, save and reload the warband, then complete a synchronized activation in The High Ground and Relic Hunt. Verify older rosters in the same build.

[Authoring walkthrough](../../data/packs/README.md) · [Example faction](../../examples/library/rangers.json) · [Catalog constraints](../../data/README.md)

## Code map

- `data/library.cjs` combines the base definitions and packs. `data/index.cjs` exposes the validated v1 catalog.
- `data/check.cjs` checks references, prices, offers and glossary coverage. Status counts describe definitions. Verify automation with gameplay tests.
- `public/builder-ui.js` lists recruits and preset units. `data/art.cjs` registers PNGs by model ID.
- `tests/library.test.cjs` loads the sample in isolation and checks keyword lookup and deployment.
