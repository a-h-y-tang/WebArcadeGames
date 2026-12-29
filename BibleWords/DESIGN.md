# Bible Words: design

## Concept

A word-deduction game. The player looks for a hidden five-letter Bible word in six tries, and is
told after each which letters are right. The words are arranged in twelve scrolls from Genesis to
Revelation, and each is followed by the verse it was taken from, so a player learns some Scripture
along the way.

## Mechanics

- A game goes through the scrolls in order. Each hides three of its six words. The words of the
  last visit to a scroll are drawn only after the other three, so two games running show all six.
- Exact places are marked first. A letter is then marked "elsewhere" only while the answer has
  copies of it left.
- **Points:** `100 × (7 − tries)`, halved if the verse was asked for. A finished scroll adds 100
  for each lamp. The most a full game can bring is 25,200.
- **Lamps:** three. A miss puts one out. A scroll without a miss lights one again, up to three.
- **Levels:** the choice of words makes the later scrolls harder, not a change of rules: light and
  earth come first, tares, Silas and Alpha last.
- **Streak:** words found in a row, over all games. It earns no points. A miss ends it, and so does
  starting a new game over a word already begun.

## Controls

See the table in [README.md](README.md). The board has the same keys on every device.

## Code

Plain scripts, loaded in this order. Only `ui.js` touches the page.

| File | Holds |
|---|---|
| `words.js` | `WORDS`, the set of words that may be guessed |
| `scrolls.js` | `SCROLLS`: names, words, references and verses |
| `scores.js` | Storage: scores, streaks, scrolls reached. Checks all it reads |
| `game.js` | The rules, on one `game` object, and saving it |
| `ui.js`, `style.css` | Board, keys, menus and input |

`game.phase` goes `menu` → `guess` → `told` (the verse is shown) → `guess` … → `over`.

The board is made of page elements, not a canvas. Letters stay sharp at any size, the browser does
the layout, and a screen reader can read rows and keys. `--tile` in `style.css` is the largest tile
that leaves room for the rest. In low, wide windows the keys go beside the tiles.

### Storage

| Key | Holds |
|---|---|
| `biblewords-scores` | Top five: `{ name, score, scroll }` |
| `biblewords-save` | The game in hand, written after every key |
| `biblewords-reached`, `-last`, `-name` | Scrolls open, words last drawn, last name used |
| `wordguess-streak`, `wordguess-best` | Streak and longest streak, under the first version's keys |

A save that does not make sense is ignored. If storage is blocked, the game remembers things until
the page is closed. A finished game stays saved until its score has been dealt with, so closing the
page at the name box loses nothing.

### Tests

`rules.spec.js` tests the rules, `bible-words.spec.js` the page on a computer and
`bible-words.touch.spec.js` on a phone. `startGame(scroll, words)` starts with known words. Most
tests ask for reduced motion, because turning tiles cost a second a guess.

## Bugs fixed from the first version

- The menu was headed "Word Guess".
- The list of 567 words refused common ones such as *slate*, *lemon* and *tiger*.
- `Ctrl+R` and other shortcuts typed a letter.
- Reloading before the last guess saved a streak from a miss.
- The game did not start with storage blocked, and a damaged streak showed as `NaN`.
- The same word could come twice running.
- White on light green and gold was hard to read, and only the colour told them apart.
- Nothing on the canvas could be read by a screen reader.

## Assumptions

- Verses are quoted from the King James Version, which is in the public domain in most countries.
  Some are shortened, and "…" shows words left out of the middle. They were checked by script
  against a digital copy.
- A game now ends, at the twelfth scroll or the third miss, because a high score needs an end.
- The old saved "best" was a streak and not a score, so it stays the longest streak.
- Leaving the result without saving a name still keeps a top five score, under the name in the box
  or "Friend".
- Coarse words were left out of the word list by hand. Guessing one only brings "not in the word
  list".
- A new game over one in hand has to be asked for twice, because it cannot be undone.
