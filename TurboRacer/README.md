# Turbo Racer

A top-down racing / dodging arcade game. Weave your car up a four-lane
highway, threading the traffic streaming toward you.

The drive runs over **twelve named stages** — Morning Mist, River Bend, Cedar
Pass and on to the Homeward Stretch — each a little longer and a little
quicker than the last. Clear all twelve and the drive is complete. You have
**three lives**: a knock costs one and the car blinks for a moment as it
rejoins the traffic.

![Turbo Racer screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step or server required.

| Input | Action |
|---|---|
| ← / A | Steer left |
| → / D | Steer right |
| Drag on the road | Steer towards your finger or pointer |
| Space / ↑ / any steer key | Start (from the title, game-over or finish screen) |
| P | Pause / resume |
| R | Restart |

**Start**, **Pause** and **Restart** buttons are there for pointer users, so
the whole game can be played without a keyboard.

Your car is fixed near the bottom and only moves side to side; the world
scrolls beneath you to fake forward motion. Traffic appears one car at a time
in a random lane, so there is always a gap to thread. Each stage opens at the
speed the last one finished at and keeps accelerating, and the traffic thickens
with it. Your best score is saved in the browser between sessions.

### Scoring

| | Points |
|---|---|
| Road covered | 1 per 20 units |
| Clearing stage *n* | 25 × *n* |

## On a phone

The road is sized to the largest 2:3 box the window has room for, so the game
fills a phone screen, a tablet and a desktop window alike, and it never needs
scrolling sideways.

- Tap the on-screen **◀ ▶** arrows, or simply **drag on the road** to steer the
  car towards your finger.
- Tap **❚❚** to pause.
- Held sideways, the title, score and buttons move into a column beside the
  road so the road keeps the full height of the screen.

## How it works

See [DESIGN.md](DESIGN.md) for the full design: the 400 × 600 world grid, the
twelve-stage table, the frame-rate independent `step(dt)` simulation, the
seeded RNG used for traffic, lives and the shield after a knock, and how
`fitRoad()` fits the road to any screen.

## Tests

Playwright tests live in `tests/`. From the repo root:

```powershell
npx playwright test TurboRacer/tests/
```

`turboracer.spec.js` runs on a desktop browser (keyboard and mouse);
`turbo-racer.touch.spec.js` runs on an emulated iPhone and plays the game by
touch alone.
