# Handfuls of Purpose: design

## Concept

A dice game about knowing when to stop. Roll six dice, keep the ones that score, then
either roll the rest for more or carry what you have home. Roll nothing that scores and
the day's load is lost.

The dice rules are those of a folk game usually sold as Farkle. This game used that name
until PlayMonster's registered trademark for it was noticed (US Reg. 4137725), so the game
is now named after Ruth 2:16: "And let fall also some of the handfuls of purpose for her".
Ruth gathers in the fields of Bethlehem, a day at a time. The folder is still `Farkle/` so
that links keep working.

There are no stakes of any kind. The words that sounded like a casino ("bank", "hot dice",
"push your luck") and the green felt have gone.

## Mechanics

The scores are unchanged from the first version; README.md has the table.

- **A day** is one turn. Roll, pick scoring dice, then roll the others or carry.
- **All six dice kept**: roll all six again, and the load goes on growing.
- **An empty throw** loses the load. The dice stay on show until you go on.
- **Twelve fields**, each with a goal, a number of days and sometimes a smallest load.
  Winning one scores the points carried home and 200 for each day left.
- **Three tries** for the run. Running out of days uses one and starts the field again.
- The smallest load does not apply to one that reaches the goal.
- On the last day a load that would not reach the goal cannot be carried, because that
  could only lose.
- **Race to 10,000** is the first version of the game, whole: no limit on days, and the
  fewest days wins.

### How hard it is

`tests/rules.spec.js` plays each field 1,500 times as an ordinary player, who picks
everything that scores and stops sooner with fewer dice left. That player gathers about
530 points a day, wins the first field nearly always and the last about six times in ten,
and with three tries gathers all twelve in rather more than one run in three.

## Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Roll, or go on to the next day | Space, R or the button | the button |
| Pick a die or put it back | 1 to 6, or click it | tap it |
| Pick every scoring die | A or the button | the button |
| Carry home | C, B or the button | the button |
| Menu | M, Esc or the button | the button |

Rolling or carrying first keeps the dice that are picked. The first version needed a
separate Set Aside press between the two, with no decision in it.

## Code

Plain scripts that share one scope, loaded in this order:

| File | Holds |
|---|---|
| `rules.js` | scoring, which dice can score, the chance of an empty throw |
| `fields.js` | the twelve fields and the race |
| `scores.js` | local storage: top fives, name, field reached, the saved run |
| `game.js` | the run under way and everything that changes it |
| `draw.js` | the scene on the canvas |
| `ui.js` | dice, buttons, menus and keys |

`run` is the whole state of play and is plain JSON, saved after every change. So closing
the page cannot take back a throw. `marks` holds 0 for a free die, 1 for a picked one
and 2 for one kept from an earlier throw. Tests replace `rollDice` to choose the throws,
and `pace` to remove the pauses.

The dice are real buttons, so they work with a screen reader and the Tab key. The canvas
is only the scene: the sun crosses the sky with the days, and twelve sheaves fill up
toward the goal. The layout is CSS alone; a short, wide window gets two columns.

### Local storage

| Key | Holds |
|---|---|
| `handfuls-scores` | top five runs: `{ id, name, value, field }`, `value` in points |
| `handfuls-race` | top five races, `value` in days |
| `handfuls-name` | the last name signed |
| `handfuls-reached` | the last field that may be started from |
| `handfuls-run` | the run under way |
| `farkle-best` | read once: the old best becomes the first race entry |

A score is stored the moment a run ends, under the last name used. Signing only changes
the name, so closing the page loses nothing. Everything read back is checked. If the
browser refuses storage, memory is used until the page closes.

## Bugs found in the first version

- An empty throw was wiped before it was drawn, so the turn just vanished.
- Space on a focused button, such as Bank, rolled the dice instead of pressing it.
- Holding a key down repeated it, and `Ctrl+R` rolled the dice instead of reloading.
- On a phone the six dice shrank to about 44 pixels with a gap of 8.
- Nothing could be read by a screen reader: the dice were only pixels.
- Closing the page lost the game.

## Assumptions

- "More levels" means fields with goals, leaving the dice rules alone.
- The original game must stay playable without winning anything first, so the race is on
  the menu from the start, with its own top five. Days and points cannot share a list.
- Starting from a later field starts with no points.
- The old best had no name, so it is listed as "Friend".
- Four 1s score 1,000, the same as three, as before. Keeping three of them and rolling
  the fourth is the better choice, and finding that out is part of the game.
