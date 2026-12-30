# Temple Stones

*"In building the temple, only blocks dressed at the quarry were used, and no
hammer, chisel or any other iron tool was heard at the temple site."* — 1 Kings 6:7

A falling-block puzzle themed on the building of Solomon's temple, built with
plain HTML5 canvas and JavaScript — no build step, no dependencies. The stones
arrive already cut to shape; slide and rotate them so they fit together into
complete courses. Each finished course is set in place, scoring points and
raising the level, while you stay ahead of the rising pile.

![Temple Stones screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer, a tablet or a phone.
Press any arrow key or **Space** (or the **Start Game** button) to begin.

| Key | Touch | Action |
|---|---|---|
| ← / → | ◀ ▶ or drag the well sideways | Slide the stone |
| ↑ or X | ▲, a tap on the well or a flick up | Turn it clockwise |
| Z | | Turn it the other way |
| ↓ | ▼ or drag down | Lower it (+1 point a row) |
| Space | **Drop** | Drop it to the bottom and set it (+2 a row) |
| C | **Hold** | Set the stone aside, or swap it back (once per stone) |
| P | **❚❚** | Pause / resume |

- Clear **1 / 2 / 3 / 4** rows at once for **100 / 300 / 500 / 800** points,
  times the number of the course you are on.
- Every ten rows brings the next of **twenty courses**, from Foundation Stones to
  Glory Fills the House, each faster than the last until the final few and each
  with a note on the verse it comes from. Any course you have reached can be
  started from the menu. Ten rows on the twentieth finish the house, and you can
  play on.
- A stone that has landed can still be slid or turned for half a second.
- The **next three stones** are shown, and every shape turns up once in seven.
- A pale **ghost** shows where the stone will land.

The game ends when a new stone can no longer fit at the top of the well.

## High scores

The **top five** scores are kept in your browser, each with a name and the
course it reached. Finish with one and you are asked for your name; **High
Scores** on the menu shows the list. A best score from an earlier version is
carried over.

An unfinished game is kept too: close the page and the menu offers to
**Continue**.

## On a phone

The well takes whatever room the screen has. Upright, the buttons are below it;
sideways, it stands between them. Switching apps pauses the game.

## Development

Temple Stones follows the repo-wide test setup. From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test TempleStones/tests/
```

The phone tests (touch only, emulating an iPhone 13) are in
`tests/temple-stones.touch.spec.js`; the others run on desktop Chrome.

See [DESIGN.md](DESIGN.md) for how the code is structured.
