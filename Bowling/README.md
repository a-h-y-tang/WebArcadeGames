# Bowling

Ten-pin bowling for one player, on twelve lanes: one church social for each month of
the year, from the New Year Social to Carols and Cocoa.

> Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.
> (1 Corinthians 10:31, KJV)

![Bowling](screenshot.png)

## How to play

| | Keyboard and mouse | Phone |
|---|---|---|
| Aim | `←` `→` or `A` `D`, or move the mouse | Drag across the lane, or hold ◀ ▶ |
| Bowl | `Space`, or click the lane | Tap the lane, or **Bowl** |
| Pause | `Esc` | **Menu** |
| Start again | `R` | **Menu**, **Home** |

- A game is ten frames of two balls. A strike or spare in the tenth brings a third.
- **Strike** (`X`): ten, plus the next two balls. **Spare** (`/`): ten, plus the next
  ball. Otherwise a frame is worth the pins that fell. A perfect game is 300.
- Pins fall backwards and outwards, never towards you. Hit the front pin and all
  ten go.

## The lanes

Reach a lane's score to open the next. Some lanes slope, so that the ball drifts
the way the arrowheads point, and on most of them your hand sways as you aim. From
lane 4 the ball gets smaller.

| # | Lane | To pass | Slope | Sway | Handicap |
|---|---|---|---|---|---|
| 1 | New Year Social | 90 | | | 0 |
| 2 | Youth Night | 100 | | gentle | 10 |
| 3 | Spring Cleaning | 110 | right | | 20 |
| 4 | Easter Monday | 115 | | wide | 30 |
| 5 | Mothers’ Tea | 120 | left | gentle | 40 |
| 6 | Sunday School Picnic | 125 | right | gentle | 50 |
| 7 | Missions Evening | 130 | | wide | 60 |
| 8 | Choir Outing | 135 | left | gentle | 70 |
| 9 | Harvest Home | 140 | changes every frame | gentle | 80 |
| 10 | Bell Ringers’ Night | 140 | right | wide | 90 |
| 11 | Thanksgiving | 145 | changes every frame | wide | 100 |
| 12 | Carols and Cocoa | 150 | changes every frame | wide | 110 |

## High scores

The five best finished games are kept in your browser with the names you give them,
under **High scores** on the title screen. The lane's handicap is added to the game,
so that a good game on a hard lane can beat a perfect one on the first.

## Running it

Open `index.html` in any browser. To run the tests, from the repository root:

```powershell
npx playwright test Bowling/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
