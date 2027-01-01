# Twelve Baskets: design

## Concept

Roll five dice up to three times, then choose the one row of the card to write them in.
Every row is used once, so the game is deciding where a middling roll does least harm.

These are the rules of an old folk dice game, best known under a name that is a registered
trademark of Hasbro. This game used that name until now. It is now named after John 6:
five loaves for the five dice, twelve baskets for the twelve places, two fishes for the
bonus, and "gather up the fragments that remain" for the row that takes any dice. The
folder is still `Yahtzee/` so that links keep working.

There are no stakes of any kind, and the row names borrowed from poker have gone.

## Mechanics

The rules and scores are unchanged from the first version; README.md has the table.

- **A turn**: up to three rolls, holding any dice between them, then one row is written.
- **Twelve places**, each with some of the rows and a goal. There is a turn for each row.
  The goal is judged when the last row is written, and points past it still count.
- **Three tries** for the run. Falling short uses one and starts the place again.
- **Two Fishes** is on the card only where all six face rows are; otherwise 63 is out of reach.
- **One full card** is the first version of the game, whole.
- **A 0 needs a second press** if some other open row would score. A touch in the wrong
  place would otherwise spoil a card.

### How hard it is

`tests/player.js` plays each place as a careful player who goes for the most points this
turn and plans no further. It wins the first place about 97 times in 100, and the last,
the hardest, about 67.

## Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Roll | Space, Enter, R or the button | the button |
| Hold a die | 1 to 5, or click it | tap it |
| Write in a row | arrows and Enter, or click it | tap it |
| Menu | M, Esc or the button | the button |

## Code

Plain scripts that share one scope, loaded in this order:

| File | Holds |
|---|---|
| `rules.js` | the rows, what dice are worth in them, the total of a card |
| `places.js` | the twelve places and the full card |
| `scores.js` | local storage: top fives, name, place reached, the saved run |
| `game.js` | the run under way and everything that changes it |
| `draw.js` | the scene on the canvas |
| `ui.js` | dice, card, menus and keys |

`run` is the whole state of play and is plain JSON, saved after every change. So closing
the page cannot take back a roll. Tests replace `rollDice` to choose the throws, and `pace`
to remove the pauses.

The dice and rows are real buttons, so they work with a screen reader and the Tab key. The
canvas is only the scene: a basket fills as the place goes on. The layout is CSS alone. A
short, wide window puts the card beside the dice; a small upright one leaves the scene out.

### Local storage

| Key | Holds |
|---|---|
| `baskets-scores` | top five runs: `{ id, name, value, place }` |
| `baskets-card` | top five full cards |
| `baskets-name` | the last name signed |
| `baskets-reached` | the last place that may be started from |
| `baskets-run` | the run under way |
| `yahtzee-best` | read once: the old best becomes the first full card entry |

A run has an id from the start, so one open in two tabs is listed once. Its score is stored
the moment it ends, under the last name used. Signing only changes
the name, so closing the page loses nothing. Everything read back is checked. If the
browser refuses storage, memory is used until the page closes.

## Bugs found in the first version

- Before the first roll the dice showed five 1s, which looks like the best roll there is.
- Rolling with all five dice held used up a roll and changed nothing.
- The last row written was never drawn, so the finished card still showed a blue guess.
- A double press on Roll used up two rolls.
- Space on a focused button rolled the dice instead of pressing it.
- `Ctrl+1` and the like were treated as holding a die.
- Rows could only be written with a mouse or a finger, and a screen reader could not read
  the dice.
- On a phone the page was shrunk to fit, which made the rows too small to touch safely.
- Closing the page lost the game.

## Assumptions

- "More levels" means places with goals, leaving the rules of the dice alone.
- The original game must stay playable without winning anything first, so the full card is
  on the menu from the start, with its own top five.
- As before, a second five alike earns nothing extra, and five alike is not three and two.
- Starting from a later place starts with no points, and a place that is lost adds none.
- The old best had no name, so it is listed as "Friend".
- The scene is the same green grass at every place: it is where the baskets stand.
- `game-browser/e2e/catalogue.spec.ts` finds a game by name or folder, so its list need not
  change when a game is renamed.
