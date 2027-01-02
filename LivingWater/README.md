# Living Water

*"Thou shalt smite the rock, and there shall come water out of it, that the people may drink."*
(Exodus 17:6)

Lay pipes to lead the water from the rock before it spills. Twelve places follow water through the
Bible, from the river of Eden to the River of Life.

![Living Water](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Choose a square | Arrows or `WASD` | |
| Lay the next pipe | `Space` or `Enter` | Tap or click the square |
| Release the water early, then hurry it | `F` | The button under the board |
| Menu (the water waits for you) | `Esc` or `R` | ☰ |

The next five pipes are shown, and the framed one is laid first. A pipe can go on any empty
square, also while the water runs, and then stays there.

- **Water** comes when the countdown ends and takes one pipe after another. It spills at an empty
  square, a stone, the edge of the board, or a pipe that does not meet it.
- **Pipes:** straights, bends and crosses. Water goes straight over a cross, and may cross it once
  each way.
- **To clear a place**, fill the number of pipes it asks for. The water then runs on, and every pipe
  more earns double, so a long channel pays.
- **Waterpots:** you have three. A spill too soon costs one and you try the place again, with the
  points you came to it with. With the last one the game ends.

| Points | |
|---|---|
| A pipe filled | 50 |
| A pipe filled past the number asked for | 100 |
| A palm tree watered | 200 |
| A place cleared | 250 |
| A waterpot left after the twelfth place | 500 |

- **High scores:** the best five are kept in the browser with their names. See them from the menu.
- **Places:** any place you have reached can be chosen from the menu, starting from no points.
- **Coming back:** close the page at any time, and Continue takes you to the start of the same place.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test LivingWater/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
