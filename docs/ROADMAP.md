# Development roadmap

Historical release notes and longer-term backlog (last reviewed at v0.17.1). For active v0.18 work, use only the requested batch in [execution plan](v0.18/ROADMAP.md) and its [progress row](v0.18/PROGRESS.md). Older proposals do not override the current plan.

## Playtest presets

- [x] Three side-independent rosters with editable drafts and synchronized room loading.
- [ ] Verify House of Wisdom dimensions and implement weapon, keyword and faction effects with staged rolls and manual fallback.

- [x] Shared dice previews and roller-controlled injury review across both browsers and reconnects.

## Baseline

- [x] Shared room and two-seat/hotseat play.
- [x] Alternating deployment and editable sample rosters.
- [x] Supported rooftop deployment, drag-and-drop Manual place and shared base validation. Check crowded rooftop access and deployment balance in human playtests.
- [x] Staged player-initiated dice, Blood/Blessing decisions and basic injury.
- [x] Move, Dash, waypoints, climb/jump, charge, melee and disengage workflows.
- [x] Continuous base measurements, approximate elevation-aware LOS and fixed cameras.
- [x] Drag/confirm/retry movement and grouped takebacks.
- [x] Local custom unit and weapon editor, with a few supported effects.
- [x] Default objective scenario with secret choices and turn-end scoring.
- [x] Automated suite at release: 129 passing tests.

## Before expanding: verify v0.15 in a real match

v0.15.14 adds Wide, fullscreen, a top score strip and bottom toolbar. Check the action panel with long ability lists and custom rosters. Ask a first-time player to deploy, activate, shoot and score without coaching. Record where they hesitate. Terrain footprints are unchanged. Check in play whether either lane lets ranged teams dominate deployment. Compare both starting sides. The 3″ clearance target leaves about 0.64″ total slack for a 60 mm base. Tests check isolated movement and example firing lines, not crowded formations.

