# Hnefatafl

An ancient Norse strategy game of asymmetric siege warfare, on **three boards**
against **three levels** of computer play. You command the **Defenders** — a
King and his guards — and must escort your King to one of the four corner
refuges. A deterministic AI commands the surrounding **Attackers**, who try to
capture him. As in traditional tafl, the **Attackers move first**.

The board sizes itself to whatever screen you open it on, so the game is just
as playable on a phone held upright as on a desktop monitor.

## Boards

| Board | Size | Attackers | Defenders |
|---|---|---|---|
| **Brandub** | 7 × 7 | 8 | 4 + King |
| **Tablut** | 9 × 9 | 16 | 8 + King |
| **Great Hnefatafl** | 11 × 11 | 24 | 12 + King |

Brandub is the quick game; Great Hnefatafl is a proper siege. Your choice is
remembered for next time.

## Levels

| Level | The Attackers… |
|---|---|
| **Thrall** | take what is offered, but barely press and never watch the corners |
| **Huscarl** | crowd the King, hem him in, and shut a run to a refuge before it opens |
| **Jarl** | play Huscarl's game and look a move ahead before committing |

## How to play

- **Click** (or tap) one of your pieces — a guard or the gold King — to select
  it. Its legal moves are highlighted.
- **Click** a highlighted square to move there. The Attackers then answer.
- All pieces move **orthogonally any number of empty squares**, like a rook —
  no jumping.
- **Capture a soldier** by sandwiching it between two of your pieces (the
  corners and the throne also count as a wall you can pin against). Moving your
  own piece *into* a gap between two enemies is safe.
- **The King** cannot be captured by a two-sided sandwich — the Attackers must
  surround him on every side (the throne and the board edge count toward the
  surround).

## Win conditions

- **You win** the moment your King reaches any corner refuge, or when the
  Attackers have no legal move left.
- **You lose** if the Attackers surround and capture your King, or if you are
  left with no legal move.

## Controls

| Action | Input |
|---|---|
| Select a piece | Click or tap it |
| Move | Click or tap a highlighted square |
| Take a move back | **U**, or the **Undo** button |
| New game | **N**, or the **New game** button |
| Change board or level | the two pickers under the board |

Undo rewinds a whole exchange — the Attackers' reply and the move that drew it
— so one press puts you back where you were deciding.

## Running

Open `index.html` directly in any modern browser — no build step or server
required.

## Tests

Playwright tests live in `tests/`. From the repository root:

```powershell
npx playwright test Hnefatafl/tests/
```

`hnefatafl.spec.js` covers the rules, the three boards, the three levels, undo
and the board's fit to the window; `hnefatafl.touch.spec.js` plays the game by
touch on an emulated phone.

See [DESIGN.md](DESIGN.md) for the full rules, the capture logic, the
deterministic AI and its measured ladder, and the assumptions made where
historical rules vary.
