# Hard Questions: design

## Concept

The code-breaking game of the first version, under a name of its own. "Mastermind" is the trademark
of a board game, so the name had to go. The rules stay. The pegs are now precious stones, and the
twelve levels follow 1 Kings 10, where the queen of Sheba "came to prove him with hard questions".
Each finished question shows the verse it is named after.

## Mechanics

- A guess gets one sign for each stone in place and another for each right stone elsewhere. Stones
  in place are counted first, and no stone counts more often than the hidden row has it.
- The signs never say which stone they are for.
- A row that is not full, or that was already asked, is refused and costs nothing.
- **Points:** `100 × question number + 50 × guesses left`, halved by a hint. After the twelfth
  question, 500 for each chance left. A full game brings at most 14,200.
- **Chances:** three. A miss costs one, and the question comes again with another row.
- **Hint:** opens a place that the last guess had wrong, or any place before the first guess.

| # | Places | Stones | Repeats | Guesses | Possible rows |
|---|---|---|---|---|---|
| 1 | 3 | 5 | no | 8 | 60 |
| 2 | 4 | 5 | no | 9 | 120 |
| 3 | 4 | 6 | no | 9 | 360 |
| 4 (classic) | 4 | 6 | yes | 10 | 1,296 |
| 5 | 4 | 6 | yes | 8 | 1,296 |
| 6 | 4 | 7 | yes | 9 | 2,401 |
| 7 | 4 | 8 | yes | 9 | 4,096 |
| 8 | 5 | 6 | no | 9 | 720 |
| 9 | 5 | 7 | no | 9 | 2,520 |
| 10 | 5 | 8 | no | 10 | 6,720 |
| 11 | 5 | 7 | yes | 10 | 16,807 |
| 12 | 5 | 8 | yes | 10 | 32,768 |

A simulated player who only makes guesses that fit every sign so far never needed more than eight,
in 60 games of each question. Its average rose from 3.3 guesses to 5.9.

## Controls

See the table in [README.md](README.md). The same buttons are on the page on every device.

## Code

Plain scripts, loaded in this order. Only `ui.js` touches the page.

| File | Holds |
|---|---|
| `questions.js` | `STONES` (names, colours, shapes) and `QUESTIONS` (rules and verses) |
| `scores.js` | Storage and the top five. Checks all it reads |
| `game.js` | The rules, on one `game` object, and saving it |
| `ui.js`, `style.css` | Board, menus and input |

`game.phase` goes `menu` → `ask` → `told` (row and verse are shown) → `ask` … → `over`.

The board is made of page elements, not a canvas. The browser does the layout, stones are small SVG
drawings that stay sharp at any size, and a screen reader can read rows and signs. `--row-h` in
`style.css` is the tallest row that leaves room for the rest. The row being laid is always tall
enough for a finger. In low, wide windows the stones go beside the rows.

Stones and places answer when a finger goes down, because a browser sends no click for the second of
two thumbs. The button after a question stays shut for half a second, so that pressing Check twice
does not skip the verse.

### Storage

| Key | Holds |
|---|---|
| `hardquestions-scores` | Top five: `{ name, score, question }` |
| `hardquestions-save` | The game in hand, written after every move |
| `hardquestions-name` | The last name used |

A save that does not make sense is ignored. If storage is blocked, the game remembers things until
the page is closed. A finished game stays saved until its score has been dealt with, so closing the
page early loses nothing: the next visit opens at the name box.

### Tests

`rules.spec.js` tests the rules, `hard-questions.spec.js` the page on a computer and
`hard-questions.touch.spec.js` on a phone. `startGame(question, code)` starts with a known hidden
row. The first version's tests drove its canvas, so they were replaced. The rules they covered are
in `rules.spec.js`.

## Bugs fixed from the first version

- `Ctrl+1` and other shortcuts laid a peg, and on the menu any key at all started a game.
- The board had a fixed size and did not fit a low window.
- The canvas was blurry on phones, and a screen reader could read nothing on it.
- Pegs differed only in colour. The peg for "right place" was near-black on a near-black board.
- A wrong peg could only be mended by deleting all that came after it.
- The same row could be asked twice, wasting a guess.

## Assumptions

- The folder and the catalogue id stay `Mastermind` / `mastermind`, so links still work.
- The Bible does not say what the queen asked. The puzzle is only a game played around the story,
  and nothing in it is presented as one of her questions.
- Stones are named after some of those in Exodus 28:17–20. Their colours are chosen to be told
  apart, since nobody is sure what the ancient names meant.
- Verses are from the King James Version, some shortened. "…" shows words left out. They were
  checked by script against a digital copy.
- All twelve questions are open from the start, so that players of the classic game can go straight
  to it. Starting later earns less.
- `Esc` cleared the row in the first version. It now opens the menu, as in the other games, and
  `Delete` clears the row.
- Leaving the result without saving a name still keeps a top five score, under the name in the box
  or "Friend".
- Starting a new game over one in hand loses its points, so it has to be asked for twice.
