# Unto the Hills

> I will lift up mine eyes unto the hills, from whence cometh my help.
> — Psalm 121:1

Pyramid solitaire over twelve hills of the Bible, from Ararat to Olivet. Clear each
hill of cards from the foot to the top. Every deal has a way up.

Open `index.html` in any browser. There is no build step and no server.

![Unto the Hills](screenshot.png)

## How to play

- Take away two open cards that **make 13**. A **King** goes alone.

  `A + Q` · `2 + J` · `3 + 10` · `4 + 9` · `5 + 8` · `6 + 7` · `K`

- A card is open when no card lies on top of it. Covered cards are grey.
- **Turn the pack** (top left) for more cards. The card face up (top right) can be
  paired with one on the hill. When it goes, the one beneath it can be used.
- When the pack runs out, go through it again: three times in all on the first nine
  hills, twice on the last three.
- If nothing fits and the pack is finished, **Undo** or **Restart**. You cannot lose.

| Key | Button | Action |
|---|---|---|
| Arrows, then `Space` or `Enter` | the cards | move between the cards; pick up or take |
| `D` | the pack | turn a card |
| `U` or `Ctrl`+`Z` | Undo | take back a move |
| `R` | Restart | lay the same cards out again |
| `H` | Hint | show the next move of a way to the top, or say there is none left |
| `Esc` or `M` | Menu | leave the hill; the journey is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Each card taken from the hill | 10 |
| Reaching the top | 100 |
| Each time through the pack not used | 50 |
| Sure feet | 100, less 10 for each undo or hint |

A restart counts as undoing every move. There is no clock.

The journey is saved after every move, so you can close the page and go on later.
**End and keep score** on the menu finishes it early. Any hill you have reached can be
the start of a new journey, and each hill has six deals.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test PyramidSolitaire/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
