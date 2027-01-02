# Implemented rules and adjudication

Status as of v0.17.1. This is a guide to the application's current behavior, including the user's chosen house rules. It is not a replacement for an official rulebook or a claim of complete rules compliance.

## Sources and scope

The project uses the user's supplied version 1.1 reference privately. Relevant comparison sources are the [scenario page](https://trench-companion.com/compendium/scenarios/the-high-ground) and [battlekit reference](https://trench-companion.com/compendium/battlekit). Check the user's materials or current primary sources when working on a specific rule. Do not assume that an existing prototype value is canonical. Do not copy a rulebook or a full proprietary unit/weapon catalogue into the public repository.

**Automatic** means the existing code handles the ordinary case. **Partial** means simplified behavior or manual exceptions remain. **Manual** means the players adjudicate it with existing controls.

## Setup, models and turns

Guide mode explains ordinary play and groups manual exceptions. It never selects an action, spends markers, assigns initiative or changes scoring.

| Feature | Status | Current implementation |
| --- | --- | --- |
| Alternating deployment | Automatic | A deploys first. Only Confirm placement submits the local preview and passes deployment. Validated base footprints must fit in the assigned deployment zone. Near-front-line clicks snap inside; occupied front ranks slide sideways to the nearest available position. Deployment on a platform requires full support inside the zone. Preview and server derive elevation from the surface. |
| Recruitment cap | Partial | 1,000D by default; optional 700D before any placement. Costs are checked; faction composition and kit legality are manual. |
| Unit profiles | Partial | Each model instance carries its own cost, movement, dice, armour, base dimensions, kit and abilities. Inspect kit on selection. Custom profiles can be loaded before the first deployment. |
| Secret objective choice | Automatic | In the default scenario, both seats lock a priority after deployment before activating models. Public state exposes lock flags only until the final turn. Hotseat requires passing the screen privately. |
| Activation | Partial | One active model at a time; spent actions and activated flags prevent ordinary repetition; end activation explicitly. Actual initiative and activation order between the two sides are agreed manually. |
| Turn advancement | Partial | End the active model before advancing the turn. Players decide when all required activations have finished. Ordinary action flags and half-movement state reset with the next turn. |
| Down and Out | Partial | Down models lie across their base with a base-sized click target and reduced sight height; activating one stands it up with half movement for that turn. Out models cannot act and are ignored by occupancy and scoring checks. |

Standee shapes and equipment illustrations are visual aids. The measured base and profile height determine movement and sight. Sample heights are 40 mm for 32 mm bases and 100 mm for the two 60 mm Anchorites. The 25 mm models remain 36 mm tall. Neither roster currently uses a 50 mm base. A 50 mm sample would use 70 mm. Custom profiles retain their own heights.

## Dice and injury

The authoritative roll happens on the server only when the relevant player presses Roll. The prototype uses a two-kept-dice success pool with signed extra dice (keep the high or low faces according to the net modifier). Its usual success threshold is 7, with critical success starting at 12.

1. Declare an action. If the acting model has Blood, the other side chooses how many to spend as a penalty before the owner rolls. Absolute Faith skips that decision on the Priest’s ranged attacks. Aim and injury spending still follow their own stages.
2. The acting side may choose Blessing to modify a success roll. Click Roll to commit the random result. The interface shows dice and the retained faces.
3. Failed risky actions end the activation. An ordinary miss/failure does not automatically end it.
4. An eligible successful attack opens injury spending. The attacker chooses ordinary Blood spending or Bloodbath when affordable, with editable dice/total modifiers and the supported Deadly option. The defender may spend available Blessing before the injury roll.
5. A separate explicit roll resolves the injury. Ordinary injury, Blood and status changes apply automatically; Tough can convert the first otherwise-Out result to Down. More complicated effects can be resolved manually with agreed edits.

