# Walls of Jericho — Design

Walls of Jericho is a Bible-themed brick-breaker (Joshua 6). The code keeps the
genre's internal names: the `paddle` is the ram's-horn trumpet, the `ball` is
the trumpet blast and the `bricks` are the stones of Jericho's wall.

## Concept

A blast bounces around the field; the player slides the trumpet along the bottom
to keep it in play and steer it into the wall. The people of Israel went round
Jericho once a day for six days and seven times on the seventh (Joshua 6:3–4),
so there are thirteen circuits, each with its own wall. Clear the last and the
wall falls flat.

## Mechanics

- **Blast** — velocity is in pixels per millisecond, so motion does not depend
  on the frame rate. It reflects off the sides, the ceiling, the trumpet and
  stones. Each circuit is 6% of the base speed faster than the one before.
- **Steering** — where the blast strikes the trumpet sets its angle: the ends
  send it sideways, the centre straight up.
- **Stones** — take one, two or three hits. Tougher stones are greyer, with one
  inner border per extra hit left and one crack per hit taken. Points are
  `10 × row height × hits`, given when the stone falls.
- **Rahab's house** — the white house with a scarlet cord in its window. The
  blast bounces off it, it never falls, and it is not needed to finish. At most
  one per circuit.
- **Gifts** — stones showing a badge drop it when they fall:

  | Map | Gift | Effect |
  |---|---|---|
  | `w` | Long Horn | trumpet 90 → 135 wide for 14 s |
  | `s` | Quiet March | blast at 68% pace for 14 s |
  | `l` | Courage | one more life, up to 5 |

  Quiet March scales the *time* the blast moves for, not its velocity, so there
  is nothing to restore when it ends.
- **The shout** — after 15 s with no stone struck, the people shout and the
  lowest stone falls, for no points. This ends the hunt for a last awkward stone,
  and also tilts a near-vertical blast, so it cannot be trapped for ever between
  Rahab's house and the ceiling.
- **Lives** — three. After a lost life, or on a new circuit, the blast rests on
  the trumpet for 1.1 s and can be aimed or launched early. A lost life clears
  any gifts in play.
- **Winning** — each life left is worth 500 points.
- **Saved** — best score (`breakout-best`) as it happens, and the furthest
  circuit reached (`jericho-reached`). Any circuit reached can be started from
  the menu, with the score at 0.

## Controls

- **← / →**, **A / D**, or the **mouse** — move the trumpet
- **Space**, or a click / tap on the field — launch the waiting blast
- **Space / ← / → / A / D / Start button** — start or restart
- **P** — pause / resume (Space also resumes)
- **Touch** — drag on the field, or use the ◀ ▶ and ❚❚ buttons

## State machine

`idle → running ⇄ paused`, `running → over | won → running`

## How the code works

- **Circuits** are rows of characters in `CIRCUITS`; `buildBricks()` turns the
  current one into stones. The key is in the comment above the table.
- **`step(dt)`** advances the rules by `dt` milliseconds. It splits the blast's
  travel into hops of at most 3 px, so neither speed nor a slow frame can carry
  it through anything.
- **`moveBall()`** moves on one axis at a time. A move that runs into a stone is
  undone and that axis turned back, so the blast never ends inside a stone and a
  seam between two stones cannot turn it round twice.
- **`fitField()`** gives the field the largest square the window allows and backs
  the canvas with real device pixels. `maybeFit()` checks each frame, because the
  touch buttons and a phone's address bar change the room without a resize event.
- **Decoration** (`dust`, `banner`, `shake`) is never read by the rules. Dust and
  shake are off when the system asks for reduced motion.
- State, constants and functions are globals, so Playwright can set up a position
  and call `step()` without waiting on real time.

## Bugs found and fixed

Each has a test under `regressions` that failed on the old code.

1. After clicking Start, pressing Space mid-game restarted from zero, because the
   hidden button still had focus.
2. A fast blast on a slow frame passed through the trumpet.
3. A blast on the seam between two stones could be turned round twice and plough
   on through the wall.
4. A blast visibly touching the tip of the trumpet was missed: only its centre
   counted.
5. A held or mashed arrow key skipped the Game Over screen.
6. The trumpet kept sliding if Shift or Caps Lock changed mid-press, or if the
   window lost focus. Losing focus or hiding the tab now also pauses.
7. Holding P flickered between paused and running.
8. The trumpet stopped short of the wall when the mouse left the field quickly.
9. The best score was lost if the page was closed mid-game.
10. The game did not load when browser storage was blocked.

## Assumptions

- **The wall falls a circuit at a time.** In Joshua it stands until the last
  shout. A brick-breaker needs a wall to break on every level, so the circuits
  follow the days and only the last is called the fall.
- **The trumpet blast does the work.** The shout is a helper, and scores nothing.
- **The game ends.** It used to repeat one wall for ever; thirteen circuits is
  the number in the text and gives an ending.
- **Gentler speed-up.** Speed used to rise 15% a level. Over thirteen circuits
  that would be too fast to follow, so it is now 6%, with harder walls instead.
- **Starting later is allowed.** It gives fewer circuits to score from, so the
  best score still favours a full march.
- **Deterministic serve and gifts.** The serve direction and gift stones are
  fixed, which keeps play fair and tests stable.
- **Square field.** Kept at 500×500 units; only its size on screen changes.
- **Scripture** is quoted from the King James Version.
