# Chinese Checkers

The classic race across a six-pointed star, for one player against the computer.
Plain HTML5 canvas and JavaScript — open `index.html` in a browser, no build step
and no dependencies.

Your ten green pegs start in the bottom point of the star; the computer's ten
amber pegs start in the top. You win by filling the top point, it wins by filling
the bottom. Nothing is ever captured — the whole game is about threading a path
through the pegs in your way, because a peg standing next to yours is a stepping
stone, and a chain of jumps can carry one peg from one end of the star to the
other in a single turn.

It plays with a mouse, with the keyboard, or with one finger on a phone — the
star sizes itself to whatever screen it is opened on.

## How to play

1. Click or tap one of your green pegs. Every hole it can reach is ringed.
2. Click or tap a ringed hole to move there.
3. If you land a jump and another jump is on, the peg stays in hand — keep going
   to ride the chain as far as you like, then press **Stop here** (or **Esc**, or
   the peg itself) to stop. The whole chain counts as one move.

### Rules

- **Step** one hole in any of the six directions of the board, if it is empty.
- **Jump** straight over a neighbouring peg of either colour into the empty hole
  directly beyond it.
- Jumps chain; a chain may never land twice on the same hole, and once a peg has
  jumped it may not finish the turn with a step.
- You win when all ten of your pegs stand in the far point. If the other side
  parks a peg in there to block you, nine of yours in a full point win it too.

### Controls

| Input | Action |
|---|---|
| Click or tap a peg / a ringed hole | pick a peg up / move it |
| Arrow keys | move the keyboard cursor along the board's lines |
| Space or Enter | pick up the peg under the cursor, or move it there |
| Esc | put the peg down, or end a chain of jumps |
| **N** / **U** / **D** | new game / undo / next level |
| Buttons | New Game, Undo, Stop here, and the level picker |

**Stop here** only appears part-way through a chain of jumps, and ends the turn
where the peg stands.

### Levels

| Level | How it plays |
|---|---|
| **Gentle** | Wanders. Takes any move near the best, so it misses chains and leaves ladders standing. |
| **Steady** | Plays the best move it can see, and does not wander. |
| **Keen** | Steady, and also looks at the reply you would get — so it is reluctant to build a ladder you can ride. |

Gentle is the default. The level you pick is remembered for next time, and it can
be changed in the middle of a game: it only decides how the computer chooses, so
the position and the move count stay as they are.

## On a phone

The whole star, the score and the buttons fit the screen without zooming or
scrolling sideways. Tap a peg, then tap a ringed hole — the same two actions as
a click. Turned sideways there is much less height, so the star comes out small
and a hint suggests turning the phone upright; nothing is disabled.

## Development

Run the tests from the repository root:

```powershell
npx playwright test ChineseCheckers/tests/
```

That runs both suites: the desktop one (mouse and keyboard) and
`chinese-checkers.touch.spec.js`, which plays the game by touch on an emulated
iPhone with no keyboard at all.

[DESIGN.md](DESIGN.md) explains the board model, the rules engine, the computer
player and the assumptions behind them.
