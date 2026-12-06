# Spider Solitaire — design notes

## Game concept

Spider Solitaire is the big two-deck patience game: 104 cards, ten tableau
columns, and eight suit sequences to build from King down to Ace. It is the one
classic solitaire the collection was missing — Klondike, FreeCell, Pyramid, Golf
and TriPeaks are all here, but none of them is a Spider, and no open pull
request proposes one.

The whole game is one HTML5 canvas plus a small HUD. No build step, no
dependencies, no network: open `index.html` and play.

Difficulty is chosen by **how many suits** the two decks are built from:

| Suits | Deck contents | Feel |
|---|---|---|
| 1 | eight copies of A–K of spades | gentle — every card stacks on every card |
| 2 | four copies each of spades and hearts | the classic middle game |
| 4 | two full 52-card decks | the hard game |

## Mechanics

### The deal

- 54 cards go to the tableau: six each to columns 0–3, five each to columns 4–9.
  Only the last card of each column is face up.
- The remaining 50 cards stay in the stock as five rows of ten.

Deals are produced by a seeded linear-congruential shuffle (`dealGame(seed,
suits)`), so a game number always reproduces exactly the same board. The tests
rely on this; the player sees the game number in the HUD.

### Moving cards

- A **movable run** is the tail of a column whose cards are all face up and form
  a descending, *same-suit* sequence (9♠ 8♠ 7♠). A single face-up card is always
  a run of one.
- A run drops onto a card **one rank higher of any suit**, or onto an empty
  column. Suit only matters for picking a run up, never for putting it down —
  that is what makes Spider Spider.
- Uncovering a face-down card turns it face up.
- As soon as a column ends in a complete same-suit King-to-Ace sequence, those
  thirteen cards are gathered into the finished pile and scored.

### The stock

Tapping the stock deals one face-up card onto every column. Standard rule: a
deal is refused while any column is empty, so you cannot park the board and keep
dealing. Five deals empty the stock.

### Scoring

Spider's traditional scoring: **500 at the start, −1 for every move, +100 for
every completed sequence**, so the score is always
`500 − moves + 100 × sequences`. Eight sequences wins; the best score is kept in
`localStorage`.

### Undo

Every action (a run move, a stock deal) pushes a deep snapshot of the position
onto a history stack first, so **Undo** steps back through the whole game,
restoring the move count and therefore the score with it.

## Controls

| Input | Action |
|---|---|
| Click a face-up card | pick up the run that starts there |
| Click a column (or its cards) | drop the held run there |
| Click the held run again | put it back down |
| Double-click a card | send that run to the best column automatically |
| Click the stock pile | deal a row of ten |
| `D` | deal a row |
| `U` | undo |
| `N` | new game |
| Any key on the title/win screen | new game |

On a phone the shared `shared/touch-controls.js` layer maps taps to clicks,
double-taps to double-clicks, and adds **Undo** and **Deal** buttons; the hint
wording switches from "click" to "tap".

## Code shape

`game.js` is a single classic (non-module) script, like the other card games
here, so the Playwright tests can reach the state and the rule functions as page
globals.

- **State** — `tableau` (10 arrays of `{rank, suit, faceUp}`), `stock`,
  `completed` (the suits of the finished sequences), `moves`, `selection`,
  `history`, `state` (`idle` / `running` / `won`), `suitCount`, `gameNo`.
- **Rules** — `isRun`, `movableRun`, `tableauAccepts`, `moveRun`, `canDeal`,
  `dealRow`, `collectCompleted`, `bestDestination`, `autoMove`, `hasMove`,
  `undo`, `score`, `isWon`. All of them are pure-ish functions over that state and
  return `true`/`false` rather than throwing, which is what the tests assert on.
- **Rendering** — `render()` redraws the whole canvas; `cardY(col, k)` gives a
  card's y position, and `isDropTarget(col)` marks, with a dashed outline, every
  column that would take the run currently held. Long columns compress their fan so a column of twenty-odd
  cards still fits the canvas, and `hitTest` uses `cardY`, so clicks keep
  working whatever the fan.

### Layout

744 × 672 canvas. The top row holds the finished sequences on the left and the
stock on the right; the ten columns start below it. Face-down cards fan by 12px
and face-up cards by 26px, scaled down per column when a column would overflow.

## Assumptions

Decisions taken without asking, as the brief requires:

- **No Bible theme.** `CLAUDE.md` asks for a Christian theme "wherever a game
  can sensibly take one" but explicitly exempts "classic board and card games …
  when a theme would only be decoration". Spider is a pure card-logic game and
  its five sibling solitaires in this repo are unthemed, so it stays unthemed and
  keeps the standard name. Nothing in it touches gambling: there are no stakes,
  no wagers and no money — it is patience, like the FreeCell already shipped.
- **Two suits is the default difficulty**, the usual middle setting; the suit
  selector offers 1, 2 and 4 and starts a fresh deal when it changes.
- **Click-then-click, not drag.** The other card games in the collection select
  and place with two clicks, which also works unchanged under the shared touch
  layer, so Spider does the same rather than inventing drag-and-drop.
- **A deal is one move** for scoring, and undoing it gives the point back.
- **No automatic "safe" collection.** Completed King-to-Ace sequences are
  gathered automatically (they can never be useful again), but nothing else is
  auto-played, so the player keeps full control.
- **A stuck board is announced, not ended.** When the stock is empty and
  `hasMove()` finds nothing, the overlay says so but the game stays `running`,
  so Undo can still walk the position back instead of forcing a new deal.
- **Best score, not best time.** Spider games are long and often unwinnable;
  score is the meaningful record, so the HUD keeps the best score and no clock.
