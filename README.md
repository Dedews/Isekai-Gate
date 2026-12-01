# ISEKAI GATE

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Dedews/Isekai-Gate/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Dedews/Isekai-Gate/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**ISEKAI GATE - the gate that changes the world every night: survive 5 nights in Desa Arunika, descend 25 floors of the Ancient Ruins, and return home through the Return Portal before dawn of day 6.**

![Desa Arunika by day](screenshots/1-desa-siang.png)

A 2D top-down survival RPG in one HTML canvas. Every night the gate changes the world: monsters
pour out of it, the village is raided, and the only way home is down through the ruins behind it.

## Play

```bash
node serve.ts        # then open http://localhost:8080
```

No build step, no dependencies: vanilla ES modules, canvas 2D art drawn in code, and WebAudio
sound effects. A run autosaves to `localStorage` between days.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrows | move |
| Mouse | aim, left click to attack / gather / interact |
| `E` | interact (shops, beds, stairs, portal) |
| `Space` | dash (brief invulnerability, costs stamina) |
| `Shift` | sprint |
| `I` / `C` / `M` | inventory / craft / map |
| `P` / `Esc` | pause, settings, help |

## The run

- **5 nights, 150 s per day** (90 s day / 60 s night), 750 s until dawn of day 6.
- **Six needs** — health, hunger, thirst, stamina, warmth, rest — plus races with different
  bonuses, five gear rarity tiers, and a `dmg * 100 / (DEF + 100)` damage model.
- **Economy** with gold/silver/bronze (1 G = 100 S = 100 B), four village services, guild quests,
  and a craftable workbench for keys, torches, potions and buildings.
- **25 dungeon floors**, a key tier per band of floors (wooden, iron, silver, gold, crystal,
  shadow, gate), chests and return runes. The dungeon clock is frozen, so the descent always fits
  inside the deadline; the gate charges 1/5 per survived night and the Return Portal opens only at
  5/5 with the Ogre King dead.

| Title | Dungeon | Night 5 |
| --- | --- | --- |
| ![Title](screenshots/2-title.png) | ![Ruins](screenshots/3-dungeon.png) | ![Ogre King](screenshots/4-malam-boss.png) |

## Hand-in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # copies game/ + screenshots/, writes out/dossier.json
```

`tools/playtest.mjs` drives a real Chrome over the DevTools protocol and asserts the rules end to
end (29 checks); `tools/snapshot.mjs` captures the screenshots above.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

MIT licensed.
