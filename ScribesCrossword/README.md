# Scribe's Crossword

> This Ezra went up from Babylon; and he was a ready scribe in the law of Moses.
> — Ezra 7:6

Twelve crosswords in which every answer comes from the Bible: people, places, books and
things. They grow from eight words to twenty, and are built afresh each time.

Open `index.html` in any browser. There is no build step and no server.

![Scribe's Crossword](screenshot.png)

## How to play

- Read a clue and write its answer in the numbered cells. The number in brackets is how
  many letters it has.
- Where two words cross they share a letter, so each word helps with the next.
- The scroll is finished as soon as every letter is right.
- **Check** strikes out every wrong letter, and mends none.
- **Reveal** writes one right letter, for good.
- **Clear** rubs out all you wrote. **New** changes the scroll for another of the same size.
- On a small phone the larger scrolls are shown in part. They follow the word you are on,
  and you can drag them. A golden edge means there is more that way.

| Mouse or touch | Key | Action |
|---|---|---|
| Click or tap a cell | Arrows | choose a cell |
| The same cell again | `Space` | turn from across to down, or back |
| A clue, or ◀ ▶ beside it | `Tab`, `Shift`+`Tab` | go to another word; after the last, `Tab` goes to the buttons |
| Letters on the screen | `A` to `Z` | write |
| ⌫ | `Backspace` or `Delete` | rub out |
| Check | `Enter` | mark the wrong letters |
| Reveal | `?` | write one right letter |
| Menu | `Esc` | leave the scroll; the journey is kept |

## Scoring

| | Points |
|---|---|
| Each letter you write | 10 |
| Care, for each such letter | 10 |
| Each mistake that Check finds | −10, from care only |
| A revealed letter | 0 |

The journey is saved as you play. Any scroll can be the start of one. **End and keep
score** on the menu finishes it early.

The best five scores are kept in the browser with the names you give them. Open them with
**High scores** on the menu.

## Tests

```powershell
npx playwright test ScribesCrossword/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
