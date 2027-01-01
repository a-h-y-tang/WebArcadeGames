# Conies in the Rocks: design

## Concept

Creatures pop up out of nine holes and you reach each one before it ducks back down. Here
they are conies (rock badgers) looking out of the clefts of a rock, and what you toss them is
a handful of green. The theme is Psalm 104: "the rocks for the conies" (verse 18), and "these
wait all upon thee; that thou mayest give them their meat in due season" (verse 27).

The game was called Whack-a-Mole, after an arcade machine whose name is a trademark, so it
has a new name and new art. The folder keeps its old name, as with the other renamed games,
so that links go on working.

**Kept:** nine places on a 3 × 3 grid, keys 1 to 9, rounds of 30 seconds that quicken every
ten, 10 points each, no penalty for an empty cleft.
**Added:** twelve rocks, each with a goal; conies that come in pairs, families and trails; a
bonus; a top five; a saved journey.

## Files

| File | Holds |
|---|---|
| `rocks.js` | The twelve rocks as data |
| `game.js` | The rules: coming out, waiting, feeding, the clock. It does not touch the page |
| `scores.js` | Everything kept in local storage |
| `draw.js` | The picture. It reads a round and never changes one |
| `ui.js` | Cards, input, fitting the screen, main loop |

They are plain scripts that share one scope, so the game opens from a file with no build.

## Mechanics

- **Board.** 600 × 600 units, whatever the size on screen. `cleftSpot` says where each cleft
  is, and `cleftAt` which third of the board a press is in. The whole third counts, so a near
  miss still feeds.
- **Time.** Steps of 1/120 s, so a round is the same at any frame rate.
- **A cleft** is `empty`, `up` or `fed`. A fed cony eats for a moment before the cleft is free.
- **Comings.** `one`, `pair` (any two), `family` (three in a line, at once) and `trail` (three,
  one after another). They only go to open clefts that are free and not already promised. After
  a larger coming the pause is longer.
- **Pace.** After 10 and 20 seconds both the wait and the pause between comings get shorter.
- **End.** At 30 seconds the rock is cleared if the goal is met. If not, the journey is over.
  Meeting the goal and letting none go in hungry pays 50 more.
- **Pausing** hides the conies, so that it cannot be used to look around.

**Difficulty** was set with a simulated player, `playRock` in the test helpers. It notices a
cony after 0.28 s and then needs so long for each toss. The tests hold that 0.4 s is enough
for every rock, that 0.5 s clears the first six nine times in ten and the last less than seven
in ten, and that 0.7 s clears the first three. No person has
play-tested the balance.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| `1` to `9` | press or tap a cleft | toss green to it |
| `P` or `Esc` | ❚❚ | pause |
| `Space` or `Enter` | a button | the main button of a card |

## Screens

`menu`, `scores`, `playing`, `paused`, `cleared`, `over` and `won`. Every screen but
`playing` is the same card with other words, and the game behind it is `inert`. Presses are
ignored for half a second after a round ends, because they were meant for the game. Leaving
the window pauses.

## High scores and saving

| Key | Holds |
|---|---|
| `conies-scores` | The top five: `{ name, score, rock }` |
| `conies-save` | `{ rock, score, earned }`: the score at the start of the rock, and the score now |
| `conies-reached`, `-name` | Rocks open, last name used |
| `whack-a-mole-best` | The old game's one best score. Read, never written |

A score goes on the list the moment a journey ends, under the last name used. Signing it only
changes the name, so closing the page at the name box loses nothing. Between equal scores the
older stays ahead. Going on with a journey begins its rock again with `score`, so nothing is
won twice; leaving it for a new one puts `earned` on the list. What is read back is checked,
and if storage is blocked things are remembered until the page is closed.

## Any screen

`fitBoard()` gives the board the largest square there is room for and backs it with the
screen's own pixels. On a phone held upright the pause button has a strip below it; held
sideways the figures stand to the left of the board. Scenery is painted once for each size.

## Bugs fixed in this pass

1. Holding a number key down hit whatever came up in that hole.
2. A press counted only when the button was let go, and only inside a circle smaller than the
   hole's own third of the board. The top of a mole's head was outside it.
3. `Ctrl+1` to `Ctrl+9` played the game and stopped the browser from changing tabs, and
   `Ctrl+P` paused it.
4. The game ran on behind other windows.
5. The board was a fixed 500 pixels and was blurred on phones.
6. Space or Enter pressed in the last moment of a round skipped the result.
7. On a French keyboard the number row did nothing without Shift.

## Tests

`rules.spec.js` covers the rules, the rocks, the balance and storage; `play.spec.js` plays
with mouse and keys and goes through the cards; `conies.touch.spec.js` plays on a phone by
touch alone. `autoRun` in `ui.js` lets them stop the clock and call `tick` themselves. The old
tests were rewritten, since the code that they called has been replaced.

## Assumptions

- "Whack" became "feed". That changes the art and the words, not what the hand does.
- The old game was one round of 30 seconds. Each rock is such a round, and the goal is what
  leads from one to the next.
- There are no lives. A missed goal ends the journey, and it can be tried again from that
  rock with no score. Closing the page in the middle of a rock lets it be played again; that
  is not worth preventing in a game against oneself.
- The old best score becomes a row of the top five, signed "Friend". A cony is worth what a
  mole was, so it can be compared with new ones.
- On a number pad, `7` is still the bottom left cleft, as the numbers on the board say.
- "Cony" in the King James Version is the rock hyrax, and is drawn as one. The Bible does not
  say that conies lived at these twelve rocks. The clefts and goals are made up for the game.
- Verses are from the King James Version, checked by script against a digital copy. Some are
  part of a longer verse, and "…" shows words left out at the beginning.
