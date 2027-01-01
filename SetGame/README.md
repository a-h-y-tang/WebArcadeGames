# Blue, Purple and Scarlet

> And of the blue, and purple, and scarlet, they made cloths of service, to do service
> in the holy place.
> — Exodus 39:1

Find three pieces of embroidery that go together, and weave the twelve works of the
tabernacle, from the spinning to the holy garments.

Open `index.html` in any browser. There is no build step and no server.

![Blue, Purple and Scarlet](screenshot.png)

## How to play

Each piece has a **colour** (blue, purple, scarlet), a **shape** (pomegranate, bell,
almond), a **number** (one, two, three) and a **stitch** (full, striped, open).

Three pieces are a **trio** when, in each of these, they are **all alike** or **all
different**. If two share something that the third does not, it is not a trio. The game
says what was wrong. **How to play** on the menu shows examples.

- There is always a trio on the table. The first works leave some features out.
- A wrong trio costs one of your three **threads**. Each finished work gives one back, up
  to five. When they run out the journey is over.
- Some works ask for a kind of trio, which pays more. In others the trio must have the
  **marked piece ★**.

| Key | Action |
|---|---|
| Click or tap | pick a piece, or put it back |
| Arrows, then `Space` or `Enter` | move between the pieces; pick one |
| `H` | hint: light one more piece of a trio |
| `Esc` or `M` | menu; the journey is kept and the clock stops |

It plays on a phone, upright or sideways, and on any size of window. If blue and purple
look alike to you, turn on **Colour letters** on the menu.

## Scoring

| | Points |
|---|---|
| Trio | 100, less 30 for each hint |
| Quick pay | up to 100, running out over a minute; none after a hint |
| Trios in a row without a mistake or a hint | 10 more each time, up to 50 |
| Trio as asked | 50 |
| Finished work | 200, and 50 for each thread left |

The journey is saved as you go, so you can close the page and go on later. **End and
keep score** on the menu finishes it early. Any work you have reached can be the start of
a new journey.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test SetGame/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
