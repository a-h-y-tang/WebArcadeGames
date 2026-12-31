# Count the Cost

> “For which of you, intending to build a tower, sitteth not down first, and
> counteth the cost, whether he have sufficient to finish it?” Luke 14:28

A block of stone swings to and fro above your tower. Drop it, and whatever hangs
over the course below is cut away, so careless work leaves less and less to
build on. Raise the tower through twelve storeys, from the foundation to the
watchtower, and finish what you began.

![Count the Cost](screenshot.png)

## How to play

- **Drop** the block when it is over the tower. The overhang is cut off, and the
  next block is only as wide as what is left.
- A **true** drop, right in line, loses nothing: the block grows a little wider.
- Miss the tower altogether and you lose one of your **three lives**.
- Each course slides a little faster, and each storey faster still. Finishing a
  storey gives some width back.
- Any storey you have reached can be started from on the menu.

| Input | Action |
|---|---|
| Space, Enter, ↓, click or tap | Drop the block |
| P, Esc or the ❚❚ button | Pause and resume |

The game pauses when you look away, and an unfinished tower is there to
continue the next time you open the page.

## Scoring

| For | Points |
|---|---|
| Each course laid | 10 |
| A true drop | 5 more, then 10, 15, 20 and 25 for true drops in a row |
| Finishing a storey | 50 |
| Each life left when the tower is finished | 100 |

The five best scores are kept in the browser with the names of their builders,
under **High scores** on the menu.

## The twelve storeys

| # | Storey | Courses | Verse |
|---|---|---|---|
| 1 | The Foundation | 4 | Luke 6:48 |
| 2 | The Door | 4 | Psalm 84:10 |
| 3 | The Storeroom | 5 | Proverbs 3:10 |
| 4 | The Winding Stair | 5 | 1 Kings 6:8 |
| 5 | The Little Chamber | 5 | 2 Kings 4:10 |
| 6 | The Open Window | 6 | Daniel 6:10 |
| 7 | The Candlestick | 6 | Matthew 5:15 |
| 8 | The Upper Room | 6 | Mark 14:15 |
| 9 | The Shelter | 6 | Psalm 61:3 |
| 10 | The Watchmen’s Post | 7 | Isaiah 62:6 |
| 11 | The Battlement | 7 | Deuteronomy 22:8 |
| 12 | The Watchtower | 8 | Habakkuk 2:1 |

## Running and testing

Open `index.html` in a browser; there is nothing to build. From the repo root:

```
npx playwright test Stacker/tests/
```

See [DESIGN.md](DESIGN.md) for how it works.
