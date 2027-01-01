# Klondike Solitaire: design

## Concept

The patience game Klondike, turning one card at a time with no limit on going through the
stock. Most of the cards start face down, so it is a game of uncovering them.

The rules are as they were. The twelve deals, scores, hints, undo, restart, dragging,
keyboard play, saving and the layout for phones are new.

## Files

| File | What it holds |
|---|---|
| `rules.js` | cards, dealing and moves |
| `solver.js` | the search for a way to win |
| `deals.js` | the twelve deals, and how a random one is chosen |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the game in hand and its score |
| `ui.js` | the cards on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`. The layout, menus and saves
follow FreeCell's.

## Mechanics

**Positions.** A position is the columns, how many cards of each are face down, the stock,
the waste, and how many cards of each suit are home. `play` returns a new position, or
null if the move is against the rules.

**Moves.** A move is `[from, to, count]`. The game keeps the list of moves, and the
position is always what the rules make of that list. Undo, restart and loading a save
each replay it. Moves made at one stroke, as by Auto, are undone at one stroke.

**Auto.** A card is safe to send home when no card still out could need it: every home of
the other colour is within one rank of it, and the other home of its colour within three.
Aces and twos are always safe. Once every card is face up the game cannot be lost, so
Auto plays it out.

**Dealing.** A game's number seeds the same shuffle as before, so old numbers deal the same
cards. Random deals are drawn from 1 to 1,000,000 until the solver finds one it can win,
which takes about 20 ms a try and succeeds for three in four.

## The solver

It knows what the face-down cards are. As the stock can be gone through without limit, any
card in it can be had at any time. The search therefore treats the stock and waste as a
set, and the turns are put in afterwards.

It is a beam search: all the positions one step on are found, the best looking `width` are
kept, and so on. Searching the best looking position first, whatever its depth, won far
fewer deals for the same work, as it dwelt on one part of the tree. Four passes are made,
narrow and then wide, with two ways of judging a position.

More than half the moves of a win only turn the stock. A hint therefore names the card to
turn to, and is charged once however many turns that takes.

If no position was ever left out and none is a win, there is certainly no way. That is how
a hint can say so, and how the status line sees a game that is plainly lost.

Measured in Node on a desktop:

| | |
|---|---|
| New deals won, two narrow passes | 74% |
| New deals won, all four passes | 80% |
| A hint partway through one of the twelve | 12 ms, at worst 0.3 s |
| Such hints with a definite answer | 94% |

## The twelve deals

A throwaway script played 1,200 deals many times each, seeing only what a player sees and
following simple habits with a little chance. How often it won is a deal's measure. All
twelve can be won, and the tests prove it.

| Deal | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Won by the script, % | 100 | 93 | 86 | 77 | 70 | 64 | 51 | 47 | 32 | 20 | 14 | 5 |

## Screen

Every card and every empty place is a button, so the keyboard and screen readers can use
them. Tab stops at one of them, and the arrows move between them. A face-down card gives
its rank to nobody. All sizes come from `--w`, the largest card width that fits. A long
column closes up to stay on the board, and its labels shrink to match. In a short, wide
window the figures and buttons move beside the cards.

## Saves

| Key | Value |
|---|---|
| `solitaire.game` | the game in hand; see `game` in `game.js` |
| `solitaire.wins` | the fewest moves each of the twelve was won in, which also says which are open |
| `solitaire.best` | the fewest moves any game was won in, kept from the older version |
| `solitaire.scores` | the top five: `[{ name, score, deal }]`, with deal 0 for a random one |
| `solitaire.name` | the last name used |

If the browser blocks storage they last as long as the page. Saved moves go through the
rules again, so a damaged save cannot break the board. A top five score is kept the moment
a game is won, under the last name used, and signing it changes the name. If another tab
moves the game on, this one goes to the menu and reads it again.

## Bugs fixed

- A long column ran off the foot of the board, where its cards could not be seen or
  clicked: 13 cards on 6 face-down ones needed 852 pixels, and the board was 700 high.
- `N` and **New Game** threw away a game in progress without asking, and closing the page
  lost it. `Ctrl+N` and `Cmd+N` dealt a new game too, where the browser let them through.
- Some deals could never be won, and nothing said so.
- A move that was refused gave no reason.
- On a phone the whole table was shrunk to fit, which made the cards small.

## Assumptions

1. **The name stays.** Klondike and solitaire are the common names of the game. Classic
   card games may stay unthemed, so only the names of the deals and the verses are themed.
   The verses are from the King James Version, some shortened.
2. **Hints look under the cards.** A hint that did not could lead into a lost game. Each
   costs 50 points.
3. **Each win is scored by itself**, not added over the twelve. One deal is a sitting.
4. **An undo counts as a move**, so looking ahead pays.
5. **Restarting is free, but hints stay charged.** Dealing again from the menu starts
   clean.
6. **Time is not scored**, as before. It runs only while the game is in view.
7. **A lost game does not end.** Undo and Restart are there.
8. **Each suit has its own home.** Before, an ace could start any of the four, though each
   was marked with a suit. A card dropped on any of them goes to its own.
