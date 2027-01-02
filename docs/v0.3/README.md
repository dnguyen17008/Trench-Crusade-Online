# v0.3 · Master library

Goal: recruit a warband from faction data, choose a budget, buy equipment and deploy distinct models. Routine content changes should use JSON and optional art. New mechanics require tested server behavior.

[Authoring walkthrough](../../data/packs/README.md) · [Example](../../examples/library/rangers.json) · [Catalog constraints](../../data/README.md)

## Working foundation

- `data/library.cjs` combines the existing files and additive packs in filename order. `data/index.cjs` still exposes the validated v1 catalog. File paths, preset IDs, legacy adapters and browser save formats stay in place.
- `data/check.cjs` checks cross-file links, prices, offer keys and glossary coverage at startup and through `npm run validate:data`. The detailed report lists manual items, rule statuses and optional art gaps. Status counts describe definitions, not tested automation coverage.
- `public/builder-ui.js` lists preset units and additional model templates. The shared builder and server resolver price and equip recruits. `data/art.cjs` registers optional PNGs by model ID.
- `tests/library.test.cjs` loads the sample in isolation, checks keyword lookup and deploys a recruit with a shared weapon. Original snapshot counts apply to base data.

## Remaining work for release

| Priority | Work | Acceptance check |
| --- | --- | --- |
| 1 | Configurable ducats and Glory | Both players see the chosen limits. The server enforces them at deployment. Keep the existing 700D and 1,000D options. |
| 2 | Recruitment and kit restrictions | Move mandatory packages, model limits, discounts and faction exceptions out of hard-coded builder branches. Maintain preset totals and distinguish warnings from blocked purchases. |
| 3 | Model profiles | Show starting and equipped statistics, manual rules and art before purchase. Verify renamed duplicates retain independent state and both clients show matching art. |
| 4 | Reusable effects | Extend the registered handlers in src/effects.cjs for reviewed mechanics. Test stacking, cancellation, expiry, Undo and both seats. Keep manual text separate. |
| 5 | Content migration | Introduce faction packs incrementally. Check Companion mappings, saved drafts, glossary and both scenarios before retiring legacy data. |

Release gate: add a second, independently authored faction using only data and art, build a legal roster under a custom budget, save and reload it, then complete a synchronized activation in both scenarios. Verify old rosters in the same build.

This plan leaves the existing gameplay version and v0.18 work history intact.
