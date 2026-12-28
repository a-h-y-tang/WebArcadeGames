# Noah's Ark Pairs: design

## Concept

The classic game of pairs, set in Genesis 6 to 9. The animals come two by two, the
rain falls, and the last board is played under the rainbow. A skilful player is one
who remembers, so the score measures remembering rather than luck.

## Mechanics

### Boards

`BOARDS` in `rules.js` lists twelve boards. Each has a number of pairs (4 to 20), the
shape of its grid, the groups its pictures come from, a sky and a verse (King James
Version). The pictures are drawn at random from those groups each time. A narrow group
is harder than its size suggests: boards 2 and 8 are all cattle and other farm animals,
where a ram, a goat and a sheep must be told apart.

### Turning cards

`turnOver(board, i)` is the whole rule. It changes the board and says whether the card
was a first card, a pair or a miss. A missed pair is turned back after 900 ms, or by
turning the next card once 250 ms have passed. Before that, the third card of a quick
triple tap is ignored.

### Slips and points

A miss is a slip if the first card's partner had been seen, or the second card had
been. `boardPoints()` gives 100 a pair less 25 a slip, with a floor of 20 a pair.
Scoring by moves alone, as the game used to, mostly rewards a lucky deal.

### Voyages and high scores

A voyage is all twelve boards in order. It is saved after every card, with the deck,
the cards seen and the card just turned, so reloading the page gives neither a new
deal nor a free look. A board in a voyage cannot be restarted.

The list holds five scores, ranked by points, then time, then age. Time counts only
while a board is in play. A score that makes the list asks for a name; the voyage stays
saved, marked `over`, until the name is in.

## Controls

| Input | Action |
|---|---|
| Click or tap | Turn a card |
| Arrow keys, then Enter or Space | Move between cards, turn one |
| `P` or `Esc` | Pause and resume |

## Layout

The cards are buttons in a CSS grid, not a canvas, so they stay sharp at any size and
work with a keyboard and a screen reader. `fitBoard()` makes them as large as the space
allows. On a wide screen the grid lies on its side, with rows and columns swapped, so
that a card keeps the same neighbours when a phone is turned. It changes only if the
cards would grow by 15%, so small changes in the window do not move them.

In a short, wide window the counts go in a column beside the cards.

## Code layout

| File | Contents |
|---|---|
| `rules.js` | The pictures, the boards, dealing, turning and points; never touches the page |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | State, panels, drawing, fitting and input |
| `tests/noahs-ark-pairs.spec.js` | Boards, turning, slips, keyboard, pausing, screen readers |
| `tests/voyage.spec.js` | Title, voyages, saves, high scores, window sizes |
| `tests/noahs-ark-pairs.touch.spec.js` | Play on an emulated phone |

`state` is `title`, `playing`, `paused` or `cleared`. One card (`showPanel()`) serves as
title, result, board list, name form and high scores; while it is up, the board behind
it is `inert`. State lives on the global scope, as in the other games here, so that the
tests can drive the game directly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `noahsarkpairs-run` | The voyage in hand |
| `noahsarkpairs-scores` | The top five |
| `noahsarkpairs-name` | The last name signed |
| `noahsarkpairs-bests` | Fewest moves for each board |
| `noahsarkpairs-progress` | Highest board reached |
| `memory-match-best` | The best from the old single-board game. Read only; it counts for board 3, which has the same eight pairs |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. The game did not start in a browser that blocks storage.
2. A damaged best was shown as `NaN`, and no win could then replace it.
3. The winning panel covered the last pair before it could be seen.
4. Every miss made the player wait, however quickly they wanted to go on.
5. Pausing just after a miss left both cards on show for as long as you liked.
6. Time ran on while the page was in the background, all added at once on return.
7. `Ctrl+P` paused the game as well as printing.
8. The board was a fixed 500 x 500 picture: blurred on phones, cut off in short windows,
   and nothing in it could be read by a screen reader.

## Assumptions

- **"Home screen" is the game's title screen.** The high scores are one press away
  there. The game browser has no place for scores.
- **Only voyages go on the list.** Single boards are for practice.
- **Starting from a card you know, whose partner you have not seen, is no slip.** It
  wastes a look but forgets nothing.
- **Points of an unfinished board do not count** when a voyage is ended early.
- **Names are up to twelve characters**; a blank one becomes "Pilgrim".
- **One pair of each kind is shown.** Genesis 7:2 takes the clean animals by sevens,
  which would not make a game of pairs.
- **Food has a board of its own**, from Genesis 6:21, for variety.
- **The order of difficulty follows the number of pairs.** It has not been play-tested.
- **The pictures are the device's own emoji**, so they look a little different on each.
