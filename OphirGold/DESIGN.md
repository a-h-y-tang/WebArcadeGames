# Ophir Gold: design

A dig-and-climb platform puzzle. A miner gathers gold for Solomon's temple from
twelve mines (1 Kings 9:28), with the rock badgers of Proverbs 30:26 after him.

## Concept

It used to be three mines that came round for ever, a little faster each time. It is
now twelve, each laid out differently and named from a verse about gold or mining,
and it can be finished. Running, climbing, digging and the badgers are the same.

The name stays: it comes from the Bible and is nobody's trademark. The code and its
save key still used an earlier working name that was too close to an old computer
game. Only the key is left, so that best scores are not lost.

There is no jumping and no fighting. The only tool is a pick that opens the brick
diagonally below. A hole is a way down, and a trap for a badger.

## Mechanics

### The mine

The grid is 24 × 14 tiles of 30 px. `MINES` (`mines.js`) holds the layouts as text.

| Char | Tile | |
|---|---|---|
| `.` | empty | |
| `#` | brick | can be dug |
| `@` | stone | cannot |
| `H` | ladder | climb it, or stand on top |
| `-` | rope | hang from it and move sideways; down lets go |
| `S` | way out | nothing at all until the gold is taken, then a ladder |
| `$` | gold | |
| `P` `G` | the miner, a badger | empty once the game starts |

| # | Mine | New |
|---|---|---|
| 1 | Ophir | The original first layout |
| 2 | Havilah | The original second |
| 3 | Parvaim | Long floors, and a gap to swing across |
| 4 | Uphaz | A drop through the middle |
| 5 | Tarshish | A sealed room: dig in, dig out |
| 6 | Sheba | Islands joined by ropes |
| 7 | Ezion-geber | Gold set in the floor itself |
| 8 | Dust of Gold | Twice the gold, four badgers |
| 9 | The Vein | Three sealed rooms |
| 10 | Rivers among the Rocks | The original third, moved later: four badgers and few ladders |
| 11 | An End to Darkness | The start is at the bottom, under stone floors |
| 12 | The House Overlaid | All of it together |

### Moving

Everybody is either at rest on a cell or on the way to the next one, and every rule
is decided on whole cells.

Somebody at `(c, r)` is **held up** by a ladder or rope there, or by brick, stone, a
ladder top or a trapped badger in the cell below. Otherwise they fall, and cannot steer
until something holds them. Ropes catch.

- **Left, right**: if held up, into any cell that is not brick or stone.
- **Up**: into a cell that has a ladder. A ladder must therefore reach the row people
  stand on.
- **Down**: into any cell that is not brick, stone or a trapped badger.

Speeds in tiles a second: run 6.2, rope 5.6, climb 5.2, fall 9.5.

### Digging

`canDig` needs brick diagonally below, an open cell beside the miner, and firm footing:
not a ladder, a rope or mid-air. There are 0.3 s between digs. After 5 s the brick
closes:

- a badger in it scrambles away, and comes back at its start after 1.5 s, once
  the miner is at least four cells off;
- the miner in it loses a life;
- somebody less than halfway into it is set back where they came from.

### Badgers

They run `3.6 + 0.12 × (mine − 1)` tiles a second, always slower than the miner, along
the shortest path (breadth-first search). If there is none, as when he is in a sealed
room, they shuffle towards him. One that falls in a hole sits there for 3.2 s and
climbs out to one side, so only one that fell in more than about a second and a half
after the dig is caught by the brick. It is harmless until it is out, and can be
walked over.

### Points

| | |
|---|---|
| Gold | 250 |
| Badger sent scrambling | 75, once for each badger in a mine |
| Mine cleared | 1500 |
| Quick work | 10 for each whole second under two minutes |

Being caught or closed in costs one of three lives. The mine starts again and the
score goes back to what it was at its start, since the gold is back too. The clock
goes on. What the last life gathered still counts.

### High scores

The top five are kept with a name in `localStorage` and shown from the menu. A score
nobody signs is kept under the last name used, also when a game is left halfway or the
page is closed.

