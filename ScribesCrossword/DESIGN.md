# Scribe's Crossword: design

## Concept

A crossword whose every answer comes from the Bible, built as the page runs from a bank
of words and clues. There is no losing and no clock: the score is for doing without help.

The name, the clues, the way a grid is built, its three sizes, and Check and Reveal are
kept from the first version. The journey of twelve scrolls, 48 more words, scoring, high
scores, the saved journey and the layouts for phones are new.

## Files

| File | What it holds |
|---|---|
| `words.js` | the 231 answers and their clues |
| `scrolls.js` | the twelve scrolls, and how a grid is built, checked and numbered |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture, and which part of the grid is on show |
| `ui.js` | figures, clues, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen` and `hideOverlay` in `ui.js`. Every move the player makes
goes through `go()` there, which shows it and reads it out.

## Scrolls

| Scrolls | Grid | Words | Longest answer |
|---|---|---|---|
| 1–4 | 9×9 | 8, 9, 10, 11 | 7 |
| 5–8 | 11×11 | 12, 13, 14, 15 | 8 |
| 9–12 | 13×13 | 16, 17, 18, 20 | 9 |

`buildPuzzle(n, seed, avoid)` lays a long word across the middle and then one word after
another where it shares the most letters. `crossingsAt` refuses a place if the word would
run along another, touch one end to end, or put a new letter beside an old one. So every
run of letters on the grid is a word with a clue, which the tests check by reading the
grid. If too few words fit, it starts again with another shuffle, up to 200 times. Most
scrolls take a few milliseconds.

The seed is random, and the last 140 answers are in `avoid`, so words seldom come back.

To add a word, add it to `words.js`. The tests say whether it is sound: letters only, a
clue that does not hold the answer, and short enough for its line on a phone.

## Mechanics

**Writing.** A letter goes in the chosen cell and the cell moves on along the word. At the
end it stays, and no more go in until something is rubbed out or another cell is chosen.
Revealed letters cannot be changed; writing over one only steps on.

**Check** marks stay until the letter is changed. A mistake is paid for once, however
often Check is pressed.

**Reveal** gives the chosen cell or, if that is right, the next one in the word that is
not. If the word is right already it costs nothing.

**Scoring.** See the README. A scroll done with reveals alone pays 0.

**States.** `menu`, `playing`, `cleared` (the card between scrolls) and `over`, with `won`
for the last scroll. `underway` says whether there is a journey to go on with.

## Screen

The grid is cut to the cells in use and fitted to the room there is, in whole cells. A
cell is never less than 30 pixels. If the grid is then too large, `view` is the part on
show: it follows the chosen word, and can be dragged. It keeps still when a cell is tapped, so that a
second tap finds the same one.

- **Wide windows**: the clues are always beside the grid.
- **Upright phones and tablets**: grid, clue, letters, tools. The Clues button opens the lists.
- **Phones held sideways**: the grid on the left and the rest on the right.

Wrong letters are struck through and revealed ones underlined, so neither is told by
colour alone. `#live` tells a screen reader what was done, the clue, and what is in the cell.

## Saves

| Key | Value |
|---|---|
| `scribes-crossword-scores` | the top five: `[{ name, score, scroll }]` |
| `scribes-crossword-name` | the last name used |
| `scribes-crossword-points` | the most each scroll has paid |
| `scribes-crossword-journey` | `{ scroll, score, seen, words, letters, fixed, wrong, mistakes }` |

The words are saved with their places, not the seed, so a scroll in hand survives changes
to the bank or the builder. `rebuildPuzzle` takes them only if they make a sound
crossword; otherwise another is built. If the browser blocks storage, saves last as long
as the page.

A top five score nobody signs, or a journey dropped for a new one, is kept under the last
name used. A journey changed in another tab is taken up from there.

## Bugs fixed

- "Built fresh each time" was not so: the seed began at 1 on every visit, so everyone got
  the same scrolls in the same order.
- On a phone the grid, the clue and the letters did not fit one screen, and the touch
  layer that every game needs was missing.
- Reset set the count of revealed letters back to nothing. Reset and New Scroll dropped
  the letters without asking.
- Reveal was counted even when the letter was right already.
- A letter key held down filled the whole word.
- `Tab` was caught everywhere, so the buttons could not be reached by keyboard. It now
  goes on to them after the last word, and `Shift`+`Tab` before the first.
- Check's marks went after three seconds and were told by colour alone.
- The grid was blurred on sharp screens.
- Several verses in the clues were misquoted, and a few clues were wrong: the widow was
  given one mite, not two.

## Assumptions

1. **The name stays.** It is not a trademark.
2. **Every scroll can be chosen from the start**, as all three sizes always could. Starting
   later means fewer scrolls to score in, so it is no advantage.
3. **The letters on the screen are now in typewriter order**, as on a phone's own
   keyboard. They were in alphabetical order.
4. **`Esc` opens the menu**, as in the other games. It used to choose no cell, which had
   no use.
5. **A right word is still announced**, as before, so a last letter can be found by trying
   them all. That is left to the player.
6. **No jump to the next word** when one is finished, as before.
7. **Verses are from the King James Version**, some shortened.
