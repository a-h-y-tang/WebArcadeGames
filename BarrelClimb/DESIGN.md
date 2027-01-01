# Barrel Climb: design

A floor-and-ladder climbing game. A watchman runs, jumps and climbs up twelve
towers of the Bible to the trumpet at the top (Ezekiel 33:3), while barrels of
meal that have broken loose from the store roll down at him.

## Concept

It used to be one scaffold, climbed for ever, a little faster each time. It is now
twelve towers, each laid out differently and each with the verse it comes from, and
it can be finished. The rules, the controls and the points are the same.

The name stays: it describes the game and is nobody's trademark. The old picture did
not stay. A climber in a red cap and blue trousers, on pink girders with cyan
ladders, was too close to a famous arcade game. He is now a watchman in a robe, in a
tower of stone and timber.

## Mechanics

### The tower

The board is 600×480 with five floors, 90 px apart. `TOWERS` (`towers.js`) gives each
floor as a list of solid `[from, to]` stretches, so a floor can stop short of a wall
or have holes in it. Ladders join a floor to the next one up. `hatch` is where the
barrels come out, `goal` where the trumpet hangs and `start` where he begins.

| # | Tower | New |
|---|---|---|
| 1 | Tower in the Vineyard | The original layout |
| 2 | Tower of Edar | A choice of ladders |
| 3 | Asa's Tower | The other way round |
| 4 | Tower in Jezreel | A hole to jump |
| 5 | Tower in the Desert | Two holes |
| 6 | Tower at the Corner Gate | A shaft that barrels fall down |
| 7 | Tower in the Forest | Two ladders from every floor |
| 8 | Tower of the Furnaces | Two holes in one floor |
| 9 | Tower of Meah | The store is in the middle: barrels go both ways |
| 10 | Tower of Hananeel | Shafts on both sides |
| 11 | The Watchtower | A hole in every upper floor but the top |
| 12 | The Strong Tower | All of it together |

### The watchman

- He runs at 160 px/s. A jump rises about 52 px, enough for a barrel and not for a
  floor, and carries him about 87 px. Holes are at most 50 px wide.
- Floors are one-way: he rises through them and lands only when falling. Walking off
  an edge or into a hole drops him a floor and does not hurt.
- Up or down within 14 px of a ladder takes hold of it. Left and right do nothing
  while he climbs.

### Barrels

- A barrel is rolling, falling or on a ladder. It turns round whenever it comes down
  to another floor.
- Rolling over the top of a ladder, it goes down it four times in ten.
- At a wall it bounces back; at ground level it rolls out of the door.
- A store in the middle sends them right and left by turns.
- The lamp over the store flares half a second before one comes out.

| | |
|---|---|
| Speed | `150 + 9 × (tower − 1)` px/s |
| Time between barrels | `2.4 − 0.09 × (tower − 1)` s |

### Points

- **100** for each barrel that passes under him in a jump, paid when he lands.
- The **bonus** starts at 5000 and loses 100 a second. The trumpet pays what is left.
  Once it is gone, barrels pay nothing either, so waiting is never worth it.
- Being hit costs one of three lives and starts the tower again with a full bonus.

### High scores

The top five are kept with a name in `localStorage` and shown from the menu. A score
nobody signs is kept under the last name used, also when a game is left halfway or
the page is closed.

| Key | Holds |
|---|---|
| `barrel-climb-best` | Best score, from before the list; it still counts |
| `barrel-climb-scores` | `[{ name, score, tower }]`, best first |
| `barrel-climb-reached` | How many towers are open, from 1 |
| `barrel-climb-name` | Last name used |
| `barrel-climb-hidden` | `{ score, tower }` of an unfinished game while its page is hidden |

A phone may drop a hidden page without telling it. So hiding the page notes the score,
coming back forgets the note, and a note still there at the next visit goes in the list.

Everything read back is checked. If the browser refuses storage, the page keeps it
in memory until it is closed.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Run | ← → or A D | ◀ ▶ |
| Climb | ↑ ↓ or W S | ▲ ▼ |
| Jump | Space | Jump |
| Pause | P | ❚❚ |

Space or Enter presses the main button of whatever card is up.

## Code

Classic scripts, so the page opens straight from disk and the tests can reach the
state. They load in this order:

| File | What it does |
|---|---|
| `towers.js` | The twelve towers |
| `scores.js` | Everything the browser remembers |
| `game.js` | Rules and state |
| `draw.js` | Draws the state, and decides nothing |
| `ui.js` | Figures, cards, input, fitting the screen, main loop |

`advance(dt)` cuts a frame into steps of at most 1/60 s for `step(dt)`, so a jump is
the same height on any screen. Within a step the order is: watchman, barrels, hits,
hurdles, trumpet, bonus, next barrel. A hit therefore always comes before any points.

`player.dir` and `player.climbDir` mirror the keys that are held and nothing else sets
them, so a key held through a lost life goes on working.

`fitBoard()` gives the board all the room there is. Upright, the touch buttons get a
strip along the bottom; sideways they sit on either side.

## Bugs fixed

- A barrel that took a ladder kept its direction and rolled out through the wall.
- The 100 points were paid as soon as he was above a barrel, even if it then hit him,
  or never passed under him.
- Standing still and hopping scored for ever, bonus or not.
- After a lost life, or a new level, a direction still held was forgotten. On a phone
  he stopped until the finger was lifted.
- Holding Space when the last life went started a new game before the score was seen.
- Keys stayed down after switching windows, and the game went on without the player.
- `A` pressed, then Shift, then let go, left him running.
- A best score was lost if the page was closed before the game ended.
- With storage blocked the game did not start.

## Testing

```
npx playwright test BarrelClimb/
```

`barrel-climb.spec.js` holds the original rules, `towers.spec.js` everything since and
`barrel-climb.touch.spec.js` the phone. `careful-climber.js` climbs every tower: it
sees only the barrels on the board, reckons that each may or may not take any ladder,
and does not know when the next one comes.

## Assumptions

- **The name is kept**, as it infringes on nothing. The look is changed for the reason
  above, and the Bible setting comes from `CLAUDE.md`.
- **Gentler steps in speed.** Barrels gained 18 px/s a level without end. The layouts
  now add difficulty of their own, so the step is 9.
- **A card between towers**, so there is time to read the verse and look at the next
  tower. Before, the next level began at once.
- **Play Again** starts at the tower where the game ended, with the score at zero.
- **Quotations are from the King James Version**, shortened and in the public domain.
- **Two tabs at once.** Towers and the best score only ever go up. Opening a second tab
  during a game lists that game as it stands, and it is listed again when it ends.
- **No hammer and flat floors**, as before.
