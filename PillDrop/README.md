# Balm in Gilead

*"Is there no balm in Gilead? Is there no physician there?"* (Jeremiah 8:22)

Balm comes down two halves at a time. Line up **four or more alike**, across or
down, to soothe the hurts of the same colour. Soothe every hurt to go on to the
next of twelve places of healing in the Bible, from the Jericho Road to the
River of Life.

![Balm in Gilead](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install or build.

| | Keyboard | Phone | On the board |
|---|---|---|---|
| Move | ← → or A D | ◀ ▶ | Drag sideways |
| Turn | ↑, W or X (Z the other way) | Turn | Tap or click |
| Lower a row | ↓ or S | | Drag down |
| Drop | Space | Drop | |
| Pause | P | ❚❚ | |

- The outline shows where the pair will land, and **Next** shows what follows.
- Each colour has its own sign: a red heart, a blue drop, a gold star.
- Two halves stay joined and fall together until one of them is cleared.
- From the fourth place on some boards have **stone**, which never moves or clears.
- From the sixth place on, some hurts are **bandaged** and need soothing twice.
- If balm fills the top of the board you lose one of three lives and the place
  starts again.
- Once you have reached a place you can start from it on the menu.

## Scoring

| For | Points |
|---|---|
| Each half of balm cleared | 10 |
| Each hurt soothed | 100 × the length of the chain |
| Clearing a place | 1000 |
| Each life left after the twelfth place | 1000 |

A chain is one clearing that sets off another as the balm falls. The best five
scores are kept in your browser with the name you give, and open from **High
scores** on the home screen.

## Development

[`DESIGN.md`](DESIGN.md) explains how it works. To run its tests, from the root
of the repository:

```powershell
npx playwright test PillDrop/tests/
```
