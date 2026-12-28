# Hnefatafl — Design

## Concept

Hnefatafl ("king's table") is an ancient Norse strategy game of asymmetric
siege warfare. Two unequal sides face off on a square board:

- **Defenders (the King's side)** — a **King** on the central throne, ringed by
  his guards. They win by escorting the King to any of the four **corner
  refuges**.
- **Attackers** — twice as many soldiers, massed in a cross around the board
  edges. They win by **capturing the King**.

The player always commands the **Defenders** (pale pieces, with the gold King).
A deterministic built-in AI commands the **Attackers** (red) and, as is
traditional in tafl, **moves first**.

The game ships with **three boards** and **three levels** of computer play —
nine combinations in all — and the board resizes itself to whatever screen it
is opened on, from a phone held upright to a desktop monitor.

## Boards (the three "levels" of size)

| Key | Name | Size | Attackers | Defenders | Throne |
|---|---|---|---|---|---|
| `brandub` | Brandub | 7 × 7 | 8 | 4 + King | (3,3) |
| `tablut` | Tablut | 9 × 9 | 16 | 8 + King | (4,4) |
| `hnefatafl` | Great Hnefatafl | 11 × 11 | 24 | 12 + King | (5,5) |

Coordinates are `(col, row)`, origin at the top-left. The four corners are the
King's refuges on every board.

### Brandub 7 × 7 — the compact Irish game

```
.  .  .  A  .  .  .
.  .  .  A  .  .  .
.  .  .  D  .  .  .
A  A  D  K  D  A  A
.  .  .  D  .  .  .
.  .  .  A  .  .  .
.  .  .  A  .  .  .
```

### Tablut 9 × 9 — the Sámi game recorded by Linnaeus

```
.  .  .  A  A  A  .  .  .
.  .  .  .  A  .  .  .  .
.  .  .  .  D  .  .  .  .
A  .  .  .  D  .  .  .  A
A  A  D  D  K  D  D  A  A
A  .  .  .  D  .  .  .  A
.  .  .  .  D  .  .  .  .
.  .  .  .  A  .  .  .  .
.  .  .  A  A  A  .  .  .
```

### Great Hnefatafl 11 × 11 — the full Scandinavian board

```
.  .  .  A  A  A  A  A  .  .  .
.  .  .  .  .  A  .  .  .  .  .
.  .  .  .  .  .  .  .  .  .  .
A  .  .  .  .  D  .  .  .  .  A
A  .  .  .  D  D  D  .  .  .  A
A  A  .  D  D  K  D  D  .  A  A
A  .  .  .  D  D  D  .  .  .  A
A  .  .  .  D  .  .  .  .  .  A
.  .  .  .  .  .  .  .  .  .  .
.  .  .  .  .  A  .  .  .  .  .
.  .  .  A  A  A  A  A  .  .  .
```

Each board is one entry in `VARIANTS`, holding its size and the exact squares
its attackers, defenders and King start on. Switching board rebuilds the
geometry (`SIZE`, `THRONE`, `CORNERS`) and re-fits the canvas; nothing else in
the engine knows or cares which board is in play.

## Mechanics

### Movement
- Every piece — King, defender, attacker — moves **orthogonally any number of
  empty squares**, exactly like a rook in chess.
- Pieces **cannot jump** and cannot land on an occupied square.
- The **throne** and the four **corners** are **restricted**: only the King may
  stop on them. A soldier may pass **through** the empty throne but not stop
  there, and may never enter a corner.

### Capturing soldiers (custodial capture)
- A soldier is captured when the moving player sandwiches it **between two
  hostile pieces** along a row or column — the mover lands so an enemy soldier
  sits directly between it and another friendly piece.
- The **corners** and the **throne square** count as hostile anchors, so a
  soldier can be pinned against them.
- Only the moving side captures. **Moving your own piece into the gap between
  two enemies is safe** — there is no self-capture.
- One move can capture up to three soldiers, one per direction.

### Capturing the King
- The King is **immune to ordinary custodial capture**. He falls only when
  **every on-board orthogonal neighbour is an attacker or the throne square**:
  four attackers in the open, fewer against the throne or the board edge.
- The King capture is evaluated only straight after an **attacker's** move.

### Winning
- **Defenders win** the instant the King moves onto a corner refuge.
- **Attackers win** the instant they capture the King.
- **A side with no legal move loses.** This also settles a side being wiped
  out, which the larger boards make reachable.

## Levels of computer play

Three levels share one evaluation function; each switches more of it on. All
three are **fully deterministic** — same position, same move — so the AI itself
is unit-testable.

| Key | Name | Plays |
|---|---|---|
| `thrall` | Thrall | Takes captures and the King when he is there for the taking, but barely crowds him, never marches on him and never watches the corners. A beginner's opponent. |
| `huscarl` | Huscarl | Full crowding and pinning heuristic, marches on the King, and **guards the corners**: it shuts a run to a refuge before it opens, and hems the King in. |
| `jarl` | Jarl | Huscarl's game plus **one ply of reply**: for its strongest candidate moves it plays the Defenders' best answer and subtracts what that answer wins. |

`scoreAttackerMove(move, level)` builds the score on a cloned board:

| Term | Value |
|---|---|
| King captured by this move | +100000, and nothing else is read |
| Soldier captured | +1000 each |
| Attacker orthogonally beside the King | +`level.crowd` (10 for Thrall, 50 otherwise) |
| Throne beside the King (a free wall) | +25 |
| Distance from the landing square to the King (`chase` levels) | −(manhattan) |
| King left with a clear run to a corner (`guard` levels) | −50000 |
| A square the King could move to that *would* open a run (`guard`) | −1200 each |
| Each square the King could move to at all (`guard`) | −`level.hem` |
| Defenders' best reply (`lookahead` levels) | −(that reply's worth) |

