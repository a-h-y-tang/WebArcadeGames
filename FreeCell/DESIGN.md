# FreeCell: design

## Concept

The patience game FreeCell: all 52 cards face up in eight columns, four free cells to
hold cards, and four homes to build from ace to king. Nothing is hidden, so it is a game
of planning.

The rules are as they were. The twelve deals, scores, hints, undo, restart, dragging,
keyboard play, saving and the layout for phones are new.

## Files

| File | What it holds |
|---|---|
| `rules.js` | cards, dealing, moves, and the search for a way to win |
| `deals.js` | the twelve deals, and how a random one is chosen |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the game in hand and its score |
| `ui.js` | the cards on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Positions.** A position is the columns, the cells and how many cards of each suit are
home. `play` returns a new position, or null if the move is against the rules. `fault`
says which rule, and the status line puts that into words.

**Moves.** A move is `[from, to, count]`. The game keeps the list of moves, and the
position is always what the rules make of that list. Undo, restart and loading a save
each replay it. Moves made at one stroke, as by Auto, are undone at one stroke.

**Moving a run.** With `c` empty cells and `e` empty columns, `(c + 1) × 2^e` cards can
move at once. A column being moved to does not count as empty.

**Auto.** A card is safe to send home when both cards of the other colour one rank lower
are home, as nothing can then need it to lie on. Aces and twos are always safe.

**Dealing.** Deals use Microsoft's numbered shuffle, so a number is the same game here as
elsewhere. Random deals are drawn from 1 to 1,000,000, leaving out the eight that cannot
be won. `findWay` tried every position it could reach in each of the eight and found no win.

**The twelve deals.** A throwaway script tried about 1,700 numbers with fewer free cells
than the game gives. A deal's hardness is the fewest cells `findWay` could win it with,
having ruled out one fewer. The game itself always has four.

| Deals | Cells needed |
|---|---|
| 1–2 | none |
| 3–5 | 1 |
| 6–8 | 2 |
| 9–10 | 3 |
| 11–12 | 4 |

**Hints.** `findWay` looks first at the positions that seem nearest to won. It ignores the
order of the columns and cells, and sends safe cards home at once. It stops after 20,000
positions, about a quarter of a second on a desktop. On 150 games in a row it found a way
in all but five. The way it finds is kept while it is followed, so that one hint cannot
undo the last.

**States.** `menu`, `playing` and `won`.

## Screen

Every card and every empty place is a button, so the keyboard and screen readers can use
them. Tab stops at one of them, and the arrows move between them. All sizes come from
`--w`, the largest card width that fits. A long column closes up to stay on the board, and
its labels shrink to match. A tall window spreads the cards out. In a short, wide one the
figures and buttons move beside the cards.

## Saves

| Key | Value |
|---|---|
| `freecell-game` | the game in hand; see `game` in `game.js` |
| `freecell-wins` | the fewest moves each of the twelve was won in, which also says which are open |
| `freecell-best` | the fewest moves any game was won in, kept from the older version |
| `freecell-scores` | the top five: `[{ name, score, deal }]`, with deal 0 for a random one |
| `freecell-name` | the last name used |

If the browser blocks storage they last as long as the page. Saved moves go through the
rules again, so a damaged save cannot break the board. A top five score is kept the moment
a game is won, under the last name used, and signing it changes the name. If another tab
moves the game on, this one goes to the menu and reads it again.

## Bugs fixed

- A double click on a covered card sent home the card at the foot of its column instead.
- Any key on the win screen, even `Shift` or `Tab`, dealt a new game.
- **New Game** threw away a game in progress without asking, and closing the page lost it.
- A random deal could be one of the few that cannot be won.
- A move that was refused gave no reason, and a player with no moves left was not told.
- `A` swept cards home even with `Ctrl` or `Cmd` held.
- The game did not start when the browser blocked storage.

## Assumptions

1. **The name stays.** FreeCell is the common name of the patience game, as Klondike is.
   Classic card games may stay unthemed, so only the names of the deals and the verses are
   themed. The verses are from the King James Version, some shortened.
2. **Each win is scored by itself**, not added over the twelve. One deal is a sitting.
3. **An undo counts as a move**, so looking ahead pays.
4. **Restarting is free, but hints stay charged.** Dealing again from the menu starts
   clean.
5. **Cards do not come back from home.** The old README said they could be picked up, but
   the game never allowed it.
6. **Time is not scored**, as before. It runs only while the game is in view.
7. **Being stuck does not end the game.** Undo and Restart are there.