[Infinity’s table setup guidance](https://infinitythewiki.com/Setting_up_the_Gaming_Table) recommends multiple routes, useful cover and some long firing lines. [Warhammer Community’s terrain overview](https://www.warhammer-community.com/en-gb/articles/BOJStTz7/legions-imperialis-terrain-how-the-battlefield-shapes-your-games/) distinguishes protection from movement penalties. We used those principles for positioning. The clearance and mirrored layout are local design choices.

v0.15.4 replaces free camera rotation with fixed views and 90° turns. Chromium checks cover Fit, x-ray changes, rotated drag placement and a Vanga charge past a terrace corner. The charge uses a reconstructed position. Playtest crowded lanes, longer detours and model selection around the taller Anchorites.

v0.15.2 Chromium checks covered Fit in both views with both roster states at 1920×1080, 1366×768, 1024×768, 900×600 and 390×844. Hotseat and separate A/B clients deployed both sample rosters, locked priorities, scored five turns without combat, revealed priorities and reversed final scoring. The wide map, x-ray cue, safe climb and Undo were checked in Chromium. A full tactical match remains open.

- [ ] Confirm that Fit shows the full 48″ × 36″ field at the user's screen size in all three views, with the roster visible and hidden.
- [ ] Verify deployment snaps on both sides and playtest routes beside the redoubts during Move, Dash, Charge and Disengage.
- [ ] Recheck the uphill/downhill and corner-reach cases. Review the shared climb and jump choices on both maps.
- [ ] Verify secret selection on both seats and in hotseat, live control near contested terrain, all five scoring turns and Undo after scoring. Check immediate victory and final reveal. Check that pending rolls go to the intended player and unrevealed priority choices stay private.
- [ ] Play a full game, record any action that requires an unnecessary override, and verify two clients remain synchronized.
- [ ] Track screenshot-specific regressions as reproducible model coordinates, sizes, elevations, terrain, action and expected outcome. Convert them into tests when possible.

## v0.16 Warband Builder and weapon library

- [x] v0.16.0 adds sample unit selection, reusable weapon choices, skill buttons, optional Special bonuses and weapon hit and risk settings. Test saved drafts on both seats.
- [x] v0.16.1 imports Trench Companion roster files with local preview. Keep server validation and local play independent of external services.

Goal: load another player's roster without editing source code. The existing local editor is the starting point.

- Structured model, weapon and equipment records with stable IDs; model instance retains its unique loadout and overrides.
- Import/export user-supplied warband data (including compatible JSON exports when available), with preview, field mapping and validation. Preserve ability names and unsupported notes.
- Reusable, searchable custom equipment profiles with editable cost and supported effect fields. Link to external references where appropriate. Avoid copying proprietary catalogue contents.
- Validate input size, numeric fields, duplicate IDs and invalid imports server-side. Preserve existing local library data through schema migrations.
- Keep one-click Copy model and separate instance editing. Show cost, remaining cap, model size, weapons and abilities.
- Acceptance: create a roster from scratch or import an equivalent one; save, reopen and edit; load either side before deployment; two clients receive identical profiles; no automated effects are claimed for unsupported fields. Existing demo rosters and saved drafts still work.

## v0.17 Advanced combat and effects

- [x] v0.17.0 implements first-activation elements, elemental Blood, Tough consumption, Artificial Life, Heavy, Strong, Ignore Armour, Trample, Medi-Kit and Musical Instrument with multiplayer decisions.
- [ ] Extend automation to remaining equipment, weapon injury dice and area attacks.

Goal: support common combat choices without repetitive overrides.

- Establish a small extensible effect/keyword model and an explicit manual-only fallback. Start from the sample warbands and the user's most frequent combat situations.
- Audit and extend attack allowances, automatic weapons, off-hand attacks, charge/assault interactions, special ranged/melee effects and injury modifiers against the relevant reference.
- Verify shared modifier breakdown, Blood/Blessing reservation and explicit roll ownership for new actions.
- Add model-specific special actions, forced-movement workflows and optional manual effect resolution.
- Add tests for positive/negative modifiers, no hit, critical hit, failed risky action, interrupted reaction, marker bounds, repeated action, undo and two-seat stages.
- Acceptance: complete a representative activation using supported weapons and effects entirely through normal prompts; unsupported effects are clearly labeled with an agreed manual path.

Private PC hosting now supports Tailscale with a per-run password. Individual seat authentication and restart recovery remain open.

## Proposed v0.18: Match management and multiplayer foundations

Goal: play a full match reliably across computers and return to it later.

For remote playtests with trusted friends, start with the existing two-seat server on a private network. Keep public access disabled. The first hosted milestone is an invite-only room with server-enforced seats and durable saves. Test a restart during a pending roll and verify both seats recover without exposing secret priorities.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static content. The current app needs Node for commands and live events. A [Render free web service](https://render.com/docs/free) is a candidate for short playtests after access controls are in place. The server already reads PORT. Free services sleep after 15 minutes without incoming traffic and local files are ephemeral. Keep durable state outside the service.

- Add optional initiative, ready-to-end-turn and activation sequencing support, with hotseat retained.
- Add portable match save/restore and local persistence. Version the schema and preserve appropriate private state and history without exposing secrets in public exports.
- Add a configurable scenario definition, objective control options, score breakdown, deed tracking and optional morale workflows.
- Support a validated map editor and original configurable terrain pieces (open steps, sheer surfaces, walls, low cover and different footprints).
- Before public internet deployment, implement appropriate seat/session authorization, secrets isolation, request limits and safe hosting configuration. Current role selection is not an identity system.
- Acceptance: restore a match during a multi-step action and continue; two authenticated seats cannot act as each other or inspect unrevealed private choices; existing offline/hotseat workflow remains straightforward.

## Proposed later milestones

**Campaign and progression.** After reliable single-match play and persistence, add user-managed warband progression, experience, injuries, promotions, currencies and match history. Use structured editable records and import/export. Confirm the user's desired campaign workflow before committing to a large system.

**Visual and terrain improvements.** Maintain the compact interface and top-down measurement accuracy. Improve original miniature visuals and 3D terrain readability where helpful, make path/LOS diagnostics easier to inspect, and add accessible mouse/keyboard control. Do not depend on protected assets.

**Potential future features.** More configurable scenario templates, spectator/read-only role, lobby, additional players, reusable maps and optional advanced geometry. Assess demand and complexity when each is proposed.

## Working backlog

| Priority | Issue or limitation | Next verification/change |
| --- | --- | --- |
| High | Default map needs visual and tactical review | Real-browser view at Fit, screenshots, and a complete hotseat match |
| High | Movement routing uses local detours and simplified shapes | Reproduce tight allied formations, corner turns, landing footprints and elevation transitions |
| High | LOS and cover are approximations | Compare selected edge cases with tabletop measurements; add geometry regressions and inspectable ray diagnostics |
| High | Current scenario control is one interpretation of the reference | Confirm on/near counts, height precedence, Down treatment and tie cases with playtest feedback |
| High | No secure identities or durable matches | Keep current testing with trusted players; address before internet hosting |
| Medium | Advanced weapon/ability effects incomplete | Prioritize by sample games, user requests and effect reuse; keep manual resolution |
| Medium | Browser-local warband editor has limited weapon slots and no native draft export | Extend and migrate in v0.16 |
| Medium | Deed visits track completed placements; fall and morale outcomes are manual | Review scoring in real matches; add explicit events only where useful |
| Medium | Many UI and library concerns share one large HTML file | Extract modules incrementally when changing relevant code; avoid wholesale rewrite without a concrete benefit |

## Release and maintenance

For each implementation, follow [AGENTS.md](../AGENTS.md), work in small verifiable changes, run the full test suite, record coverage limitations and update the relevant documentation. Keep the user informed about decisions that affect play. Update the roadmap when priorities change; version labels describe planned scope and are not promises.
