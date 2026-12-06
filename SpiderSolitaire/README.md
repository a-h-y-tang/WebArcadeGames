# Spider Solitaire

The big two-deck patience: 104 cards, ten columns, and eight King-to-Ace suit
sequences to build. Plain HTML5 canvas and JavaScript — no build step, no
dependencies.

![Spider Solitaire screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser and press **New Game** (or any key).

Fifty-four cards are dealt into ten columns — only the bottom card of each is
face up — and the other fifty wait in the stock as five rows of ten.

| Input | Action |
|---|---|
| Click a face-up card | pick up the run that starts there |
| Click a column | drop the run you are holding |
| Click the held run again | put it back down |
| Double-click a card | send that run to the best column automatically |
| Click the stock (top right) | deal a row of ten |
| `D` | deal a row |
| `U` | undo |
| `N` | new game |

### The rules

- Cards come away in **runs**: a tail of face-up cards of the **same suit** in
  descending order (9♠ 8♠ 7♠). A single face-up card is always a run.
- A run lands on any card **one rank higher, of any suit**, or on an empty
  column. Suit matters when you pick cards up, never when you put them down.
- Uncovering a face-down card turns it over. While you are holding a run, every
  column that would take it is outlined.
- Complete a King-to-Ace run in one suit and those thirteen cards are gathered
  up. Gather all eight and you have won.
- The stock deals one card onto **every** column, so it is refused while any
  column stands empty — clear a column only when you are ready to fill it.

If the board runs out of moves with the stock empty, the game says so — undo
and try another line, or deal a new one.

### Difficulty

The **Suits** button chooses how many suits the two decks are built from:

| Suits | What you get |
|---|---|
| 1 | eight packs of spades — gentle, every card stacks on every card |
| 2 | spades and hearts — the classic game |
| 4 | two full decks — hard |

Changing the difficulty deals a fresh board. **Deal №** in the header is the
game number: the same number always deals the same board.

### Scoring

Spider's traditional scoring: **500 points to start, −1 for every move, +100
for every completed sequence**. **Undo** steps back as far as you like and
gives the points back with it. Your best score is kept in the browser's
`localStorage`.

## On a phone

The shared touch layer scales the board to the screen, turns taps into clicks
and double-taps into double-clicks, and adds **Undo** and **Deal** buttons.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test SpiderSolitaire/tests/
```

`tests/spider-solitaire.spec.js` covers the deal, the rules, the stock, undo,
scoring and the mouse; `tests/spider-solitaire.touch.spec.js` plays the game by
touch on an emulated iPhone. `DESIGN.md` explains how the code is put together.
