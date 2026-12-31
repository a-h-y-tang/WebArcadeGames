# Klondike Solitaire

> For there is nothing covered, that shall not be revealed; neither hid, that shall not
> be known.
> — Luke 12:2

The classic patience game: turn up the hidden cards and build all four suits from ace to
king. There are twelve chosen deals, from gentle to hard, and up to a million numbered
ones to draw from at random. Every deal can be won.

Open `index.html` in any browser. There is no build step and no server.

![Klondike Solitaire](screenshot.png)

## How to play

- Build each suit up at its **home**, from ace to king. Bring all 52 cards home to win.
- In the columns, a card goes on one **a rank higher and of the other colour**, such as
  a red 6 on a black 7. Cards in order move together.
- Only a **king** can start an empty column.
- A face-down card turns up when the cards on it are moved away.
- Turn the **stock** one card at a time. When it runs out, turn the waste back over, as
  often as you like.
- You can take a card back from its home if you need it.

Click or tap a card and then where it goes, or drag it. A double click or tap sends a
card home. Places it can go are ringed.

| Key | Button | Action |
|---|---|---|
| `D` | the stock | turn a card, or turn the waste back over |
| Arrows, then `Space` or `Enter` | the cards | move between the cards; pick one up or put it down |
| `U` or `Ctrl`+`Z` | Undo | take back the last move |
| `R` | Restart | lay the same cards out again; Undo brings your game back |
| `H` | Hint | show the next move of a way to win, or say that none was found |
| `A` | Auto | send home every card that nothing else can need, or finish the game once every card is face up |
| `Esc`, `M` or `N` | Menu | put a card back, or leave the table; the game is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A win | 2000 |
| One of the twelve deals | 100 times its number |
| A random deal | 500 |
| Each move | −5 |
| Each hint | −50 |

A win never pays less than 100. Turning a card counts as a move, and so do an undo and
each move Auto makes. A hint that says which card to turn to holds until it comes up. Time is shown but does not count.

Winning a deal opens the next. The game is saved after every move, so you can close the
page and go on later. The best five scores are kept in the browser with the names you
give them. Open them with **High scores** on the menu. **Best moves** is the fewest moves
you have won any deal in.

## Tests

```powershell
npx playwright test Solitaire/tests/
```

This runs the other games whose folders end in Solitaire as well.

[DESIGN.md](DESIGN.md) explains how it works.
