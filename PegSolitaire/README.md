# Gideon's Few

Peg solitaire on the English cross board, themed on Gideon in Judges 6 and 7.
Gideon's camp began with thirty-two thousand men and was sent home until only a
few were left. The full board begins with thirty-two jars.

> And the LORD said unto Gideon, The people that are with thee are too many.
> (Judges 7:2, KJV)

## How to play

- Jump a jar over the one next to it, into the empty hole beyond. The jar
  jumped over goes home. Jumps go up, down, left or right, never diagonally.
- Leave **one jar** to clear a board. Leaving it **in the centre** is worth more.
- If no jumps are left, take some back and try another way.

There are twelve boards, from six jars at the winepress to the whole camp of
thirty-two. Every one can be finished in the centre.

## Two ways to play

- **The journey**: all twelve boards in a row, for points. It is saved as you
  go, so you can close the page and carry on later. The five best journeys are
  kept with names, under **High scores** on the menu.
- **Boards**: practise any board you have reached. No points, but your best
  result on each board is kept.

## Points

| | |
|---|---|
| Each jar sent home | 20 |
| Last jar in the centre | 100 |
| Each jump taken back | −5 |
| Each hint | −15 |

However much help you take, the jars on a board earn at least half their points.
A hint on a lost board says how many jumps to take back, and costs nothing.

## Controls

| | Mouse or touch | Keyboard |
|---|---|---|
| Jump | Pick a jar, then a glowing hole, or drag the jar there | Arrows and Enter |
| Take back | **Take back** | U |
| Hint | **Hint** | H |
| Pause, or start the board again | Pause button | P or Escape |

## Running and testing

Open `index.html` in a browser. There is nothing to build. From the repo root:

```powershell
npx playwright test PegSolitaire/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
