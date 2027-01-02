# Peg Blast

> “Praise him with the sound of the trumpet.” Psalm 150:3

Send a ball out of the ram's horn, let it bounce down through the pegs, and ring every
**gold** one before you run out of balls. The twelve boards are twelve times the trumpet
sounds in the Bible, from Sinai to the last trumpet.

![Peg Blast](screenshot.png)

## How to play

| Input | Action |
|---|---|
| Move the mouse, click | Aim, fire |
| Drag a finger, lift it | Aim, fire |
| `←` `→` or `A` `D` | Turn the horn: tap for a little, hold for a lot |
| `Space` or `Enter` | Fire |
| `P`, `Esc` or the ❚❚ button | Pause and resume |
| `M` or the button on the menu | Sound on and off |

- You have **ten balls** at each call. When they run out with gold still silent, the run
  is over.
- A struck peg lights up and scores once. It **stays in the way until the shot ends**, so a
  ball can go on bouncing among pegs it has already rung.
- The ball falls in a curve, and passes through the point you aim at unless a peg is in
  the way.
- The **bucket** going to and fro at the bottom gives back a ball that falls into it.
- Any call you have reached can be started from on the menu.

The game pauses when you look away, and an unfinished run is there to continue the next
time you open the page.

## Scoring

| For | Points |
|---|---|
| Silver peg | 10 |
| Gold peg, marked with a bell | 100 |
| Each ball in hand when a call is answered | 500 |

Pegs are worth more as the gold rings: **×2** from the 4th gold peg, **×3** from the 8th,
**×5** from the 11th and **×10** from the last. So one shot that gathers up the end of a
board is worth far more than the same pegs at the start.

The five best scores are kept in the browser with the players' names, under **High
scores** on the menu.

## The twelve calls

| # | Call | The pegs show | Verse |
|---|---|---|---|
| 1 | Sinai | the mount | Exodus 19:19 |
| 2 | The Jubilee | the fields of the land | Leviticus 25:10 |
| 3 | Two Silver Trumpets | the trumpets | Numbers 10:2 |
| 4 | Jericho | the fallen wall | Joshua 6:20 |
| 5 | Gideon | three companies with lamps | Judges 7:20 |
| 6 | The Ark Brought Up | the ark on its staves | 2 Samuel 6:15 |
| 7 | Solomon Anointed | the crown | 1 Kings 1:39 |
| 8 | The Temple | the porch and its two pillars | 2 Chronicles 5:13 |
| 9 | Berachah | the valley | 2 Chronicles 20:28 |
| 10 | The Foundation Laid | courses of stones | Ezra 3:10 |
| 11 | The Wall of Jerusalem | the wall and its towers | Nehemiah 4:20 |
| 12 | The Last Trumpet | the sound going out | 1 Corinthians 15:52 |

## Running and testing

Open `index.html` in a browser; there is nothing to build. From the repo root:

```
npx playwright test PegBlast/tests/
```

See [DESIGN.md](DESIGN.md) for how it works.
