# Riders in Haste

> So the posts that rode upon mules and camels went out, being hastened and pressed
> on by the king's commandment.
> — Esther 8:14

Queen Esther's people are to be saved, and the king's letters must reach every
province in time. Ride with them down twelve roads, from Shushan to Ethiopia, each with
a verse from the King James Version. There are 127 letters, one for each province of
Esther 8:9.

Open `index.html` in any browser. There is no build step and no server.

![Riders in Haste](screenshot.png)

## How to play

Change lanes to keep clear of what is on the road, and pass over each basket to leave a
letter in it. A bump costs one of your three lives.

| On the road | From | What to know |
|---|---|---|
| Stones | road 1 | They stand still. |
| Ox-carts | road 1 | Going your way, so they take longer to pass. |
| Flocks | road 4 | They wander into the next lane as you come near. |
| Camel trains | road 7 | Long: wait until the last camel is behind you. |
| Chariots | road 10 | Coming towards you, and fast. |

You get a fresh mount, and a life with it, every three roads: a horse, a mule, a camel,
and a young dromedary (Esther 8:10). You can have five lives at most.

There is always a way through, and it always takes in every basket. A road is the same
each time, so you can learn it.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶, a swipe, or a tap on a lane | change lanes |
| `Space` | Start | start, go on |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A letter delivered | 50, and 10 more for each in a row, up to 100 |
| A road ridden | 100 times its number |
| Every letter on a road | 250 |
| Every 20 units of road | 1 |
| Each life left at the journey's end | 500 |

Any road you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test RoadRush/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
