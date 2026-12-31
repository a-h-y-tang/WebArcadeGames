# Founded upon a Rock: design

## Concept

A digging game on one screen. The player tunnels through solid earth, clears it of moles
with a pair of bellows or with falling rocks, and so makes the ground ready for the house
of Luke 6:48. The house stands on the surface and gains a part with every ground cleared.
On the last the rain comes down, as in Matthew 7:25, and the house stands.

It was first made here under the name of a trademarked arcade game. The name, story and
pictures are new. The rules are the same.

## Files

| File | What |
|---|---|
| `grounds.js` | the twelve maps, their verses and their pace |
| `scores.js` | everything the browser remembers |
| `game.js` | the rules; no drawing and no page |
| `draw.js` | the picture; changes none of the rules |
| `ui.js` | figures, menus, input, fitting the screen, main loop |
| `tests/rules.spec.js` | digging, bellows, moles, rocks, lives |
| `tests/grounds.spec.js` | the maps, and that each can be cleared |
| `tests/journey.spec.js` | menus, pausing, scores, keyboard, mouse, window sizes |
| `tests/founded-upon-a-rock.touch.spec.js` | the game on a phone |

## Mechanics

**World.** 13 columns by 15 rows of cells, each earth or open. Row 0 is the surface.
Everything moves a whole cell at a time, and the picture glides after it. Time goes in
ticks of 10 ms, and nothing is left to chance, so the same play gives the same game.

**Digging.** One cell every 110 ms while a direction is held. A press during a step is
kept for the next one. A rock or the edge only turns the digger to face it.

**Moles** take the shortest way by tunnel. One with no way waits for the ground's
`patience`, then goes one cell through earth by the shortest way round the rocks, and
leaves no tunnel. A mole in the digger's cell costs a life.

**Bellows** reach three cells of open tunnel and stop at the first mole. The fourth puff
floats it away. A puffed mole keeps still, and loses a puff for every 600 ms left alone.
Holding the key puffs every 220 ms.

**Rocks** stay while there is earth below. With that gone they shake for 500 ms, fall a
cell every 90 ms, and break where they stop.

**A life lost** stops everything for 1.1 seconds. Then the digger is on the surface and
the moles are in their holes. Tunnels stay, and moles already gone stay gone.

**States.** `idle`, `running`, `paused`, `cleared` (the card between grounds) and `over`,
with `won` for the last ground. `caught` counts down the moment after a life is lost.

## Controls

See [README.md](README.md). On the board, a drag of 20 pixels digs that way until the
finger lifts, and can turn without lifting. A tap puffs.

## Levels

| Ground | 1 | 2–3 | 4 | 5–6 | 7–8 | 9–11 | 12 |
|---|---|---|---|---|---|---|---|
| Moles | 2 | 3 | 4 | 5 | 6 | 7 | 8 |

From ground to ground a mole's step shortens from 340 to 290 ms, and its patience from
2.2 to 1.8 seconds. A digger always outruns a mole.

A test plays every ground with a computer player that acts four times a second and looks
three quarters of a second ahead. It clears all twelve. A simpler player, which does not
look ahead, clears most of the first six grounds and often loses from the seventh on.
**No person's play was measured.**

## Saved in the browser

| Key | What |
|---|---|
| `digdug-scores` | the top five: name, score, ground |
| `digdug-reached` | the furthest ground open |
| `digdug-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed. The first
version's `digdug-best` came from an endless game, so it cannot join the list. It is left
where it is and not shown.

## Bugs fixed

- A rock fell 90 ms after it was undermined, and a step took 110, so a player walking
  under one at the game's own pace was always crushed.
- The keyboard's repeats each dug a cell and gave a puff, so the speed of both depended
  on the player's keyboard settings.
- Of two directions held, up always won. Now it is the later.
- A rock landing on two moles in one cell removed only one.
- A shut-in mole could shuffle behind a rock for ever. Now it goes round.
- Leaving the window left the game running.
- An arrow key restarted a lost game at once, so the result could go unread. Presses in
  the first half second after play stops are ignored.
- The board did not fit a phone held sideways.
- The next level began without a word. There is a card between them now.

## Assumptions

- The folder and the catalogue id stay `DigDug` and `dig-dug`, so links go on working.
- Twelve drawn grounds replace the endless random ones, so that each could be checked.
- Moles, bellows and falling rocks are the game's own. The parable has none of them.
- The verses are about the rock in many senses. They sit beside the play and do not
  explain it.
- A rock that takes the last mole and the digger at once counts as a win.
- Lost, a ground is tried again with a score of 0. A game may start at any ground
  reached, so the score list shows the ground.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- No sound, like the other games here.
