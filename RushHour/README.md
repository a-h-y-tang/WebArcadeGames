# Little Ships

A sliding puzzle set in twelve crowded harbours around the sea of Galilee. The
disciples' ship, the one with the white sail, has to come out, and other little
ships are in the way.

> And there were also with him other little ships. (Mark 4:36, KJV)

## How to play

- Each ship slides **along its own length only**: left and right, or up and down.
- Ships cannot pass over one another or turn.
- Bring the white sail to **the gate** in the right-hand wall to clear a harbour.

**Aim** is the fewest moves a harbour can be cleared in, from 3 in the first to 33
in the last. One ship going any distance is one move, even in several slides, so
the keyboard and the mouse count the same.

## Two ways to play

- **The journey**: all twelve harbours in a row, for points. It is saved as you
  go, so you can close the page and carry on later. The five best journeys are
  kept with names, under **High scores** on the menu.
- **Harbours**: practise any harbour you have reached. No points, but your fewest
  moves in each one are kept.

## Points

| | |
|---|---|
| Each move of the aim | 20 |
| Each move over the aim | −5 |
| Each hint | −15 |

A cleared harbour always earns at least half its points. Taking back is free, and
a move taken back is not counted. Between equal scores the quicker journey leads.

## Controls

| | Mouse or touch | Keyboard |
|---|---|---|
| Choose a ship | Pick it | Tab, or Shift and Tab |
| Sail it | Drag it, or pick a marked square | Arrows |
| Take back a move, or a start over | **Take back** | U |
| Start over | **Start over** | R |
| See the next move of the shortest way | **Hint** | H |
| Pause | Pause button | P or Escape |

## Running and testing

Open `index.html` in a browser. There is nothing to build. From the repo root:

```powershell
npx playwright test RushHour/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
