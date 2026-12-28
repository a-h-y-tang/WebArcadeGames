# Light of the World — Design

## Concept

*"I am the light of the world."* — John 8:12

A light-routing puzzle. Lamps shine into a board of mirrors, prisms and coloured
glass; turn the mirrors until every lampstand is lit in the colour it asks for.
Twelve boards follow light through Scripture, Genesis 1 to Revelation 21.

## Mechanics

- **Turning.** Only mirrors turn, between `/` and `\`. The light is traced again
  at once, so the board never hides anything.
- **Colour.** A 3-bit mask: red 1, green 2, blue 4. Lamps are white (7). Glass
  ANDs its mask with the light's, and light left with nothing stops. A lampstand
  needs an exact match, and takes in whatever reaches it.
- **Prism.** Lets the light through and also reflects it. Both rays keep the
  colour.
- **Turns, par and stars.** Every turn counts, and undoing one gives it back. Par
  is the fewest turns possible. Three stars for par, two for up to one and a half
  times par, one for solving it. A hint limits a board to two, and resetting does
  not lift that.
- **Hint.** Rings a mirror on the shortest way from the board as it stands, so it
  stays right after a mistake.
- **Boards.** Solving one opens the next; any open board can be replayed. Best
  and stars are kept per board and only improve.

### The twelve boards

| # | Board | Reference | Size | Mirrors | Par | New |
|---|---|---|---|---|---|---|
| 1 | Let There Be Light | Genesis 1:3 | 6 | 1 | 1 | A mirror |
| 2 | The Rainbow | Genesis 9:13 | 6 | 3 | 2 | A prism |
| 3 | The Pillar of Fire | Exodus 13:21 | 6 | 4 | 3 | Red glass |
| 4 | The Golden Lampstand | Exodus 25:31 | 7 | 4 | 3 | Mixed colours |
| 5 | The LORD Is My Light | Psalm 27:1 | 7 | 6 | 3 | An unused mirror |
| 6 | A Great Light | Isaiah 9:2 | 7 | 6 | 4 | Two lamps |
| 7 | Arise, Shine | Isaiah 60:1 | 8 | 7 | 4 | |
| 8 | The Star in the East | Matthew 2:9 | 8 | 8 | 5 | |
| 9 | A City on a Hill | Matthew 5:14 | 8 | 8 | 5 | |
| 10 | Light of the World | John 8:12 | 8 | 9 | 6 | |
| 11 | The Damascus Road | Acts 9:3 | 8 | 9 | 6 | |
| 12 | No Need of the Sun | Revelation 21:23 | 8 | 9 | 7 | Three lamps |

A line under boards 1 to 6 explains what is new. Later boards show how the
colours mix instead.

### How the boards were made

Boards 2 to 12 came from a throwaway search script (not in the repository). It
laid pieces along the light's path, put a lampstand at the end of every ray, and
kept boards where:

- there is exactly one answer, apart from a mirror the light never needs;
- every prism and glass is needed;
- many wrong arrangements light all but one of the lampstands.

It then picked a start that is `par` turns away. The first two rules and every
par are checked again by the tests, with their own copy of the rules.

## Tracing the light

`traceLight()` follows every ray one cell at a time, breadth first. A ray already
seen in the same cell, direction and colour is dropped, so a ring of mirrors
stops. It returns the pieces of light to draw and the lampstands lit, each with
its *depth*, the number of steps from the lamp.

When different colours share a stretch, each gets a *lane* and they are drawn
side by side.

`solveBoard()` tries every arrangement, fewest turns first. Ten mirrors is the
most it is meant for: 1,024 arrangements.

## Movement

The rules change at once and the picture catches up. New light runs out from
where it changed, in order of depth and in under half a second; a lampstand
brightens when the light reaches it. Nothing waits for this, so a fast player is
never held up. It is instant under `prefers-reduced-motion`. The canvas is only
redrawn when something moves or changes.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every
device, so the shared touch layer adds no bar; it only hides the keyboard help.

## Fitting any screen

The canvas is a square, `viewSize` CSS pixels a side. `fitBoard()` measures what
is stacked around it and takes the largest size that fits, from 200 to 720. In a
short, wide window it puts everything else in a column beside the board. It looks
again every 150 ms, because a phone's address bar can change the room without
firing `resize`. The backing store follows `devicePixelRatio`.

Boards are at most 8×8, which gives cells of 46px on a 390px-wide phone.

## Code shape

- `rules.js` — the boards, the tracer and the solver. Never touches the screen.
- `game.js` — turns, progress, drawing and input, over global state that the
  tests can set up and read directly.
- `state` is `idle`, `playing` or `won`. `menuOpen` means the board list is
  covering a board. `canPlay()` combines the two and guards every action.
- Progress is saved under `lightoftheworld-progress`.

## Bugs found and fixed

1. **There was no puzzle.** On all six levels the only answer was to turn every
   mirror once. After board 1, that is now never the answer.
2. **The bonus could not be won.** It paid for beating par, but every par was
   already the fewest turns possible, so a full run always scored 600.
3. **The solved board was never seen**, because the overlay covered it in the
   same instant. There is now a short pause.
4. **A stray tap skipped the end screen.** Anywhere on the overlay counted as
   the button.
5. **Progress was lost on reload**, and there was no way to choose a level.
6. **A wrong turn could only be fixed by turning back, at the cost of two moves.**
7. **Ctrl+R also reset the level**, and holding Space rattled a mirror.
8. **Two colours along one line hid each other**; only the last was drawn.
9. **The help was wrong.** It said a prism splits light into a rainbow.
10. **It was drawn at a fixed 480×480**, blurry on phones, with cells smaller
    than a finger, and it redrew the whole board every frame.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way and
written down here.

- **The six old levels were replaced**, not kept, because of bug 1. Most of their
  names live on.
- **Stars replace the running score**, which could only ever be 600. The old
  `prismpath-best` value is not carried over.
- **The rules are unchanged.** Prisms, glass and lamps still cannot be turned.
- **Not a duplicate** of *Lamp unto My Feet*, which has pits and no colours, or
  *Lamps Burning*, which has no rays.
- **Quotations on the boards are from the King James Version**, some shortened.
- **The branch is named after the game**, as the task asks.
