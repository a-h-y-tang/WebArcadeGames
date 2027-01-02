# Peg Pop

> “And all the pins of the tabernacle, and of the court round about, were of
> brass.” Exodus 38:20

Whenever Israel moved on through the wilderness, the camp was taken down and its
pins were gathered up (Numbers 4:32). Drop a ball into a field of pegs, let it
bounce, and pop every **brass** one before you run out of balls. Twelve camps lie
between Rameses and the plains of Moab.

![Peg Pop](screenshot.png)

## How to play

| Input | Action |
|---|---|
| Move the mouse, click | Aim, fire |
| Drag a finger, lift it | Aim, fire |
| ← → or A D | Turn the launcher: tap for a little, hold for a lot |
| Space or Enter | Fire |
| P, Esc or the ❚❚ button | Pause and resume |

- You have **ten balls** at each camp. When they run out with brass still
  standing, the run is over.
- The ball falls in a curve, and passes through the point you aim at unless a peg
  is in the way.
- The **basket** going to and fro at the bottom gives back any ball it catches.
- Any camp you have reached can be started from on the menu.

The game pauses when you look away, and an unfinished run is there to continue
the next time you open the page.

## Scoring

| For | Points |
|---|---|
| Wooden peg | 10 |
| Blue peg, marked with a plus | 50, and one more ball |
| Brass peg, with a ring round it | 100 |
| Each ball in hand when a camp is cleared | 250 |

The five best scores are kept in the browser with the players' names, under
**High scores** on the menu.

## The twelve camps

| # | Camp | The pegs show | Verse |
|---|---|---|---|
| 1 | Rameses | the tribes in ranks | Exodus 12:37 |
| 2 | Succoth | a booth | Leviticus 23:43 |
| 3 | The Red Sea | a wall of water on either hand | Exodus 14:22 |
| 4 | Marah | bitter waves | Exodus 15:25 |
| 5 | Elim | twelve wells and seventy palm trees | Exodus 15:27 |
| 6 | Wilderness of Sin | the small round thing, manna | Exodus 16:14 |
| 7 | Rephidim | the rock | Exodus 17:6 |
| 8 | Sinai | the mount | Exodus 19:20 |
| 9 | Kadesh | the cluster of grapes from Eshcol | Numbers 13:23 |
| 10 | Punon | the serpent of brass on its pole | John 3:14 |
| 11 | Beer | the well | Numbers 21:17 |
| 12 | Plains of Moab | goodly tents | Numbers 24:5 |

## Running and testing

Open `index.html` in a browser; there is nothing to build. From the repo root:

```
npx playwright test PegPop/tests/
```

See [DESIGN.md](DESIGN.md) for how it works.
