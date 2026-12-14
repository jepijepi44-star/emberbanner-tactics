# Emberbanner Tactics

![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jepijepi44-star/emberbanner-tactics/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jepijepi44-star/emberbanner-tactics/reward.svg)

Entry for the make.fun bounty [Make the best turn-based tactics game](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

A three-chapter tactics campaign on a 12×8 grid: hold the bridge, survive
the forest ambush, then storm the keep and bring down the Warlord. Five
hero classes — Knight, Archer, Mage, Cleric, Lancer — against six enemy
types, with terrain that matters (forest cover, hills extend range, forts
heal, one bridge over the river), a full damage forecast before you commit,
counterattacks, XP and levels carried between chapters, and an enemy AI
that hunts your medic and thinks about exposure.

## Play

Static files, no build step, no network: serve `game/` with any static
server (or run `node serve.ts`) and open it in a desktop browser.
Mouse, touch, and keyboard all work.

- Click a hero: see movement range and weapon ring
- Click a highlighted tile: move (path preview shows the route)
- Click an enemy in range: damage forecast, then confirm or back out
- End Turn button / Enter: hand over to the enemy

## Layout

- `game/index.html` + `game/src/` — the game, split by job (`board.js`
  grid/terrain, `units.js` classes, `maps.js` chapters, `ai.js` enemy
  brain, `render.js` canvas art, `input.js` controls, `audio.js`
  synthesized sound, `main.js` game flow)
- `main.ts` + `vendor/makefun-game.ts` — hands the game and screenshots in
  and writes the dossier, as the kit requires
- `screenshots/` — real renders of the game

MIT licensed.
