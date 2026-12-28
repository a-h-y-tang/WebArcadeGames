# Walls of Jericho

*"The people shouted with a great shout, that the wall fell down flat."* —
Joshua 6:20

![Walls of Jericho](screenshot.png)

A brick-breaker built on an HTML5 canvas. Joshua's people went round Jericho once
a day for six days, and seven times on the seventh. Now it is your turn: thirteen
circuits, each with its own wall. Bounce the trumpet blast off the ram's-horn
trumpet until every stone is down.

## How to play

Open `index.html` directly in a browser. There is no build step or server.

### Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move trumpet | **←** / **→**, **A** / **D**, or the **mouse** | Drag on the field, or **◀ ▶** |
| Start | **Space**, **←**, **→**, **A**, **D**, or the **Start** button | **Start** button |
| Launch a waiting blast early | **Space** or click the field | Tap the field |
| Pause / resume | **P** | **❚❚** |

### Rules

- Where the blast hits the trumpet steers it: the ends send it sideways, the
  centre straight up.
- Sandy stones fall in one hit. Grey stones take two and dark ones three.
- Higher and tougher stones are worth more.
- Rahab's house, with the scarlet cord in its window, always stands. You do not
  need to clear it.
- Some stones hold a gift. Catch it on the trumpet:
  **Long Horn** (↔, a wider trumpet), **Quiet March** (hourglass, a slower blast)
  or **Courage** (heart, one more life).
- If no stone is struck for 15 seconds, the people shout and one falls for you,
  for no points.
- Missing the blast costs a life. You start with 3 and can hold 5. Each life left
  when the last wall falls is worth 500.
- Your best score and the circuits you have reached are saved in the browser. You
  can start again from any circuit you have reached.

### The circuits

| | Circuit | | | Circuit |
|---|---|---|---|---|
| Day 1 | The Gates Are Shut | | Day 7, round 2 | The Scarlet Cord |
| Day 2 | The Ark Goes Forward | | Day 7, round 3 | Walled Up to Heaven |
| Day 3 | Seven Priests | | Day 7, round 4 | Strong and Courageous |
| Day 4 | Upon the Town Wall | | Day 7, round 5 | Not a Word |
| Day 5 | The Rear Guard | | Day 7, round 6 | The Long Blast |
| Day 6 | Back to the Camp | | Day 7, round 7 | The Great Shout |
| Day 7, round 1 | Rising at Dawn | | | |

## Files

| File | Purpose |
|---|---|
| `index.html` | Page markup, canvas, and HUD |
| `style.css` | Styling and the start / pause / game-over overlay |
| `game.js` | Game logic, physics, rendering, and input |
| `DESIGN.md` | Design notes: concept, mechanics, and assumptions |
| `tests/walls-of-jericho.spec.js` | Playwright tests, desktop |
| `tests/walls-of-jericho.touch.spec.js` | Playwright tests, emulated phone |

## Development

From the repository root:

```powershell
npm install
npx playwright test WallsOfJericho/tests/
```

See the root [README](../README.md) for full setup instructions.
