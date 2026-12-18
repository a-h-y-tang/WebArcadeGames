# Backgammon

The oldest board game still in play, on an HTML5 canvas: a race around
twenty-four points where both sides run in opposite directions, the dice decide
how far you may go, and a checker left alone can be sent all the way back to the
start. You play the light checkers; the computer plays the dark ones, at
whichever of three levels you pick.

Open `index.html` in any browser — no build step, no server. The board sizes
itself to the window, and on a phone held upright it turns on its side so the
twelve points run down each edge and the tray lies along the bottom.

![Backgammon](screenshot.png)

## How to play

1. Press **Roll**. Two dice give you two moves; doubles give you four.
2. **Click or tap one of your checkers**, and every point it can reach lights up
   green. **Click a lit point** to move there.
3. You run **downhill** — from point 24 towards point 1 — and bear off past
   point 1. The computer runs the other way.
4. You may land on an empty point, on a point of your own, or on a point holding
   a **single** enemy checker, which is then **hit** and goes to the bar. A point
   with two or more enemy checkers is shut to you.
5. A checker on the bar must **re-enter** in the opposite home board before you
   may move anything else: click the bar, then a lit point. Your entry point is
   `25 − die`, so a 3 enters on point 22.
6. Once all fifteen of your checkers are home — points 1 to 6 — you may **bear
   off**: click a checker and then the tray. An exact die always bears off; a
   bigger die bears off only when you have nothing further back.
7. A die with no legal move anywhere is lost, and a roll with no legal move at
   all passes the turn.
8. **First player to bear off all fifteen checkers wins.** If the loser has borne
   off nothing it is a *gammon*, and if they are also still on the bar or stuck
   in the winner's home board it is a *backgammon*.

The pip count in the header is the honest measure of who is ahead: it is how
many pips that side still has to travel.

| Input | Action |
|---|---|
| **Roll** button, or `Space` / `Enter` | Roll the dice |
| Click or tap your point | Pick a checker up (legal destinations light up) |
| Click a lit point | Move there |
| Click the bar | Pick up the checker you must re-enter |
| Click the tray | Bear off |
| Click the same point again | Put the checker back down |
| **Undo** button, or `U` | Take back your last move of this turn |
| **New** button, or `R` | Start again |

## Where the board is

The whole board is one canvas, drawn to fit the window it is in, in one of two
layouts:

- **Long**, on anything wide enough: the bar stands upright in the middle, the
  tray is the column on the right, points 13–24 run along the top and 12–1 along
  the bottom. Your home board is the bottom right.
- **Upright**, on a phone held the usual way: the same board turned a quarter
  turn, so the bar lies across the middle, points 13–24 run down the left edge
  and 12–1 down the right, and the tray is the strip along the bottom. Your home
  board is still the bottom right.

Roll, Undo, New and the level menu sit on the page just under the board, so
everything is a tap away on a phone and nothing floats over the game. Held
sideways a phone has little height to spare, so the board comes out smaller and
the game says in one line that upright is bigger — it is a hint, not a rule, and
the game plays perfectly well either way round.

## The computer

The computer searches every order in which it could play its dice and keeps the
one that leaves it best off: ahead on the race, with its checkers borne off, with
you on the bar, with points of its own made, and without blots standing out. At
the top level it also weighs your reply. None of the levels plans two rolls
ahead, so a patient blocking game will beat them all.

The **Computer** menu picks how much of that it uses. The choice is remembered
between visits.

| Level | How it plays |
|---|---|
| **Gentle** | The race and nothing else. It leaves blots where it likes, and about two turns in five it plays a legal sequence picked at random rather than its best one. A good opponent to learn against. |
| **Steady** | Guards its blots and makes points of its own as well as running the race. |
| **Sharp** | Steady's judgement, but it does not stop at its own side of the table: for each of the best few ways of playing its dice it works out your best answer to every roll you could make, and picks the one that comes back worst for you. It wins about five games in eight against Steady. |

## Notes

There is **no doubling cube**, no stake and no score carried between games: each
game is a single game played for nothing.

See [DESIGN.md](DESIGN.md) for how the code is laid out, and `tests/` for the
Playwright suites — 99 tests on a desktop viewport, including one that plays a
whole game out to a win and checks every checker is still accounted for, and 15
more that play the game by touch on an emulated iPhone.
