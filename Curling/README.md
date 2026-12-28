# Curling

A turn-based curling match against the computer, built with plain HTML5 canvas
and JavaScript — no build step, no dependencies. Slide your stones up the sheet,
curl them around guards, and finish closer to the button than the CPU.

The sheet sizes itself to whatever screen it is on, so the whole of it is in
view on a laptop, a small window or a phone, and there are three levels of
computer play to pick from.

![Curling screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser. Press **Space** (or click **Start
Game**) to begin.

| Input | Action |
|---|---|
| ← / → | Aim left / right |
| ↑ / ↓ | Add / take off weight |
| H | Switch the handle (in-turn ↔ out-turn) |
| Space | Throw the stone |
| Mouse move | Aim at the pointer |
| Click | Throw at the pointer |
| Space (between ends) | Move on to the next end |

On a phone or tablet everything is done by touch: **drag on the ice** to aim and
**tap it** to throw, or use the buttons along the bottom — ◀ ▶ for the line,
▲ ▼ for the weight, **Handle** and **Throw**. Hold an arrow to repeat it. Held
sideways the sheet has no room, so the game asks for the phone upright.

You throw **red**, the computer throws **yellow**. Each team has four stones per
end, and the match runs for four ends.

### The three things you choose

- **Weight** — how hard the stone is thrown. Too light and it never reaches the
  hog line (the red line) and is swept off; too heavy and it slides straight
  through the back of the house and out of play. The green band on the meter at
  the bottom-left is the range that stays in play, and the darker tick on it is
  **draw weight** — the weight that finishes on the button.
- **Line** — where you aim. The dashed guide shows where the stone would finish
  if nothing were in its way, curl included.
- **Handle** — which way the stone rotates. An **in-turn** curls to the right on
  its way down, an **out-turn** curls to the left. Aim wide and let the curl
  bring the stone back in behind a guard.

### Who you are playing

The **Level** picker — beside the sheet on a wide window, under it otherwise —
chooses the opponent, and your choice is remembered the next time you visit.

| Level | What it does |
|---|---|
| **Novice** | Looks at only a few deliveries, misses by a fair margin, and now and then plays a stone it had no business playing |
| **Club** | The standard game: finds the shot most of the time and plays it reasonably cleanly |
| **Championship** | Searches the most deliveries by far and executes within about a stone's width of what it meant |

All three want the same things — they differ in how well they see the shot and
how cleanly they play it.

### Scoring

When all eight stones have been thrown, the team with the stone closest to the
button scores **one point for each of its stones lying closer than the
opponent's best**. Only stones touching the blue twelve-foot ring count; the
current shot rock is circled in black.

If nobody is in the house the end is **blank** and nobody scores. The team that
scores throws first in the next end, which means giving up the **hammer** — the
last stone of the end, and the best chance to score. The computer has the hammer
in end 1.

Highest total after four ends wins.

### Tactics worth knowing

- A stone parked short of the house is a **guard**: it cannot score, but the
  computer has to come around it to reach the button.
- A heavy stone aimed at an opposing rock is a **takeout** — hit it and it slides
  out of play, and yours may well stay.
- Sitting one point up without the hammer is a good place to be. Sitting one
  point down with it is better.

## Development

Curling follows the repo-wide test setup. From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test Curling/tests/
```

See [DESIGN.md](DESIGN.md) for how the physics, the scoring and the computer
opponent work, and for the assumptions made while building it.
