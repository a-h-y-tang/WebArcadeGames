# Folds of Gilead

*"We will build sheepfolds here for our cattle, and cities for our little ones."* — Numbers 32:16

The tribes of Gad and Reuben settle in Gilead. Set hurdles across the pasture to
pen the sheep into a small fold, and build a town on the land that is left.

![Folds of Gilead](screenshot.png)

## How to play

A hurdle grows from the spot you choose, in both directions, until each end meets
something solid. Any part of the pasture then left with no sheep in it is closed
off. Close off the share shown above the pasture to finish the town.

A hurdle that is still going up falls if a sheep touches it, and that costs a
life. Land already closed is safe. Lambs are smaller and quicker than ewes.

| | Mouse | Keyboard | Phone |
|---|---|---|---|
| Aim | Move | Arrow keys or `WASD` | Drag |
| Set a hurdle | Click | `Space` or `Enter` | Tap, or lift your finger |
| Turn the hurdle | Right click | `X` | Turn hurdle |
| Pause | Pause | `P` or `Esc` | Pause |

Slide off the pasture before letting go to set nothing.

## A journey

**Set out** plays the twelve towns in order with three lives. Every third town
gives a life back, up to five.

| | Points |
|---|---|
| Each cell closed off | 5 |
| Finishing a town | 250 × its number |
| Each whole percent past the goal | 50 |
| Daylight left (90 seconds a town) | 10 a second |
| Each life left after the last town | 1,000 |

The best five journeys are kept in the browser with the names you give them, under
**High scores** on the title screen. A journey is saved at the start of each town,
so you can close the page and continue later.

**Towns** plays any town you have reached by itself, without a score.

## Towns

| # | Town | Sheep | Goal |
|---|---|---|---|
| 1 | Dibon | 2 | 70% |
| 2 | Ataroth | 3 | 75% |
| 3 | Aroer | 3 | 75% |
| 4 | Atroth-shophan | 4 | 75% |
| 5 | Jazer | 3 and a lamb | 75% |
| 6 | Jogbehah | 3 and 2 lambs | 75% |
| 7 | Beth-nimrah | 4 and a lamb | 80% |
| 8 | Beth-haran | 4 and 2 lambs | 75% |
| 9 | Heshbon | 5 and a lamb | 75% |
| 10 | Elealeh | 4 and 2 lambs | 80% |
| 11 | Kiriathaim | 5 and 2 lambs | 80% |
| 12 | Sibmah | 5 and 3 lambs | 80% |

The towns are from Numbers 32:34–38. Verses are from the King James Version.

## Running it

Open `index.html` in any browser. To run the tests, from the repository root:

```powershell
npx playwright test SplitBall/tests/
```