Blue numbers indicate Blessing and red numbers indicate Blood. Independent tray rolls can be named and do not spend markers. Marker pools are bounded at six. Bloodbath costs six against Ready or three against Down. [Concentrated Attack](#post-deployment-and-fireteams) also permits three against Ready. Keep the staged reservation, validation and refund behavior intact when modifying the workflow. Raw dice and detached success rolls are available for manual effects; use the model-specific normal/risky buttons for marker-aware actions.

## Movement, terrain and sight

| Feature | Status | Current implementation |
| --- | --- | --- |
| Move | Automatic / partial routing | A drag or confirmed waypoint path uses the model's remaining allowance and stops at the furthest reachable legal point if needed. Choosing a nearer spot does not force full movement. |
| Dash | Automatic | A successful risky check enables a separate movement allowance. Say It With Me has +1 die on Dash on either seat; custom models have a configurable Dash bonus. Move stays available. |
| Waypoints | Automatic | New click replaces a destination; Shift-click appends a point. Cancel/reset or retry without committing. Complex routes may need explicit waypoints. |
| Manual place | Automatic validation | Drag the selected base or click to correct its location without spending movement. Shift opens a review. A nearby legal tangent on the same surface can snap within 0.35″. The server checks the submitted footprint, board limits and elevation. |
| Friendly models | Automatic | Transit through friendly bases is permitted; final overlap is rejected. |
| Enemy engagement | Partial | Ordinary Move or Dash avoids the enemy 1-inch zone; detours consume distance. No general exhaustive pathfinding guarantee. Disengage and Charge use their own entry/exit rules. |
| Sandbags/cover | Partial | Low obstacles permit transit. A base cannot finish on a sandbag or crate. Blocking terrain must intervene in the attack line and obscure the nearby target for suggested cover; mere contact is insufficient. |
| Walls and elevation | Partial | Raised rectangles have a discrete surface height. The engine checks blocked rays near edges, supported bases and terrain prisms. Difficult ground costs double horizontal travel. |
| LOS and range | Partial | Use base-edge distance with elevation and simplified body/eye samples. Suggested cover, elevation and range modifiers are shown. Models do not block sight rays; complex silhouettes, doors, windows and overhangs are unsupported. |
| Drag preview | Automatic | Update projected position, used/remaining movement, candidate target range, LOS and cover without modifying room state. Release a clear same-level Move or Dash to commit. Shift retains the preview. Shortened routes require confirmation. |
| Fixed 3D views | Visual | Each camera shows a projection of the same state as top-down view. Cyan outline and selected profile attribution indicate a model displayed through foreground terrain. Camera overlap alone cannot change LOS or actual altitude. |

### Shared ledge house rules

Both maps use these house rules for Move, Dash and Disengage. Stop at the edge or choose an affordable crossing. Prices apply per ledge, even though every raised surface stands 3″ high. Charge keeps its separate rules.

- Safe ascent costs 6 inches; a successful risky climb costs 3 inches. A failed climb leaves the model at the approach below the ledge and ends activation.
- Safe descent costs 6 inches. A downward Climb check costs 3 inches on success and leaves the model above the edge with activation ended on failure. A successful risky jump down costs 0 inches vertically; failure places the model Down on the lower level and ends activation.
- Horizontal approach and travel after landing consume the remaining budget. An initial gap of up to 0.35″ counts as contact on a direct approach. On Move or Dash descent, an otherwise clear base that overhangs the landing may align sideways by up to 0.35″ without extra cost. Occupied landing detours remain priced. Near misses snap toward a supported edge or tangent corner.
- Move and Dash can both reach a ledge, offer an affordable crossing choice, and spend remaining distance afterward. They can also preview a proposed endpoint on top before committing to a climb. Avoid triggering climbs when the route merely skirts the wall.
- One movement sequence, including the crossing, risk roll and continued movement, is grouped for Undo. Tight landing spaces may require a different destination.

## Playtest presets

Pacific Rim (703595, 9 models, 999D) and Blood & Execute (709601, 11 models, 999D) use final equipped values. See [current roster scope](v0.18/ROSTERS.md) for manual effects. Say It With Me retains its Dash bonus on either seat. A 700D cap limits placement without pruning reserves. The War Prophet’s SMG-mounted bayonet occupies no recruitment hand. See [catalog shooting](#catalog-protections-and-shooting) for weapon selection. OP uses the player-supplied House of Wisdom list and displayed Companion 1.1 profile statistics. Provisional base and height pairs in mm are 32/40 for the Alchemists and Fāris, 60/100 for the Brazen Bull and 50/70 for the Homunculi. Confirm before placement.

The Halberd-Gun occupies both slots to offer shooting and melee with the same item. The Flame Cannon's 12″ range is a measuring aid. Resolve its area attack manually. Existing Tough, Assault and pistol shot support apply. Adjudicate weapon-specific bonus injury dice, area attacks and other unsupported rules manually. Both Homunculi list their five choices under Reference. Use the supplied final stats without reapplying upgrades.

## Catalog protections and shooting

Both maps use these rules for the matching catalog models and equipment. Legacy or edited loadouts without catalog bindings still require manual resolution. Use the Shoot selector for equipped guns and grenades, and Fight or a free strike for eligible melee weapons and pistol substitutions. Duplicate copies have independent slots. The server resolves each choice from the equipped instance.

- Aim is under Special. Quick Bursts permits two separate SMG actions with intervening actions. Gunslinger permits consecutive actions with different pistols. Automatic shots share an action and Undo checkpoint. Focused Fire locks the original enemy. Machine Gun Reload ends activation after the sequence or early stop.
- Apply [weapon traits](RULES.md#f-derived-weapon-and-battlekit-traits--do-not-rely-on-equipment-abilities-arrays) to the selected profile. Keep injury dice separate from armour. A flamethrower opens injury spending directly. Fumble redirects to the attacker. A satchel is expended on the attack roll. On a miss the opponent chooses a visible scatter landing. Blast queues individual injuries including friendly splash. Use manual injury for agreed exceptions.
- Scatter takes a clockwise bearing from board right. The server checks whole-degree directions for an initial legal landing and accepts fractional bearings in the prompt. Exceptionally narrow openings between samples can require manual adjudication.

- Memento Mori changes the first rolled Out of action injury on the War Prophet to No effect for that battle. Keep the raw result for review. Apply no ordinary injury Blood, status change, kill or scoring for that outcome. Resolve independent elements such as Fire normally. Manual injury and status edits do not spend protection. Tough cannot be added alongside it.
- Select a target with Gipsy Danger, then choose Bursts (up to three normal shots) or Full Auto (up to five Risky shots with Reload). Each shot has its own marker decisions, explicit roll and injury sequence. Subsequent targets must be within 6″ of all earlier targets. Stop shooting to finish early. A failed Risky shot ends activation immediately. Reload ends activation on stopping or after resolving the last hit, including a manual injury handoff.
- Cancelling an unrolled first shot refunds reservations and allows a fresh mode choice. Cancelling a follow-up keeps the committed shots and mode. Undo groups the volley. Modes do not change saved weapon profiles.

## Keyword resolution in v0.17.0

The [Companion keyword reference](https://trench-companion.com/compendium/comprehensive-rules/keyword) informs the elemental damage timing, Tough, Strong and Ignore Armour. The following playtest rulings take priority. All distances use base edges and elevation.

- [Ballistic Box Armour](DECISIONS.md#ruling-consolidation) uses the original Shrapnel tag before marker immunity. Its injury die reduction applies once, including through Ignore Armour. Armour and shield use the final loaded armour value once. Negate Shrapnel and Combat Helmet suppress only the additional Shrapnel Blood.
- Fear subtracts one success die from melee attacks against the bearer, including free strikes. Fear, Negate Fear and the friendly New Antioch Cleric aura within 8″ prevent that penalty. Check the aura at attack declaration and exclude Out sources.
- Artificial Life contributes −1 injury die, independent of armour, including on a Bloodbath. Tough converts the first Out injury to Down and is consumed for the rest of the game. Manual changes to status do not simulate injury rolls.
- Strong grants Negate Heavy and lets one two-handed melee weapon occupy one hand. The builder validates the two melee slots together. Shield, faction and other equipment limits remain manual.
- Catalog Heavy fire blocks Move, Dash, Charge and Retreat in either order. Active Heavy caps Charge at 6″ without rolling. Apply [equipment exemptions](EQUIPMENT.md#batch-00-equipment-rulings). Unbound legacy profiles still check Move and Dash only.
- Each model with Mastery of the Elements and a ranged profile chooses Fire, Gas or Shrapnel once at first activation. Each distinct element adds one Blood after an automatic injury roll, even on No effect, up to the cap. Matching Negate cancels that element. Combat Helmets negate Shrapnel. Resolve the extra Blood manually when choosing manual injury.
- Trample is a separate once-per-activation action against a Down enemy within 1″. A normal success opens a separate melee attack roll. A hit ignores armour and retains the Down melee die bonus and Artificial Life. Both checks allow normal marker decisions. Failure does not end activation. Undo groups the sequence.
- A Musical Instrument grants +1D to Dash for friendly models within 4″, including the bearer. Overlapping auras do not stack. Out models do not provide an aura.
- Medi-Kit grants Treat once per activation. Choose an eligible friendly within 1″ before rolling. On success or critical, remove one Blood (self allowed), stand a Down ally (self excluded), or decline. Failure ends activation. Undo covers the roll and benefit together.
- Laying On Hands is an ordinary check within 6″ including self. Remove one Blood on success or three on critical, limited to the recipient’s current Blood.
- A model with Regenerate 1 and Blood may remove one at activation start. Only removal by Regenerate triggers Blessed Stigmata. The owner decides before taking actions. Manifold Blessings and Negate Mined have no battle actions.

## Imported profiles

Use the exported model totals and signed stats. Convert armour to its magnitude. TOUGH sets Tough. Do not reapply modifiers from upgrades or injuries. Glory is informational and the ducat cap still governs deployment. Resolve keywords, campaign notes, extra weapons and equipment abilities manually unless explicitly automated elsewhere. The 32 mm base and 40 mm height defaults require review.

## Custom profiles

Templates copy the sample kit, total ducats, armour, abilities and Dash setting. Costs, armour and faction restrictions need manual review after edits. Free-text gear is descriptive. The editor supports one ranged weapon and two melee slots. Selecting Agile adds one die to Dash, Climb, Jump and Dive. Tough and Dash +1 remain separate toggles.

Custom weapon hit adjustments (−3 to +3 dice) apply once on each shot or the selected melee attack, including a free strike. Injury adjustments remain separate. A ranged weapon flagged Risky always makes its shot risky, including overrides. Failure ends activation.

An optional agreed +1 die applies only to one equipped Special action. Puppet Master stages a roll and leaves movement manual. See [support actions](#support-actions-and-pilgrim-movement) for Loudspeakers and Enforced Orthodoxy. Other names are notes. These editable modifiers are playtest options, with no new official profile values assumed.

## Combat

| Feature | Status | Current implementation |
| --- | --- | --- |
| Charge | Automatic / partial routing | Requires unused Move and a visible, reachable target. Candidate list uses the maximum charge roll and checks a route. Ground charges can use a measured corner bend to avoid climbing a platform. LOS and enemy engagement checks still apply. Roll a D6, or a D3 for Bulky. Shock Charge keeps the higher of two D6 on a normal charge. Active Heavy suppresses the bonus. A short roll advances toward the target without entering an illegal melee position. |
| Elevated charge | Partial | Supported routes allow climbing, descending and the configured diving check. A successful dive gives an extra melee die this activation; failure lands Down in melee and ends activation. On successful vertical reach, choose a clear landing on the target's level within melee distance. |
| Crowded same-level charge | Partial routing | Approach the declared target’s 1″ boundary in a straight line. If occupied, try nearby clear entry points on either side. Follow the boundary toward open base contact, paying for the approach, arc and inward movement. A legal stop within 1″ counts even without contact. Other enemies’ engagement zones remain excluded. The planner samples at 0.025″ intervals and can miss narrow gaps or routes requiring multiple bends. |
| Fight | Automatic | Separate from Charge; choose legal enemy and melee weapon. A supported second weapon uses an off-hand penalty. Defended-obstacle suggestion requires intervening terrain. |
| Disengage | Automatic / partial routing | Spends Move; can choose a short exit beyond 1 inch of every enemy. Exit paths may cross starting opponents' engagement zones without crossing bases or new enemies' zones. Opponents get sequential Free Strike or pass decisions; Down/Out prevents the movement. Free Strikes resolve before the crossing decision. Stopping short spends the action and can leave the model engaged. |
| Shoot | Partial | Suggest legal targets and ordinary long-range, elevation, cover and Down modifiers. Editable prompt and agreed override remain for exceptions. |
| Automatic weapons | Partial | Supported profiles may make multiple shots, with a restricted target group. Resolve one shot and its injury at a time; the player can stop voluntarily without requiring an override. |
| Equipment and abilities | Partial | Current profile fields cover range, shots, Assault, injury total bonus, Tough and a few named checks. The sample sacrificial blade has a +2 injury total modifier. The ability interface supports a small subset of direct effects. Other effects use manual checks, notes or edits. |

Known manual cases include unbound point-blank substitutions, extra Cleave hits, unusual armour interactions, other Bloodbath discounts, forced movement, non-catalog area attacks, terrain damage, fall injury, special faction effects and exceptions to action/weapon limits. The app is still a rules-assisted tabletop.

## Scenario scoring as implemented

High Ground house layout (v0.15.14)
- 48″ × 36″ board, 10″ deployment strips, five numbered 3″ objectives and two redoubts and four faction-neutral deployment ruins, all 3″ high. Only numbered pieces score. Independent pieces leave at least 3″ of clearance. Low sandbags and 1″ crates are traversable and only grant cover when they obscure a nearby target. The entire marked piece is the objective. Objectives cannot be removed normally.
- Control estimate counts non-Out models occupying or within 1 inch of a piece, including Down models. Occupation takes precedence over proximity, higher occupied elevation takes precedence, then compare model counts. Ties earn neither side points. This is the current interpretation used by the geometry code.
- End-of-turn score: +2 VP per owned objective. Each qualifying diving melee elimination adds +1 immediately.
- Score after five turns: +1 per eligible recorded deed and +3 for each selected priority held at the end. Two coincident priorities can award six to the same holder. Campaign victory itself adds no VP.
- Owner markers and projected VP are visible throughout play. Actual accumulated VP changes on scoring the turn or other qualifying events. Elimination or agreed declaration of flight ends play immediately. A tied normal final total is a draw.
- Deed checkboxes let players record exceptional outcomes; qualifying combat and completed-placement visits have automatic tracking. The visit tracker does not inspect every intermediate path point. Manual corrections are available and included in Undo.
- Infiltrator exceptions, initiative, morale consequences, and fall-caused deed resolution remain manual.

Five Heights retains its manual scoring panel and the sheer-wall house rules.

## Synchronization and takebacks

In A/B play, the rolling seat controls the roll, including independent tray rolls. The other seat sees a read-only preview of committed settings. Injury effects are applied immediately. Both screens hold the result until the roller clicks Close or the background. Shared/hotseat can act for either seat. Closing advances the room revision without adding an undo checkpoint. Agreed undo can still restore the entire attack.

A/B opponents accept or decline an Undo request. Shared/hotseat can confirm locally. One checkpoint covers a full logical action, including intervening dice and decisions. Undo restores the prior game state and private selections while increasing the room revision. Up to 100 checkpoints are held per live room. Takebacks after a secret reveal cannot erase what players already saw.

## Change discipline

When implementing a new mechanic, distinguish the user's house rule, default scenario exception, general engine behavior and any manual fallback. Add deterministic tests for the ordinary case, failure, relevant modifiers and undo. Update this document to describe the verified new behavior. Open fidelity questions should be recorded in [ROADMAP.md](ROADMAP.md); this document should not silently turn guesses into rules.

## Manual catalog rosters

The two scoped variants use the [equipment checks](EQUIPMENT.md) for hand capacity, equipment counts, integrated kit, variant limits and named exceptions. The variant supplies its armoury by default. The builder adds recruitment, purchased copies and upgrades and exempts included copies. Recognized loadouts may deploy despite advisory restrictions. Check unusual combinations, campaign prerequisites, manual gear hand usage and cross-variant prices with the opponent. Unknown IDs require an entry first. Manual items carry names and prices without executable rules. Trench Mole costs 10D per Red Brigade Yeoman with an advisory maximum of two. Resolve Infiltrator manually. Reserves may exceed the cap when at least one unit fits. Actual placements still enforce the cap.

The primary selector sets the default weapon. Other resolved profiles remain selectable in battle. Manual library items still require adjudication.

## Support actions and Pilgrim movement

- [Hold Your Fire!](https://trench-companion.com/compendium/comprehensive-rules/model) ends the Lieutenant’s activation without a roll. The opponent must activate the selected visible, unactivated enemy. Its owner can include an available Fireteam partner. The order survives reconnect and can be undone.
- God is With Us! grants one Blessing on a successful Risky roll to the Cleric or a friendly within 6″, up to six. The 8″ Onward aura and 4″ Fanfare use base edges and apply once even with overlapping sources.
- [Saint Methodius](https://trench-companion.com/compendium/warbands/trench-pilgrims/war-pilgrimage-of-saint-methodius) support uses the current terrain planner. On Loudspeakers success the owner can decline or advance each friendly in the initial 8″ group up to 3″. The server compares routes toward the nearest visible enemy at the start of each move. Entering engagement counts as charging. With no visible enemy, choose a destination. A successful Enforced Orthodoxy stands all Down allies within 8″ without charging movement.
- A friendly Castigator anywhere on the field, including Down, frees Pilgrims from Dash direction. When the last one goes Out, non-Elite Pilgrims choose a route toward a visible enemy if possible. Only Saint Methodius Shrines have the inherent Shrine exemption. The planner samples possible routes and may miss a narrow gap or a path around two corners. Ordinary Move allows manual waypoints. Automatic charges and forced moves use the routes the planner finds. Dangerous terrain effects outside the current map system need manual resolution.
- Whip of God uses Fight and a legal melee weapon against an ally within 1″. Choose the optional −1 die during injury spending. Pacific Rim’s current Castigator has no melee weapon. Each friendly taken Out by Whip banks one die. The shared dice tray still supports manual checks between activations. The roll adds the bank and at most one standing Leader die, then clears that side’s bank. Cancelling preserves it. Players apply the consequences.

## Start-of-turn morale

After setup and secret priorities, then at the start of each subsequent turn, the server compares each side’s Ready count with the [morale threshold](DECISIONS.md#setup-and-joint-activation). Only models deployed at battle start set the threshold. At full deployment, Pacific Rim checks at four or fewer Ready models and Blood & Execute at five or fewer. If both sides qualify, A rolls first, then B. Required checks block activation until resolved. Undo restores the turn and banked dice together.

## Post-deployment and Fireteams

- After deployment, resolve dog ownership and the optional extra Loyal Hound pair. Each New Antioch owner can then lock up to two disjoint pairs from the remaining deployed models or finish early. Each Red Brigade owner allocates one Blood per full 200D deployed, giving everyone eligible one before assigning seconds. At 999D this is four. Setup precedes secret priorities and play. Reconnecting to the same running room resumes the current choice. Each allocation and pairing can be undone.
- Choose normal activation to act alone or **Activate with** to act together. Switch between teammates between actions. Ending either activation, including a failed Risky action, ends both. Pair membership lasts for the battle.
- Concentrated Attack records successful hits by attacker and enemy during that joint activation. Each subsequent hit by the other teammate on that enemy qualifies for the three-marker Bloodbath price. Spending remains optional and does not clear eligibility. Ending the activation clears hit history.
- No Retreat blocks voluntary disengagement for Red Brigade. Forced displacement retains the usual checks and free strikes.

## Deployment and terrain actions

- A Shovel grants Dug In on initial deployment at ground level outside terrain footprints. It remains a two-handed melee option. Fortify is a separate Risky action that grants Cover on success. Both sources persist through turns until departure, even if the model later returns. Terrain and ability Cover impose one penalty together. Ignore Cover still applies and blocked LOS stays blocked.
- Battlefield Demolition exempts one Satchel Charge from Heavy movement restrictions. Assault Drill exempts one Heavy melee weapon. Neither raises the equipment limit. Neither current Yeoman has bought Trench Mole, so normal deployment applies.
- Ropes and Pitons adds one die to Risky Climb checks, including checked descent. The Nun’s Agile adds one die to Risky Climb, Jump, Diving Charge and Dash checks. The lookout ladder still costs 3″ without a check. The dog’s Agile excludes Diving Charge.
- Advanced Design is optional at Dash declaration. Its two extra dice stack with friendly Fanfare. Apply one Blood at the end of the Dash, including failure or skipped movement. Cancellation before rolling costs nothing. Undo includes the full movement and cost.
- [Piston Legs](https://trench-companion.com/compendium/battlekit) grant one weaponless Grind To Dust attack per activation. Choose a visible Down enemy within 1″ on a base no larger than 32 mm. This action remains available after both weapon attacks if the activation continues.

## Current roster effects

- Polearm Block applies automatically on each melee roll against the charged bearer through turn end. A pistol substitution is ranged.
- The Bell uses the off-hand penalty against the Communicant’s Melee once. On a hit the attacker drags the defender along a route of up to D3″ instead of rolling injury. Confirm the preview to apply ordinary terrain costs without spending the defender’s Move. Leaving combat triggers free strikes. At each Risky crossing the defender rolls. On success the Bell owner can drag again with the remaining inches or choose Stop here. Failure stops the defender, leaves the attacker active and applies Down on a failed jump. Strength Through Pain applies to Fight.
- Grenade Harness tracks proximity and measures borrowed throws from the shooter. The first two qualifying dog deeds across the warband earn double Glory without adding VP.
- Machine Armour uses the equipped armour value once, Steadfast and a D3 charge bonus. A critical Sniper Rifle hit ignores armour. Molotov throws use the reusable 6″ profile.
- Prisoners get one extra die on Risky Dash and lose one die for unarmed melee in addition to their printed Melee. See [manual exceptions](RULES.md#current-roster-additions).

## Relic Hunt (player-designed scenario)

- Select Relic Hunt before deployment (or use a fresh room named `relic-…`). The board is 48″ × 48″ with full-width 12″ left/right deployment zones. Six relics occupy the supplied map's red marker positions; the northern centre relic (5) is at −3″ in the depression. Remove relics 1 and 2 after turn 1 and relics 3 and 4 after turn 2. Central relics 5 and 6 remain through turn 5. Pair 1–2 runs northwest to southeast and pair 3–4 northeast to southwest. Undo restores removed relics.
- Terrain uses digitized polygon footprints, 2″/5″ hills, 6″ climbable roofs, 13″ non-climbable structures, 1.5″ solid cover, elevated narrow bridge decks, and roofless enterable rooms with wall/window collision. The rectangular High Ground terrain and original geometry remain unchanged. Relic Hunt alone allows a circular base to overhang an elevated edge up to its radius (centre must remain on its supporting surface). Ground and recessed bases require support. Door openings are at least 2.55″, with the southern chapel's two openings widened to 3.8″ for 60 mm bases to turn around the original pillars.
- During a Ready model's activation, a relic within 1″ of the base (to the marker centre, with vertical distance and line of sight included) can be attempted with the existing non-Risky Success Roll. Success (7+) awards 1 VP in turns 1–3 and 2 VP in turns 4–5. Each relic has a single global successful claim per turn. A failed attempt earns no VP and leaves the relic available; the same model cannot repeatedly attempt that relic in one activation. Both claim and score are part of the ordinary undo checkpoint. Turn 5 results end the match, resolved by total VP.
- Existing manual VP corrections are available. Scenario-specific failure/retry limits, five turns, marker-centre measurement, and treating 1.5″ cover as solid are prototype decisions; do not treat these as published rules.
- Current rendering is height-projected polygon terrain with layered material patterns, not full 3D meshes. The existing single-surface movement engine does not support walking below an elevated bridge at the same x/y coordinate or traversing a separately stacked floor. Windows allow sight where unobstructed; doors permit entry. Some narrow disconnected terrain gaps from the source plan cannot accommodate every base; verify map lanes in actual play.
