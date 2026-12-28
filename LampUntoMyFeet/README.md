# Lamp unto My Feet

*"Thy word is a lamp unto my feet, and a light unto my path."* — Psalm 119:105

Turn the mirrors so that one light reaches every clay lamp on the board, and
stays out of the dark pits.

![Lamp unto My Feet](screenshot.png)

## How to play

The great lamp shines a single ray. Mirrors bend it, splitters (dashed blue) part
it in two, walls stop it and pits swallow it. A board is solved when every lamp is
lit at once and no light falls into a pit. Amber mirrors are fixed.

| | Keyboard and mouse | Phone |
|---|---|---|
| Turn a mirror | Click it, or arrow keys and Space | Tap it |
| Hint | `H` | Hint |
| Reset the board | `R` | Reset |
| Next board, once solved | `N` or Enter | Next board |
| Menu | `Esc` | Menu |

## A journey

**Set out** walks through all sixteen boards for a score. Each board is worth 100
points, less 10 for every turn over **par** (the fewest that can solve it) and 20
for every hint, but never under 10. Reset puts the mirrors back, but the turns
stay counted.

The best five journeys are kept with the names you give them, under **High
scores** on the title screen. Equal points go to the quicker journey. A journey is
saved as you play: close the page and continue later, or end it early and keep the
points you have.

**Boards** plays any board you have reached by itself, without a score, as often
as you like.

## Boards

| # | Name | Par | |
|---|---|---|---|
| 1 | A Lamp to My Feet | 1 | Psalm 119:105 |
| 2 | Turn Again | 2 | Psalm 80:3 |
| 3 | The Narrow Way | 2 | Matthew 7:14 |
| 4 | Two Paths | 2 | Psalm 1:6 |
| 5 | The Winding Road | 3 | Isaiah 42:16 |
| 6 | Three Lamps | 2 | Judges 7:20 |
| 7 | The Wilderness | 3 | Nehemiah 9:19 |
| 8 | Let Your Light Shine | 3 | Matthew 5:16 |
| 9 | A City on a Hill | 3 | Matthew 5:14 |
| 10 | Oil in Their Vessels | 4 | Matthew 25:4 |
| 11 | The Lamp of God | 4 | 1 Samuel 3:3 |
| 12 | Light in the Darkness | 4 | Psalm 112:4 |
| 13 | The Shining Path | 5 | Proverbs 4:18 |
| 14 | Walk in the Light | 5 | 1 John 1:7 |
| 15 | Until the Day Dawn | 6 | 2 Peter 1:19 |
| 16 | No Night There | 6 | Revelation 22:5 |

Verses are from the King James Version.

## Running it

Open `index.html` in any browser. To run the tests, from the repository root:

```powershell
npx playwright test LampUntoMyFeet/tests/
```
