# Tents of Abraham

> By faith he sojourned in the land of promise, as in a strange country, dwelling in
> tabernacles with Isaac and Jacob.
> — Hebrews 11:9

TriPeaks solitaire over twelve camps of Abraham's journey, from Ur to Moriah. Take down
the tents card by card and move on. Every deal has a way through.

Open `index.html` in any browser. There is no build step and no server.

![Tents of Abraham](screenshot.png)

## How to play

- Take any open card **one above or one below** the card to match, beside the pack. It
  becomes the new card to match. An **Ace** goes with a **King** as well as a **2**.
- A card is open when no card lies on top of it. Covered cards are grey, and cards
  that fit are yellow.
- When nothing fits, **turn the pack**. Each camp's pack goes through once.
- A tent comes down when its top card is taken. Take every card to strike the camp.
- If nothing fits and the pack is finished, **Undo** or **Restart**. You cannot lose.

| Key | Button | Action |
|---|---|---|
| Arrows, then `Space` or `Enter` | the cards | move between the cards; take one |
| `D` | the pack | turn a card |
| `U` or `Ctrl`+`Z` | Undo | take back a move |
| `R` | Restart | lay the same cards out again |
| `H` | Hint | show the next move of a way through, or say there is none left |
| `Esc` or `M` | Menu | leave the camp; the journey is kept |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Cards taken in a run | 10, then 20, then 30, and so on; turning the pack ends the run |
| Each tent taken down | 50 |
| Striking the camp | 100 |
| Each card of the pack not turned | 20 |
| Each undo or hint | −10 |
| Restart | −50, or −10 a move if that is less |

A camp never pays less than nothing, and a camp struck always pays its 100. There is
no clock.

The journey is saved after every move, so you can close the page and go on later.
**End and keep score** on the menu finishes it early. Any camp you have reached can be
the start of a new journey, and each camp has six deals.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test TriPeaks/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