The escape-threat term is what makes the guarding levels play like a siege
rather than a chase: an attacker that only answers runs already open is always
a move too late, because two open runs cannot both be blocked. The reply search
values a King in a corner at 100000, a King left with two open runs at 40000
(they cannot both be shut), one open run at 3000, and a soldier at 900.

The reply search is capped to the `LOOKAHEAD_WIDTH` best candidates so the
11 × 11 board stays responsive; ties always resolve to the first move found in
a fixed board scan, which is what keeps the AI reproducible.

Measured over seeded self-play — a defender that heads for a corner, takes a
capture when it is offered and is otherwise random, eight games a cell — the
ladder reads (games won by the Defenders, out of 8):

| Board | Thrall | Huscarl | Jarl |
|---|---|---|---|
| Brandub 7 × 7 | 8 | 6 | 5 |
| Tablut 9 × 9 | 6 | 5 | 4 |
| Great Hnefatafl 11 × 11 | 5 | 3 | 0 |

A term that rewarded attackers for sitting beside the refuges was tried and
dropped: it helped a little on the 11 × 11 board and cost the Attackers every
game on the 7 × 7 one, where eight soldiers cannot both hold four corners and
keep the King in.

## Controls

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Select one of your pieces | Click it | Tap it |
| Move | Click a highlighted square | Tap a highlighted square |
| Deselect | Click anywhere else | Tap anywhere else |
| Take back your move | **U** or **Undo** | Tap **Undo** |
| New game | **N** or **New Game** | Tap **New Game** |
| Change board / level | the two pickers | the two pickers |

Undo rewinds a whole exchange — the Attackers' reply and the move that drew it
— so one tap puts the player back where they were deciding. Changing the board
or the level starts a fresh game, since neither can be changed mid-siege.

## Fitting the screen

The canvas has no fixed size. `fitBoard()` measures the window and everything
on the page that is **not** the board — body and container padding, heading,
HUD, pickers, buttons, hints and the room the shared touch layer reserves — and
picks the largest whole-pixel cell for which `SIZE × cell` still fits both
ways, clamped to `MIN_CELL`…`MAX_CELL`. The canvas is then sized to exactly
`SIZE × cell` in both CSS pixels and backing pixels, so one canvas pixel is one
CSS pixel and a click lands precisely where it looks.