| Key | Holds |
|---|---|
| `goldrunner-best` | Best score, from before the list; it still counts |
| `ophir-gold-scores` | `[{ name, score, mine }]`, best first |
| `ophir-gold-reached` | How many mines are open, from 1 |
| `ophir-gold-name` | Last name used |
| `ophir-gold-hidden` | `{ score, mine }` of an unfinished game while its page is hidden |

A phone may drop a hidden page without telling it. So hiding the page notes the score,
coming back forgets the note, and a note still there at the next visit goes in the list.

Everything read back is checked. If the browser refuses storage, the page keeps it in
memory until it is closed.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Run, or move along a rope | ← → or A D | ◀ ▶ |
| Climb; down lets go of a rope | ↑ ↓ or W S | ▲ ▼ |
| Dig down-left, down-right | Z X, or , . | Dig ◀, Dig ▶ |
| Pause | P | ❚❚ |

Space or Enter presses the main button of whatever card is up.

## Code

Classic scripts, so the page opens straight from disk and the tests can reach the
state. They load in this order:

| File | What it does |
|---|---|
| `mines.js` | The twelve mines |
| `scores.js` | Everything the browser remembers |
| `game.js` | Rules and state |
| `draw.js` | Draws the state, and decides nothing |
| `ui.js` | Figures, cards, input, fitting the screen, main loop |

`advance(dt)` cuts a frame into steps of at most 1/60 s for `step(dt)`. Within a step
the order is: miner, badgers, holes, being caught, the way out.

`keys` mirrors the keys that are held and nothing in the rules sets it, so a key held
through a lost life goes on working.

`fitBoard()` gives the board all the room there is. Upright, the touch buttons get a
strip along the bottom; sideways they sit on either side.

## Bugs fixed

- The README said a trapped badger could be run over. The miner fell through it.
- After a lost life a direction still held was forgotten. On a phone he stopped until
  the finger was lifted.
- Gold taken before a lost life paid again afterwards, so dying raised the score.
- One badger could be trapped again and again for points without end.
- A badger that climbed out fell straight back into the same hole, so that digging early
  worked every time.
- A badger could come back on top of the miner.
- Brick could close round somebody who had just begun to step into the hole.
- Keys stayed down after switching windows, and the game went on without the player.
- `A` pressed, then Shift, then let go, left him running.
- Browser shortcuts such as Ctrl+P also paused the game.
- A best score was lost if the page was closed before the game ended.
- With storage blocked the game did not start.
- On a phone the board was drawn at its small size and scaled up, so it was blurred.

## Testing

```
npx playwright test OphirGold/
```

| File | |
|---|---|
| `ophir-gold.spec.js` | The original rules |
| `mines.spec.js` | The mines, and the rules mended since |
| `menus.spec.js` | Keys, cards, high scores, saves, window sizes |
| `ophir-gold.touch.spec.js` | The phone |

`walkthroughs.json` holds one recorded game for each mine, as held keys and how many
steps of 1/60 s. The tests play them back against the badgers, and each must clear its
mine without losing a life. A change to a layout or a speed needs a new recording:
`node OphirGold/tests/record-walkthroughs.js [mine ...]` searches for one.

## Assumptions

- **The name is kept**, for the reason above, and the Bible setting was there already.
- **Gentler steps in speed.** Badgers gained 0.18 a level. The layouts now add
  difficulty of their own, so the step is 0.12.
- **A card between mines**, so there is time to read the verse and look at the next
  mine. Before, the next one began by itself.
- **Quick work is new.** Without it, everybody who finished the game would have about
  the same score, and a top five would mean little.
- **Play Again** starts at the mine where the game ended, with the score at zero; after
  the last mine is cleared, it starts at the first.
- **Quotations are from the King James Version**, shortened and in the public domain.
- **Two tabs at once.** Mines and the best score only ever go up. Opening a second tab
  during a game lists that game as it stands, and it is listed again when it ends.
- **As before:** badgers leave gold alone and may overlap, digging takes no time, and
  the way out is not shown until it is open.
