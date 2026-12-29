# Words of Life

> Lord, to whom shall we go? thou hast the words of eternal life.
> — John 6:68

A typing game. The words of a Bible verse fall from the sky: type them to catch
them, and each one takes its place in the verse. Twelve verses, from *Let there be
light* to *God shall wipe away all tears*, as the night turns to day.

Open `index.html` in any browser. There is no build step and no server.

![Words of Life](screenshot.png)

## How to play

Type the first letter of a falling word to take hold of it, then the rest. You
hold one word at a time. If two words begin with the same letter, you get the
lower one. A wrong letter does no harm to the word.

Words fall in the order of the verse, so knowing it helps. Short words, *the* and
*and* are there from the start.

A word that reaches the ground costs a life, and falls again. You have three
lives, and gain one after the fourth and eighth verses. Any verse you have reached
can be started from the menu.

There are three paces: **Gentle** for new typists, **Steady**, and **Swift** for
fast ones.

## Controls

| Key | Touch | Action |
|---|---|---|
| `A` to `Z` | the letters | type |
| `Backspace` | ⌫ | let go of a word, to type another |
| `Esc` | ❚❚ | pause |
| `Space` or `Enter` | the buttons | start, go on |

On a phone, upright or sideways, the game has its own keyboard.

## Scoring

| | Points |
|---|---|
| Each letter of a word caught | 10 |
| Catching a word early | up to 10 more a letter, the higher the better |
| A verse with no word dropped | 100 |
| A verse with no wrong letter | 100 |

All but the first are paid when the verse is finished, and count double at the
Steady pace and three times at Swift.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test WordsOfLife/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