Everything drawn is derived from the cell: piece radius, the corner diamonds,
the throne frame, the move dots, the selection ring and every line width. The
board is re-fitted on `resize`, `orientationchange`, `visualViewport` resize,
`load`, and when the shared touch layer changes the body padding (a
`MutationObserver`, since that fires no resize event).

`MIN_CELL` is 22 px, which keeps an 11 × 11 board inside a narrow phone while
still leaving a target a finger can hit; `MAX_CELL` is 80 px, the original
desktop look. A hint asks the player to turn a phone upright when a big board
is in landscape, where the board would otherwise be squeezed by the height.

The shared touch layer runs with `fit: false`: the board already sizes itself,
and letting the layer widen the layout viewport would only make the board chase
the zoom and come out smaller. No floating button bar is added either — New
Game, Undo and both pickers sit on the page under the board, within reach of a
thumb.

## Rendering

One `<canvas>`, square, `SIZE × cell`. Throne and corners are marked, the
selected piece carries a ring and its legal destinations carry dots. Above the
board a HUD shows the board in play, the level, how many pieces each side has
lost and whose turn it is; the overlay carries the result and a Play again
button.

## Testability

The whole rule engine is pure and lives in module-scope globals so Playwright
can drive it deterministically:

- State: `board` (`board[row][col]`), `turn` (`'attackers' | 'defenders'`),
  `state` (`'playing' | 'attackers-win' | 'defenders-win'`), `SIZE`, `CELL`,
  `variant`, `level`, `history`.
- Piece constants: `EMPTY=0`, `ATTACKER=1`, `DEFENDER=2`, `KING=3`.
- `newGame()` — reset to the current board's starting position (turn =
  attackers).
- `setVariant(key)` / `setLevel(key)` — choose board and computer level; both
  start a fresh game and persist the choice.
- `move(fc, fr, tc, tr)` — validate and apply a move for the side to move,
  resolve captures, check victory, toggle the turn. Returns `true` if legal.
- `aiMove()` — compute and play the Attackers' best move. Returns the chosen
  `{fc,fr,tc,tr}`.
- `undo()` — rewind to the player's previous decision point. Returns `true` if
  anything was rewound.
- `legalMovesFrom(c, r)`, `allMovesForSide(bd, side)`, `kingCanEscape(bd)`,
  `kingSurrounded(bd)`, `escapeThreats(bd)`, `kingMobility(bd)`,
  `cornerRuns(bd, c, r, skipC, skipR)`.
- `pieceAt(c, r)`, `kingPos()`, `isCorner(c, r)`, `isThrone(c, r)`, `fitBoard()`.
- Test helpers `clearBoard()` and `place(c, r, piece)` build custom positions.

## Assumptions

Where the historical rules vary, the simpler interpretation was chosen and is
noted here.

- **No Christian theme.** The repository prefers a wholesome Christian theme
  "wherever a game can sensibly take one", and allows classic board games to
  stay unthemed when a theme would only be decoration. Hnefatafl is a
  historical board game whose two sides are simply a besieged king and his
  besiegers, like Backgammon and Hearts elsewhere in this collection, so it
  keeps its own name and its Norse board. Nothing in it is occult: there is no
  magic, no ritual and no spellcasting, only pieces sliding on a grid.
- **Edge King captures:** the board edge does not need to be "filled" to
  capture the King, so a King on the edge can be caught by three attackers.
  This is a common, playable variant and keeps the game winnable for the
  Attackers.
- **Throne as anchor:** the throne square always acts as a hostile anchor for
  soldier captures and as a blocking side for the King capture, whether or not
  it is occupied.
- **No armed-corner escape on the 11 × 11 board:** every board uses the same
  corner-escape rule, rather than the Copenhagen "exit fort" or edge-escape
  variants. One rule set across three boards keeps the engine and the player's
  expectations simple.
- **Weaponless King:** the King takes part in captures like any other piece on
  every board, rather than being "weaponless" as some Tablut rule sets have it.
- **Player side:** the human always plays the Defenders; the AI always plays
  the Attackers and moves first.
- **No repetition rule:** no draw by repetition is implemented. Undo is there
  if a player wants to leave a loop.
- **Level and board are remembered** in `localStorage` when the browser allows
  it; a browser with storage switched off still plays, it just forgets.
