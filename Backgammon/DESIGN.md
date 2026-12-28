# Backgammon — design notes

## Concept

Backgammon is the oldest board game still widely played: a race around a
24-point board where both sides run in opposite directions, dice decide how far
you may move, and a lone checker can be sent all the way back to the start. This
is a single-player version — you play the light checkers against a heuristic
computer opponent that plays the dark ones, at one of three levels.

The collection already has Checkers, Hex, Quoridor, Mancala, Nine Men's Morris
and Hnefatafl, but no race game of this kind; Backgammon is the classic that was
missing. It is kept unthemed, as `CLAUDE.md` allows for classic board games
("classic board and card games ... can stay unthemed when a theme would only be
decoration") — the rules are what people come for, and renaming the points would
only get in the way of a game most players already know.

No stake, wager, score-keeping across games or doubling cube is involved: see
*Assumptions* below.

## Board model

Everything lives in one plain object, `pos`, so the AI can clone a position
cheaply:

```js
pos = {
    pts:  [ /* 24 signed integers */ ],
    barW: 0, barB: 0,   // checkers sitting on the bar
    offW: 0, offB: 0,   // checkers borne off
}
```

- `pts[i]` holds the checkers on point `i + 1`. **Positive is white** (the
  player), **negative is dark** (the computer); the magnitude is the number of
  checkers, so `pts[5] === 5` is the five white checkers on point 6 and
  `pts[0] === -2` is the two dark checkers on point 1.
- White runs **downhill** (point 24 → point 1) and bears off past point 1.
  Dark runs **uphill** (point 1 → point 24) and bears off past point 24. One
  signed array plus a direction is enough for both.
- White's home board is points 1–6 (`pts[0..5]`), dark's is points 19–24
  (`pts[18..23]`).

The opening position is the standard one — 2 on the 24-point, 5 on the 13-point,
3 on the 8-point, 5 on the 6-point for each side, mirrored — which gives both
players a pip count of 167.

## Rules implemented

| Rule | Where |
|---|---|
| Two dice, doubles give four moves | `rollDice()` |
| A checker may land on an empty point, your own point, or a point with exactly one enemy checker | `canLand()` |
| Landing on a lone enemy checker (a *blot*) sends it to the bar | `applyMoveTo()` |
| Checkers on the bar must re-enter before anything else moves | `movesForPos()` |
| Entry point is `25 − die` for white, `die` for dark | `entryTarget()` |
| A die with no legal move is forfeited; a roll with no legal move passes the turn | `pruneDice()` |
| Bearing off only once every checker is home and none is on the bar | `canBearOffPos()` |
| Exact die bears off; a larger die bears off only when no checker sits further from home | `movesForPos()` |
| First side to bear off all fifteen checkers wins | `checkWin()` |
| Gammon (opponent has borne off nothing) and backgammon (opponent still in your home board or on the bar) are named on the win screen | `winMargin()` |

`movesForPos(pos, player, pips)` is the single source of truth for legality: it
returns every `{ from, to, die }` the position allows, where `from` is a point
index or `'bar'` and `to` is a point index or `'off'`. The UI uses it to decide
what a click may do and to highlight targets, the turn logic uses it to know
when a turn is over, and the AI uses it to search. Nothing else decides whether
a move is legal.

## A board that fits the screen it is on

The board used to be a fixed 900 × 560 canvas. On a phone the browser could only
shrink that to a 390-pixel-wide thumbnail with checkers ten pixels across, and
the shared touch layer was not loaded at all, so the repository's cross-game
phone suite failed on both counts. The board is now sized and laid out for the
window it is in.

### One board, two layouts

Every length on the board is a multiple of the checker radius `r`, so the whole
board scales as one piece. `layoutFor(r, portrait)` returns the pixel layout:

| | in radii |
|---|---|
| margin | 0.67 |
| column (one point) | 2.67 |
| bar | 1.5 |
| tray | 2.67 |
| **along** the twelve columns (`long`) | **37.5** |
| **across** them (`across`) | **23.33** |

Drawing code never names `x` and `y` directly. It works in the board's own
coordinates — `a` running along the twelve columns from the far edge to the
tray, `c` running across them from the far side to the near side — and
`toXY(a, c)` places them on the canvas:

```js
const toXY = (a, c) => (L.portrait ? { x: c, y: a } : { x: a, y: c });
```

That one line is the whole difference between the two layouts:

- **Long** (`portrait: false`): `a` runs left to right. The bar stands upright
  in the middle and the tray is the column on the right — the board everyone
  knows, pixel for pixel what it was before.
- **Upright** (`portrait: true`): `a` runs down the screen. The bar lies across
  the middle, the twelve columns become twelve rows, points 13–24 run down the
  left and 12–1 down the right, and the tray is the strip along the bottom.

Because `a` always ends at the tray, **your home board stays in the bottom right
corner in both layouts**, and `pointAt()` inverts the same mapping, so a click
lands on the same point either way round. The suite checks exactly that: all 24
points, the bar and the tray round-trip through `stackPos → pointAt` in both
orientations.

### Picking the layout

`fitBoard()` measures, rather than guesses, and runs on load, on `resize` and on
`orientationchange`:

- **Width** comes from `window.innerWidth` less the body padding — never from
  `#container`, which shrinks to fit the board and would hand back the width the
  board already has, so the board could never grow again.
- **Height** comes from `window.innerHeight` less `chromeHeight()`, which adds
  up the real height of every child of `#container` except the board itself
  (and of a fixed button bar, should one ever be added).
- The radius each orientation would allow is `min(availW / w, availH / h)` in
  radii; the bigger of the two wins, clamped to 8–26. The rounded margins are
  then checked against the real numbers and a pixel given back if needed.

A desktop window therefore gets the long board at the original 900 × 560, an
upright phone gets the tall board (radius 13 on an iPhone 13, 304 × 493 — about
three quarters of the screen), and a phone held sideways gets a smaller long
board plus a one-line hint that upright is bigger. The hint is a hint: the game
plays either way round.

### On a phone

- `TouchControls.init({ fit: false, ... })`. The shared layer's zoom-to-fit is
  deliberately **off**. It widens the layout viewport when the content does not
  fit, which with a board that sizes itself to the viewport turns into a chase:
  the board grows into the wider viewport, the content grows with it, the layer
  zooms out again, and the board ends up *smaller* and the page zoomed to 0.9.
  With the fit off the page stays at scale 1 and the board simply fills it.
- No floating button bar. Roll, Undo, New and the level sit on the page just
  below the board — within reach of a thumb, and costing the board no height
  where a fixed bar would have taken about 100 pixels.
- Narrow screens get a smaller title, a tighter HUD (the word "pips" goes, which
  saves a whole wrapped line), one row of controls, and no keyboard hint. That
  pared-back furniture is what buys the board its three quarters of the screen.
- Taps are ordinary clicks, so the click handler needed no touch code; the
  canvas reads `canvas.width` rather than a hard-coded 900 when converting a
  click to board coordinates.

The hit target for a point is the whole column — about 35 × 130 pixels on a
phone — not the checker, so moving a checker is a comfortable tap even though a
checker is 26 pixels across.

## The computer opponent

`bestSequence()` walks the whole tree of move orders for the dice it rolled,
memoising positions it has already reached (board + dice still in hand), and
scores every leaf with `evaluate()`:

- the pip-count difference (the main term — backgammon is a race),
- checkers borne off, and enemy checkers sent to the bar,
- a penalty for leaving blots, doubled inside the enemy home board where they
  are easiest to hit,
- and a bonus for made points (two or more checkers) in its own home and outer
  board, since those are what block the other side.

It then plays the winning sequence one move at a time on a timer so the moves
are watchable rather than instant.

### Three levels

A race game has no levels to climb, so the levels are the opponent. All three
share one `evaluate()`; what differs is which of its terms they weigh and how
far ahead they look.

| Level | blots | made points | looks ahead | plays loose |
|---|---|---|---|---|
| **Gentle** | ignored | ignored | no | 45% of turns |
| **Steady** | yes | yes | no | never |
| **Sharp** | yes | yes | **one roll** | never |

- **Gentle** scores a position on the race alone, and 45% of the time plays a
  legal sequence picked at random instead of its best one (`randomSequence()`).
  It is a beginner you can win a blocking game against.
- **Steady** is the opponent as it was before this change: one ply, the full
  evaluation, best sequence played.
- **Sharp** plays Steady's game but does not stop at the position in front of
  it. `rankedSequences()` returns every way of playing the dice, best first;
  `lookaheadSequence()` takes the best six and scores each with `replyScore()`,
  which plays out the other side's best answer to **all 21 distinct rolls**,
  weighted by how often each comes up (doubles once, the rest twice, 36 ways in
  all), and averages what comes back.

The first thing tried for Sharp was a penalty term — count the direct shots the
other side would have at each blot it leaves and mark the position down. It made
the computer *safer* and *weaker*: in 300 self-play games against Steady it won
142, and the more the penalty was weighted the worse it did, because Steady
already discourages blots and the extra caution just cost pips. Looking at the
replies instead works, because a blot only costs what the opponent can actually
do about it, and that is exactly what the reply search measures. Over 400
self-play games with the first move alternated, **Sharp beats Steady 63.5%** of
the time, and both beat Gentle 59 games in 60.

The cost is modest: the width of six keeps the reply search to 126 opponent
searches a turn, which measured 27 ms in the worst turn of 400 games, against a
move delay of 380 ms. Nothing in the UI waits on it.

One case needs saying out loud: a sequence that bears the last checker off ends
the game, so `replyScore()` returns `Infinity` for it rather than let a reply
that can never be played water the win down.

`aiSequence()` is the one entry point the turn logic calls; the slip, the level
weights and the lookahead live behind it. The choice is kept in `localStorage`
under `backgammon-level` and shown on the start screen.

## Taking a move back

Phones mis-tap. Before each of **your** moves, `applyMove()` pushes the position,
the dice still in hand, the spent-dice art and the message onto `history`;
`undoMove()` pops it back. The computer's moves are never recorded, `endTurn()`
and `rollDice()` clear the stack, and `canUndo()` — which also drives whether the
Undo button is enabled — is true only while it is your turn and you have played
at least one move this turn.

The turn ends by itself once the dice are used up, so the last move of a turn
cannot be taken back: see *Assumptions*.

## Rendering

The canvas is redrawn each frame from `pos` and `L`:

- `pointGeom(i)` gives a point's column, how far along the board it stands
  (`a`), which edge it grows from (`cBase`) and which way it points (`dir`).
  `trianglePath()` and `stackPos()` build everything else from that, through
  `toXY`, so neither of them knows which layout is in use.
- A point stacks up to five checkers; beyond that the stack stays five tall and
  the count is printed on the top checker.
- `barSpot()`, `traySpot()` and `offSlab()` do the same for the bar, the tray
  and the borne-off checkers — the slabs stack from your own end of the tray,
  so they are on the right of the bottom strip when upright and at the bottom of
  the right-hand column when long.
- Every font size, line width and die is a multiple of `r` too, so a small board
  is the same drawing, not a cramped one.
- The HUD (pip counts, borne-off counts, whose turn it is, and the message line)
  is plain HTML above and below the canvas, not canvas text, so tests can assert
  on it directly. The overlay sizes its text from `--board-w`, so the start and
  win screens stay inside the board at any size.

## Controls

| Input | Action |
|---|---|
| **Roll** button, or `Space` / `Enter` | Roll the dice |
| Click or tap one of your points | Pick the checker to move (legal destinations light up) |
| Click a highlighted point | Move there |
| Click the bar | Pick the checker you must re-enter |
| Click an entry point while on the bar | Enter straight away — nothing else may move anyway |
| Click the tray | Bear the selected checker off |
| Click the same point again | Cancel the selection |
| **Undo** button, or `U` | Take back your last move of this turn |
| **New** button, or `R` | Start again |
| **Computer** menu | Gentle, Steady or Sharp |

## Testing

`tests/backgammon.spec.js` (99 tests) drives the real page on a desktop
viewport, and `tests/backgammon.touch.spec.js` (15) plays it by touch on an
emulated iPhone 13. Because all state is in top-level `let` bindings, a test can
set an exact position and a known dice sequence and then assert on the outcome:

```js
await page.evaluate(() => { diceQueue = [3, 5]; rollDice(); });
```

- `diceQueue` is a queue of forced die values that `rollDice()` drains before
  falling back to `Math.random()`, which makes every dice-dependent test
  deterministic.
- `aiEnabled = false` freezes the computer so a test owns the whole board, the
  same trick the Checkers suite uses.
- The tests that do exercise the AI assert the invariants instead of exact
  moves: the turn comes back, and every side still owns fifteen checkers across
  board, bar and tray.
- Geometry is never written down as a pixel coordinate. A test asks the page
  where a point is (`stackPos`, `barSpot`, `traySpot`) and clicks there, so the
  same test reads true at any board size and in either layout.
- The board is laid out at six window sizes, from a desktop window to a phone
  held sideways, and checked to fit the screen each time with no sideways
  scrolling and a sane checker size.

Tests were written before the implementation, in both rounds: the suite was
committed red and the code built until it went green.

## Assumptions

- **Unthemed.** `CLAUDE.md` prefers a Christian theme "wherever a game can
  sensibly take one" and explicitly exempts classic board games. Backgammon's
  points, bar and pip count are the game; renaming them would be decoration
  over rules everybody already knows, so the board is left as the classic one.
  There is nothing to flag against the content policy: no stake of any kind is
  played for, which is the rule that matters here.
- **No doubling cube, no match play.** The cube is the part of backgammon that
  belongs to gambling, so it is left out entirely, along with any running score
  between games. Each game is a single game played for nothing.
- **"You must play both dice if you legally can" is simplified.** The real rule
  obliges you to pick a move order that uses as many dice as possible. Here a
  die is forfeited whenever no legal move exists for it at the moment it is
  played, which can occasionally let a player waste a die that a different order
  would have used. The simpler reading was chosen deliberately; the AI is
  unaffected because it searches whole sequences and scores the result.
- **One roll of lookahead, at most.** Gentle and Steady judge their own
  resulting position and stop there; Sharp looks one roll further, at the
  opponent's best answer. Neither looks two rolls ahead, so all three play a
  sound race rather than a strong blocking game — which suits a browser arcade
  game, and keeps a turn to milliseconds.
- **Undo stops at the end of a turn.** The turn ends by itself when the dice run
  out, so the last move of a turn cannot be taken back. Keeping it undoable
  would mean adding a "done" button to every turn, which costs every player a
  click to spare the occasional mis-tap; the simpler reading was chosen. Undo
  still covers the common case — the first of two moves, or any of the four a
  double gives you.
- **Levels, not stages.** The task asked for "more levels"; a race between two
  fixed starting positions has no stages to add without inventing a different
  game, so the three levels are three strengths of opponent. Each is a measured
  difference in strength, not a speed knob: see the self-play numbers above.
- **The rotate hint is advice, not a wall.** A phone held sideways gets a
  smaller board (radius 8–12 against 13 upright) because the page furniture eats
  the short dimension. The game says so in one line and carries on; it is fully
  playable sideways, and the line goes as soon as the phone is upright.
- **Human is always white and always moves first.** No opening roll-off; it
  only adds a click.
- **Branch name.** The task asked for a branch named after the game
  (`backgammon`), and the work was developed on exactly that branch. This
  session may only push to its assigned branch,
  `claude/compassionate-ramanujan-2qdfnb`, so that is where `backgammon` was
  pushed and what the pull request is opened from.
