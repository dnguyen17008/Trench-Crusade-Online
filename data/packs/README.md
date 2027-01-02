# Add a model to the library

Each JSON file directly in this folder loads when the server starts. Keep unfinished drafts elsewhere. Packs add to the [base catalog](../README.md). To correct an existing record, edit the file that owns its ID.

## Try a complete warband

From Git Bash in the repository root, on a working branch, run

```sh
cp examples/library/rangers.json data/packs/rangers.json
npm run validate:data
npm start
```

1. Open [the local game](http://localhost:3000/?room=practice) on a trusted network. Choose side A, then **Warband library → Catalog builder**.
2. Choose **Demo Union / Patrol** and **Add unit**. The Ranger costs 45D.
3. Equip **Bolt-Action Rifle** for 10D. Check for a 55D total and 24″ range. **Load into room** and deploy.
4. Change the Ranger price to 50 in the pack's `recruitment` object. Restart the disposable server, refresh and rebuild the roster. Expect 60D with the rifle. Restarting erases live matches.
5. Move the practice file out of this folder before starting real work. Leaving two copies creates duplicate IDs.

The [example](../../examples/library/rangers.json) is fictional. Its mapping IDs illustrate the format and do not imply compatibility with a real Companion export.

## Create your own pack

Open the repository root in VS Code for field suggestions. Use one file per batch, such as `data/packs/patrol.json`. Omit unused sections. Reference other entries by stable lowercase IDs. Avoid IDs already in use.

| To add | Sections to include |
| --- | --- |
| A recruit for an existing variant | `models`, `recruitment` and `external`. Copy an existing variant ID such as `red`. |
| A faction | `factions`, `variants`, recruits and `offers`. Presets are optional. |
| Access to an existing rifle | One `offers` row per variant with its own price and key. Reuse the weapon ID. |
| A new gun | `weapons`, `external` and `offers`. Copy a comparable [profile](../weapons.json). Put range in `profiles[].rangeIn`. |
| A passive description | `keywords` or `abilities`, plus `glossary` and `external`. Attach the ID to a model or item. |
| An upgrade | `upgrades`, `upgradePrices`, `glossary` and `external`. |
| A new reference | `sources` with a unique ID, document and revision. Use that ID in `source`. |

The builder starts each new model with empty gear unless it appears in the selected starting roster. Existing mandatory equipment rules still apply. Use `status: "manual"` for new unresolved rules. Include a short summary in your own words. Only registered effects and approved traits can automate gameplay.

A missing equipment definition can become a manual item. Check the manual ID list for spelling mistakes. An armoury-only item may carry `rangeIn` for reference. A weapon profile supplies the combat range.

## Add optional art

Use PNG files you have permission to share. Match the model ID exactly, including case.

- `public/assets/portraits/md_demo_ranger.png` for the builder and model cards.
- `public/assets/miniatures/md_demo_ranger.png` for the board. Use a transparent square with feet at bottom centre.

Without a portrait, model cards fall back to the miniature. Without a miniature, the game draws its original SVG. Art leaves base size, body height and line of sight unchanged. Files are served to room participants. Keep private art out of Git.

## Before handing a batch to Codex

```sh
npm run validate:data -- --details
npm test
git status --short
```

Fix validation errors first. Review manual IDs and optional artwork gaps. Test a purchase and deployment, then stage only the intended files. Tell Codex which rules need automation, when each triggers, how it ends and what example result you expect.
