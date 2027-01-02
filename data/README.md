# Tabletop catalog v1
For v0.3 additions, follow the [pack walkthrough](packs/README.md) and [release scope](../docs/v0.3/README.md). Run `npm run validate:data` before launching.

Batch 02 connects the catalog to editable presets and deployment through resolve.cjs. The live engine and trench-library-v1 storage retain their existing formats. The catalog schema version is independent of the gameplay version.

```js
const definitions = require('./data/index.cjs');
const {loadCatalog, createRoster} = require('./data/catalog.cjs');
const example = structuredClone(definitions);
const checked = loadCatalog(example);
const roster = createRoster(checked, 'blood');
```

The manifest in library.cjs assembles the JSON modules and declares document revisions. loadCatalog takes plain JSON data, validates a deep copy and recursively freezes it. Errors identify the failing field or reference. createRoster takes validated definitions and returns fresh mutable roster records. Unit IDs are scoped to the preset and item instance IDs to the roster. Separate roster copies may reuse IDs. A future room adapter must namespace them when combining seats.

## Adding content

1. Register a source in the manifest and link its ID from each definition. Use stable lowercase IDs across modules. Keep private files out of this directory. Add a unique Companion mapping in external.json for each model, item, ability, keyword, upgrade and preset. Identity mappings preserve external spelling. Factions and variants are selected explicitly because the snapshots omit them.
2. Add factions before variants, then model templates with a variant, movement in inches, base diameter and physical height in millimetres, signed melee and ranged dice, abilities and keywords. Record variant-wide abilities once. Template links can include optional or excluded rules for audit purposes. Never grant them just because a link exists.
3. Put shared attack items in weapons.json and other gear in battlekit.json. Each profile ID is local to an item. Use rangeIn and blastIn for inches, shots for an attack sequence, dice for success and injuryDice for injury. A profile can override the item's carried hands when wielded. See Shovel, Bayonet, Automatic Pistol and Auto Cannon. A new trait needs a reviewed allowlist entry in catalog.cjs and tests.
4. In presets.json give each recruit a distinct ID, template, public label, equipped Ducat and Glory totals, upgrades and equipment. Combine repeated items into one positive quantity. createRoster expands each copy independently. Overrides are final values, including signed armour and Sacred Geometry's ranged adjustment. Do not add equipment modifiers a second time.
5. Run `npm test`. Extend tests/catalog.test.cjs with positive and malformed cases and adjust scope counts when the approved snapshots change. For incompatible changes bump the manifest and validator schema versions together and document migration separately.

## Boundaries

- See [coverage](../docs/v0.18/BATCH00.md) and [equipment rulings](../docs/EQUIPMENT.md). Manual means descriptive only in this catalog, independent of legacy engine support. Metadata, optional and excluded entries have no automatic dispatch. No handlers, selected modes, markers, action history or room objects belong in definitions.
- For an approved executable effect, register a server handler, source restriction and integer priority in `src/effects.cjs`. Reference its ID once in the source row's `effects` array. Ability, keyword and upgrade rows with effects require status `supported`. The loader rejects unknown IDs, duplicates and disallowed bindings. The `profile` status denotes rules applied through catalog profile selection, action limits or final stats without another hook. See [hook order and reset scopes](../docs/ARCHITECTURE.md#effect-hooks).
- Validation covers structure and reference integrity. Recruitment prices, gear legality, dynamic modifiers, combat resolution, and full import remain separate work. Template values support the scoped presets only. The catalog uses the public Castigator label from [the snapshots](../docs/v0.18/ROSTERS.md). The runtime restores its pre-existing display name from data/bands.json.
- The tests use public records. The original workspace also has an ignored check01.cjs beside the two private exports for per-unit comparisons. It is optional and is never loaded by the app or npm test.

## Deployment adapter

Use resolveRoster({presetId}) from resolve.cjs for a fresh editable draft. The picker uses 703595, 709601, say and op. The previous seven-model Pacific Rim is available as `pacific7` for regression tests. The old Red Brigade ID 707674 remains resolvable for saved drafts and regression tests. Default A loads 703595 and B loads say. A draft with a name and units always preserves its submitted values, including any older roster sharing a preset name. The server validates both paths in src/ridge.cjs. The sample picker derives from the same four drafts.

Overrides replace final stats once. Armour changes sign only at the legacy boundary. Base diameter becomes radius in inches, and height becomes inches. Repeated equipment gets seat- and unit-specific identity at load time. Server metadata is recovered by catalogUnit and matching loadout, never taken from client-supplied effects. Edited weapon sets fall back to legacy kit. For new presets add a resolver key and list it in src/presets.cjs. Keep unit keys unique across presets.

