# FreeCell

> For which of you, intending to build a tower, sitteth not down first, and counteth the
> cost?
> — Luke 14:28

The classic patience game with every card in view. There are twelve chosen deals, from
gentle to hard, and up to a million numbered ones to draw from at random. Every deal can
be won.

Open `index.html` in any browser. There is no build step and no server.

![FreeCell](screenshot.png)

## How to play

- Build each suit up at its **home**, from ace to king. Bring all 52 cards home to win.
- In the columns, a card goes on one **a rank higher and of the other colour**, such as
  a red 6 on a black 7. Any card can go in an empty column.
- Each of the four **free cells** holds one card.
- Cards already in order move together. The more cells and columns are empty, the more
  can move at once.

Click or tap a card and then where it goes, or drag it. A double click or tap sends a
card home. Places it can go are ringed.

| Key | Button | Action |
|---|---|---|
| Arrows, then `Space` or `Enter` | the cards | move between the cards; pick one up or put it down |
| `U` or `Ctrl`+`Z` | Undo | take back the last move |
| `R` | Restart | lay the same cards out again; Undo brings your game back |
| `H` | Hint | show the next move of a way to win, or say there is none left |
| `A` | Auto | send home every card that nothing else can need |
| `Esc` or `M` | Menu | put a card back, or leave the table; the game is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A win | 2000 |
| One of the twelve deals | 100 times its number |
| A random deal | 500 |
| Each move | −5 |
| Each hint | −50 |

A win never pays less than 100. An undo counts as a move, and so does each card Auto
sends home. Time is shown but does not count.

Winning a deal opens the next. The game is saved after every move, so you can close the
page and go on later. The best five scores are kept in the browser with the names you
give them. Open them with **High scores** on the menu. **Best moves** is the fewest moves
you have won any deal in.

## Tests

```powershell
npx playwright test FreeCell/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
