# ashen-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/deinjter5-creator/ashen-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/deinjter5-creator/ashen-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ashen Banner** is a complete turn-based tactics game in the browser: five
heroes, three hand-built battles, and an ash-choked valley to win back from
the Ash Warlord.

![Ashen Banner cover](screenshots/1-cover.jpg)

## How to play

Serve the game folder with any static server and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
```

Units act one at a time in **initiative order** (the turn-order rail, top
right). On a hero's activation:

- Click a **blue tile** to move (terrain costs movement points), then click a
  foe in the **red tiles** to attack — hover first to see hit chance, damage,
  lethality and the counterattack forecast.
- Press **2** (or the ability button) for the hero's signature ability:
  Shield Bash stuns, Sky Volley rains a 3×3 patch, Emberburst explodes a
  plus and sets foes burning, Mend heals and cleanses, Venom Edge poisons.
- **Space** ends the activation, **U** takes a move back, **Esc** cancels,
  **H** shows help, **M** toggles sound, **R** restarts the battle.
- Keyboard only works too: arrows/WASD move the cursor, Enter confirms.

## Tactics that matter

- **Cover**: ashwood and broken ruins cut ranged hit chance and soak damage.
- **Height**: cinder hills extend attack range by 1 and improve accuracy.
- **Ember vents** burn anyone who ends an activation standing on them.
- **Backstabs**: the rogue deals +5 when an ally stands opposite the target.
- **Status effects**: stun skips an activation; poison and burn tick each
  activation. Counterattacks punish careless melee.
- The enemy AI scores every reachable tile and target — kills, cover,
  height, hazard avoidance and focus fire on your cleric included.

## Campaign

1. **The Ford of Ash** — force the bridge against brutes, skirmishers and a hexer.
2. **Ruins of the Ninth Bell** — seven foes among ruins and ember vents.
3. **Bannerfall** — slay the Ash Warlord (52 HP) and break his guard.

Wounds mend between battles. Lose a battle and you retry it; win all three
to raise the banner.

## Structure

Static files under `game/`, no build step, no network requests, no libraries:

- `game/src/config.js` — terrain, classes, abilities, the three maps
- `game/src/board.js` — movement ranges (Dijkstra), attack bands, forecasts
- `game/src/ai.js` — enemy activation planner
- `game/src/render.js` — canvas battlefield, HUD, turn-order rail, screens
- `game/src/audio.js` — generated WebAudio sound effects (no audio files)
- `game/src/main.js` — state, initiative turn engine, input, animation

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the vendored make.fun
library. Screenshots are real renders of the game (`?shot=cover|play|deep|win`
stages deterministic mid-battle states with a fixed seed).

MIT licensed — see `LICENSE`.
