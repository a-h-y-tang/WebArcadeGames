# Joseph's Storehouse

A ladder-and-loft arcade game on an HTML5 canvas, set in Egypt in the days of
Joseph. (It was called BurgerTime before; the folder keeps its old name so links
and saved scores still work.)

> "And he gathered up all the food of the seven years, which were in the land of
> Egypt, and laid up the food in the cities." (Genesis 41:48)

You are one of Joseph's stewards. Sheaves, baskets, sacks and jars lie on the lofts
of a storehouse. Walk the full width of a load and it drops towards the cart below.
Fill every cart to finish the year, while mice, weevils, goats and crows chase you
across the lofts. There are seven years of plenty and seven of famine.

![Joseph's Storehouse](screenshot.png)

## Playing

Open `index.html` in any modern browser, on a computer or a phone. No build step and
no server required.

## Controls

| Keyboard | Touch | Action |
|---|---|---|
| `←` `→` / `A` `D` | ◀ ▶ | walk; choose a year on the title screen |
| `↑` `↓` / `W` `S` | ▲ ▼ | climb a ladder |
| `Space` | Chaff | toss chaff |
| `Space` / `Enter` | Start | start, or carry on from a pause |
| `P` / `Esc` | ❚❚ | pause / resume |

You can ask for a turn early. Hold up while walking and you take the next ladder.
Hold left or right while climbing and you step off at the next loft.

## How to play

- **Drop the loads.** Each load is four tiles wide. Walk over all four and it falls to
  the loft below. If it lands on another load, it knocks that one on and follows it
  down one loft more. Long chains are worth more.
- **Ride down.** You ride the load you drop, and nothing can touch you on the way.
- **Toss chaff.** It sets any pest just ahead of you sneezing for four seconds, and you
  can walk straight past. On a ladder it scatters above and below you. You get five
  handfuls a year.
- **Shoo the pests.** A load that falls on a pest sends it scampering off.
- **Find the gift basket.** One appears after every fourth load: 300 points and a
  handful of chaff, if you reach it within twelve seconds.
- **Lives.** You start with three. Each year you finish gives one back, up to five.

| Pest | Habit |
|---|---|
| Mouse | steady |
| Weevil | slow |
| Goat | quick on the flat, poor on ladders |
| Crow | flutters up ladders |

You can start from any year you have reached.

## Scoring

| Event | Points |
|---|---|
| Load dropped | 50 × chain length |
| Pest shooed off | 500 × chain length |
| Gift basket | 300 |

## Development

`DESIGN.md` explains the layout, the rules, the pests and the bugs that were fixed.

```powershell
npx playwright test BurgerTime/tests/
```
