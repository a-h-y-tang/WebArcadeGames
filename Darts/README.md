# Jonathan's Arrows

*"And I will shoot three arrows on the side thereof, as though I shot at a mark."* — 1 Samuel 20:20

Shoot at the target, three arrows to a turn, and bring the count down to exactly
nothing. The rules are those of darts 501; the twelve fields follow the friendship
of Jonathan and David.

![Jonathan's Arrows](screenshot.png)

## How to play

A line sweeps across the target. Press once to set it; a second line comes down.
Press again, and the arrow flies to where the two cross.

| | Keyboard and mouse | Phone |
|---|---|---|
| Set the line, then shoot | `Space`, or click the target | Tap the target, or the big button |
| Pause | `Esc` | Menu |

- Each arrow takes its number off the count. The thin inner ring counts treble, the
  outer ring double, the middle 25 and the bullseye 50.
- The last arrow must bring the count to exactly nothing **on a double or the
  bullseye**.
- Going past nothing, or to one, or to nothing without a double, is a **bust**: the
  count goes back to where the turn began.
- The gold outline is a suggestion, always on a shortest way to finish.

## A run

**Set out** goes through the twelve fields with three quivers. A finished field is
worth 100 points and 10 for each arrow left. An empty quiver starts the field again
with the next one; when the third is empty the run is over.

The best five runs are kept with the names you give them, under **High scores** on
the title screen. **Fields** starts a run from any field you have reached.

**Classic 501** is the plain game: no wind, no stone, as many arrows as you need.
Your fewest arrows are remembered.

## Fields

| # | Field | Count | Arrows | | |
|---|---|---|---|---|---|
| 1 | The Pass of Michmash | 61 | 12 | | 1 Samuel 14:6 |
| 2 | Honey in the Wood | 81 | 12 | | 1 Samuel 14:27 |
| 3 | The Covenant | 101 | 12 | Wind | 1 Samuel 18:3 |
| 4 | A Good Word | 121 | 12 | Wind | 1 Samuel 19:4 |
| 5 | The New Moon | 141 | 12 | Farther off | 1 Samuel 20:4 |
| 6 | The Stone Ezel | 121 | 12 | Stone | 1 Samuel 20:20 |
| 7 | The Arrow Beyond | 161 | 18 | Farther off, wind | 1 Samuel 20:37 |
| 8 | The Cave of Adullam | 181 | 15 | Stone | Psalm 57:1 |
| 9 | The Wood of Ziph | 201 | 18 | Wind, stone | 1 Samuel 23:16 |
| 10 | The Rocks of En-gedi | 241 | 24 | Farther off, stone | Psalm 18:2 |
| 11 | The Song of the Bow | 301 | 27 | Farther off, wind | 2 Samuel 1:23 |
| 12 | The King's Table | 501 | 42 | Farther off, wind, stone | 2 Samuel 9:7 |

Verses are from the King James Version.

## Running it

Open `index.html` in any browser. To run the tests, from the repository root:

```powershell
npx playwright test Darts/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
