# Blue, Purple and Scarlet: design

## Concept

A game of spotting patterns. Pieces of embroidery lie on the table, and three of them
make a trio when each feature is alike on all three or different on all three. Trios are
woven into the cloths of the tabernacle, whose colours in Exodus are blue, purple and
scarlet.

The game was called Set, which is a trademark, and was one untimed deal of 81 cards with
a best score. The rule for a trio is the same. The theme, the twelve works, threads,
scoring, saving and high scores are new. The folder and the catalogue id keep the old
name, so links still work.

## Files

| File | What it holds |
|---|---|
| `pieces.js` | the features, the rule for a trio, and names in words |
| `works.js` | the twelve works, and dealing a fair table for one |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the journey and its score |
| `art.js` | the pieces as SVG |
| `ui.js` | the table on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Pieces.** A piece is a number from 0 to 80. Its four digits in base 3 are its number,
colour, shape and stitch. Three pieces make a trio when each digit adds up to a multiple
of 3, so any two pieces have exactly one third.

**Works.** The first works leave features out, to teach the rule, and later ones add a
twist:

| Work | Features | Pieces | Trios to find | Trios on the table | Twist |
|---|---|---|---|---|---|
| 1 | colour, shape | 6 | 4 | any | |
| 2 | and number | 9 | 5 | any | |
| 3 | colour, shape, stitch | 9 | 6 | any | |
| 4 | all four | 12 | 6 | 4 or more | |
| 5 | all but colour; all blue | 9 | 6 | 1 or 2 | |
| 6 | all four | 12 | 7 | 3 or more | asked for |
| 7 | all four | 12 | 7 | 3 or more | marked piece |
| 8 | all four | 12 | 8 | 2 or 3 | asked for |
| 9 | all four | 12 | 8 | 2 or 3 | marked piece |
| 10 | all four | 12 | 8 | 1 | |
| 11 | all four | 12 | 9 | 1 or 2 | marked piece |
| 12 | all four | 12 | 10 | 1 or 2 | asked for |

**Asked for.** One feature is asked for alike or different, such as "three different
shapes". It is the choice that fewest trios on the table meet, and at least one does.
Any trio still counts; the one asked for pays more.

**Marked piece.** The trio must have the marked piece, which always belongs to one.

**Dealing.** There is no deck to run out. New pieces are drawn from all those of the work
that are not on the table, leaving out the three just taken. `dealTable` draws up to 200
times for the number of trios the work wants and keeps the nearest. If none has a trio,
it puts down the third of two pieces already there. So there is always a trio.

**Threads.** A journey starts with three. A wrong trio costs one, and a finished work
gives one back, up to five. When they run out the journey is over. Without this, guessing
would be free.

**Clock.** Only the quick pay depends on it. It stops when the menu is up or the page is
hidden, and the pieces are covered then. It is saved, so a reload does not wind it back.

**Hints.** Each lights one more piece of a trio, preferring one with the pieces already
picked. A hint lowers what the trio pays instead of the score, so it is never free.

**States.** `menu`, `playing`, `finished` (the card between works) and `over`, with `won`
for the last work. `underway` says whether there is a journey to go on with.

## Screen

The pieces are buttons with SVG faces, so the keyboard and screen readers can use them.
`fitBoard` picks the number of columns that makes the pieces largest in the space the
grid leaves. In a short, wide window the figures and tools move beside the table.

Blue and purple are hard for some people to tell apart. They differ in lightness as well,
and **Colour letters** on the menu prints B, P or S on every piece.

## Saves

| Key | Value |
|---|---|
| `setgame-journey` | the `game` object: work, table, cloth, threads, score, clock and hints |
| `setgame-tops` | the most each work has paid, which also says which are open |
| `setgame-scores` | the top five: `[{ name, score, work }]` |
| `setgame-name` | the last name used |
| `setgame-letters` | whether colour letters are on |

If the browser blocks storage they last as long as the page. A save is checked before it
is used, and one that this game could not have made is put aside. A top five score is
kept the moment a journey ends, under the last name used, and signing it changes the
name. A journey dropped for a new one is kept the same way.

The saved journey is the one to trust. If another tab changes it, or the browser brings
back an old copy of the page, the game goes to the menu and reads it again.

## Bugs fixed

- Every trio taken moved the other pieces to new places. Now only its own three change.
- The board was a fixed 600×400, and its pieces changed size when more were dealt.
- A wrong trio gave no reason, and cost nothing when the score was zero.
- Hints were free, so holding `H` played the game.
- `H` was taken from the browser even with `Ctrl` or `Cmd` held.
- Pieces could not be picked from the keyboard or by a screen reader.
- A click anywhere on the board after the game had ended started a new one.

## Assumptions

1. **The best score of the old game is not carried over.** It was on another scale. It
   stays in the browser under `set-best`, unread.
2. **The shapes are chosen for their outlines.** Pomegranates and bells are on the hem of
   the robe (Exodus 28:33). Almonds are on the lampstand (25:33), not on the cloths. The
   bells of the hem were gold; here every shape comes in all three colours.
3. **The order of the works is the game's own.** So are names such as "The Spinning".
4. **The verses are from the King James Version**, some shortened. They were written from
   memory and should be read against a Bible once.
5. **Starting from a later work is allowed to reach the high scores.** It means fewer
   works to score on.
6. **The branch is the one assigned to the session**, not one named after the game.
