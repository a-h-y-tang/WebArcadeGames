# Bread upon the Waters

> Cast thy bread upon the waters: for thou shalt find it after many days.
> — Ecclesiastes 11:1

Row a boat of bread up twelve rivers of the Bible, from the Nile to the Jordan. Throw
a loaf to every hungry boat you meet, and one to each gatekeeper to open the way.

The rivers and verses are from the Bible; the boats and gates are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Bread upon the Waters](screenshot.png)

## How to play

- The river carries on as long as you row, so steer. The banks, other boats, rocks and
  shut gates each cost a life if you run into them. You have three.
- Only **one loaf** can be in the air at a time. Aim it, or hold the button to throw
  again as soon as you can.
- Your rowers' **strength** runs down. Row over a **green shelter** to rest. You can
  throw its keeper a loaf for points instead, but then he goes home and you cannot
  rest there.
- A **water gate** opens when its keeper gets a loaf. Pass the last one to finish the
  river.
- **Rocks**, from Kishon on, stop bread. Go round them.
- Where the ripples are arrowheads, a **current** carries you the way they point.

A river is laid out anew each time you row it.

## Controls

| Key | Touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | steer |
| `↑` `↓` or `W` `S` | ▲ ▼ | row harder, ease off |
| `Space`, `Enter`, `Z` or `X` | Throw | throw a loaf |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Raft | 30 |
| Reed boat | 60 |
| Resting place | 80 |
| Swift boat | 100 |
| Water gate | 500 |
| Finishing a river | 1000 |
| Each point of strength left at the end, of 100 | 5 |

You gain a life after the fourth and eighth rivers. Any river you have reached can be
started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test RiverRaid/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