The default ranged item comes from the primary choice, first gun or first grenade. `catalogKit` supplies the trusted profiles and `G.loadout` expands them by equipment instance for battle. Profile injury dice are separate from flat adjustments. The legacy adapter retains its original fields for unbound play. Check both seats and caps with npm test. An optional ignored check02.cjs compares both resolved rosters to local inputs.

## Manual drafts

The browser stores an array under trench-builder-v2. Each entry carries version 2, name, faction and variant IDs and an ordered units array. Each model uses template, name, equipment entries with id and quantity, and upgrade IDs in upgrades. Optional fields are primary (default ranged or grenade ID), baseMm and heightMm. Older v2 drafts are repriced on read. Server-side total overrides must equal the calculated prices.

The local armouries.json snapshot holds recruitment, upgrades and 119 offers across Red Brigade and Saint Methodius. Source references are in docs/EQUIPMENT.md. Keep a separate key per offer. The same item may have a different price by variant or buyer, as with Shrine weapon swaps. Record corrections in the project decisions and test actual deployments. Client and server read the same snapshot without connecting to Sheets.

Use profile `rangeIn` for attacks and armoury `rangeIn` for reference-only weapons from [Companion battlekit](https://trench-companion.com/compendium/battlekit). An `areaOnly` radius does not grant a shot. Equipment without a profile appears as manual kit. User additions live in trench-manual-items-v1 and travel on equipment entries as a manual object containing id, name, category, ducats and glory. Local IDs begin with local_. The server validates this data and keeps manualEquipment outside the executable equipment list. Browser storage is per origin and does not sync across players. Structural limits remain 16 distinct entries, eight copies per entry and 32 total per model.

Use createWarbandBuilder(catalog) in public/builder.js for shared draft validation. Keep variant pools, access exceptions and quantity rules there. Add tests to tests/builder.test.cjs for both validation and actual loadBand before widening access. The catalog UI reads the server snapshot. Add or update reference summaries in glossary.json, not in the UI. The server independently resolves IDs into fresh kit instances and effective stats. Only the resulting internal objects receive catalog bindings through data/resolve.cjs. This avoids accepting client-provided effects. Local edits never send room changes until Load into room.

The original trench-library-v1 stays separate. The recovery control backs up the previous raw value under trench-library-v1-backup before replacing it. Malformed libraries are protected from ordinary saves. V1 backup files are local library objects, distinct from companion exports.

## Companion snapshots

Use reviewCompanion(source, profiles, catalog, complete) in public/companion.js for the review and deployment path. The single-argument legacy converter remains available to old callers. A saved snapshot carries version 1, source and profiles. Profile keys use model and item positions so repeated IDs can receive independent completions. Reimport creates a fresh snapshot. Matching uses typed external IDs, then a unique exact catalog label only if the ID is absent. Explicit variants supersede preset defaults. Catalog membership alone does not establish a variant.

companionPayload selects room fields. The local library keeps the full source. The server resolves the submitted snapshot again, uses the same draftUnit adapter as manual and preset units, and takes stats and whole-model costs from the export. Builder prices and modifiers are comparison values only. Reference data stays on imported.model, with named notes and manual kit visible in play. Do not add client-provided executable effects or apply upgrades from display names. The existing limits include 24 models, 64 equipment copies per model and a 65,536 character room command.

Run tests/companion.test.cjs and tests/browser_smoke.py with the ignored local exports to exercise both private snapshots. The synthetic tests do not need private data.

## Batch 06.1 — Review external catalog candidates

The live master remains `data/index.cjs` and its existing JSON modules. The
development-only converter has no network or runtime dependency and never
changes a live catalog entry. It accepts a local, authorized copy of the
six player JSON files (models, equipment, factions, variants, addons, upgrades)
or a checkout with the `data/data/player/` layout.

From Git Bash in the game repository:

```sh
# Obtain a local copy of the source only if you have permission to use it.
npm run catalog:review -- ../trenchcrusadedata review-01
npm test
```

Use a different run ID on every run. Open
`data/catalog-review/review-01/` in VS Code. The directory is ignored by
Git. The tool refuses to overwrite previous review files. It writes one
file per input group, plus `armoury-offers.json`, `recruitment.json` and
`report.json`. Do not commit the review files or raw external data.

Every entry is explicitly review-required. Its `definition` contains
normalized candidate fields, `matched` identifies an existing definition
if the typed ID resolves, `differences` lists directly comparable field
values, and `issues` identifies manual work. The comparison is not a
rule verification or proof of completeness. Model links and variant
membership are reference data only. No rule prose or executable handler
is imported. In equipment, simple integer ranges, hand counts, attack
counts and unconditional numeric modifiers become candidate fields.
Unrecognized tags, conditional modifiers, multiple base dimensions,
missing stats, variant inheritance, armour, height, and alternative
weapon modes require review. An existing multi-mode profile is shown
without flattening it. Counts of offers/recruits include separate contexts
and are not counts of unique purchasable units.

To promote one verified record into your game:

1. Review current rules/project rulings and rights to redistribute the
   particular fields. An external public repository is not itself a
   license. Keep names and text concise and do not copy rulebook prose.
2. Resolve the appropriate faction/variant and typed ID. Existing
   definitions are authoritative until explicitly corrected. Do not
   assign default-faction models to a specific variant by name or ID.
3. Edit the matching live JSON record, or add a complete new definition
   following the schema documented above. Candidate definitions are
   intentionally incomplete (e.g., missing source, height, links,
   effects, or alternate modes). Add a reviewed source ID to
   `index.cjs` and the necessary typed ID mapping in `external.json`.
   Never paste the review envelope into a catalog module.
4. Verify item category, recruitment, access, included gear and offer
   conditions in `armouries.json`. The external offer's cost and source
   limit are evidence only; zero limits, restrictions and faction
   inheritance may have different semantics. Duplicate equipment grants
   are kept in candidate recruitment rows.
5. Record supported/partial/manual behavior separately. New effect
   handlers require their own implementation and tests. Run `npm test`;
   extend scope-count and roster tests intentionally when adding approved
   definitions. Restart the game server between matches, not mid-battle.

For ordinary edits after promotion, open the appropriate file
(`models.json`, `weapons.json`, `battlekit.json`, `armouries.json`),
change the supported numeric field or label, and run the tests. Imported
effective model stats and whole-model costs still take precedence for
that snapshot. A new rule or mode does not become executable just from
adding a string to JSON.

Audit at upstream commit `5a9e8d8181eb7baadba01f1e9cfc75b0f027b0c7`:
527 candidate definition rows, 340 offers, 157 recruitment rows, 53 typed
matches (all group counts), 16 rows with direct field differences. No
invalid source IDs; every candidate remains review-required. The
converter does not assert the upstream data is current or licensed.
No active definitions or gameplay files were changed.


## Batch 06.2 — Shared rules glossary

Edit `data/glossary.json` for player-facing rule summaries. This is a
reference layer, not another catalog or effects registry. It covers all
current catalog keywords, abilities, upgrades, weapon-profile traits,
selected kit, legacy special actions and scoped warband rules.

- Use the exact existing catalog ID where one exists; otherwise use
  a stable `ref_...` ID. Keep IDs stable when changing a display name.
  Use `aliases` for old labels or profile trait spellings.
- Each record has `id`, `name`, `category`, `description` and `review`.
  Categories: keyword, ability, special-action, warband, equipment, upgrade.
  Review values: project-approved (user decision, independent of automation and PDF verification), legacy-unverified (migrated text), project-planned
  (project target, not a claim of implementation), reviewed (short summary checked against the cited source, not complete rule coverage).
  A reviewed entry must include `reviewSource`; optional `reviewNote` identifies scope or project-specific exceptions.
- Optional `implementationNote` records a differing legacy behavior.
  The builder and battle guide use the description; existing legacy action
  prompts use that note when present. Optional `variantIds` links general
  reference notes to scoped warbands. These links never grant an effect.
- `public/glossary.js` validates and indexes the data; the server embeds the
  same JSON into the served geometry asset. Builder tooltips, searchable
  Rules glossary, and the selected model’s Keyword guide share the lookup.
  Unknown rules remain manual; variant notes only appear for known IDs.
- Dice, action eligibility, timing, modifiers and automatic effects still
  live in existing profile JSON, geometry, engine and effect handlers.
  Descriptions do not implement rules. Confirm changes in those modules
  separately when required. Do not import external rule prose in bulk.

Run `npm test` after edits, and restart the server between matches to
reload the JSON. The current collection is scoped, not a comprehensive rulebook. Of 95 entries, 55 have a 1.1 PDF check, 38 have project approval (including historical Manifold Blessings metadata) and two mine actions remain deferred. See [audit](../docs/v0.18/GLOSSARY-AUDIT.md). Keep the glossary test and browser search check
when extending it.
