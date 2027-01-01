# Run the Race

*"Therefore let us also lay aside every encumbrance and the sin which so easily
entangles us, and let us run with endurance the race that is set before us."*
— Hebrews 12:1

A 400 metre stadium foot race on an HTML5 canvas. You run in the near lane and
three rivals share the track. Speed comes from alternating two keys — one per
stride — but speed is not the whole story: every metre above a steady cruise
burns strength, and a runner who burns it all is spent and can only jog to the
line. Six hurdles have to be jumped and three water cups give strength back.
Pace it well and the field is yours.

![Run the Race screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step, no server, no
dependencies.

### Controls

| Action | Keyboard | Phone |
|---|---|---|
| Stride | **←** / **→**, or **A** / **D** — alternate them | the two pad buttons |
| Jump a hurdle | **Space** or **↑** | **Jump** |
| Start / run again | **Space**, **Enter** or the Start button | tap **Start** |
| Pause | **P** | **❚❚** |

Pressing the same stride key twice in a row does nothing. The rhythm is what
moves you.

### How to win

- **Watch the strength bar.** Anything above 7 m/s spends it, and the cost
  climbs steeply: 8 m/s is cheap, 11 m/s empties the bar in twelve seconds.
- **Do not go spent.** At zero strength you are capped at a jog until the bar
  is back to 80, which costs about ten seconds. Ease off before it happens.
- **Take the water** at 100, 200 and 300 metres — running past a cup is enough,
  and each one is worth 30 strength.
- **Time the jumps.** Clipping a hurdle costs seven tenths of your speed and
  leaves you unable to stride for a moment; clearing one costs almost nothing.
- **Know the field.** Blue goes off fast and fades, Amber saves it for the last
  120 metres, and Green runs an even 8 m/s the whole way. Green is the one to
  beat: hold a little over 8 m/s and you have won.

A well-paced 400 comes in around 45 seconds. Your fastest finish is kept in the
browser as your best time.

## Files

| File | What it is |
|---|---|
| `index.html` | page, HUD and the touch-control setup |
| `style.css` | stadium colours, HUD and overlay |
| `game.js` | the whole game: rules, race simulation and canvas rendering |
| `DESIGN.md` | how it works, the numbers behind the pacing, and the assumptions made |
| `tests/run-the-race.spec.js` | Playwright specs for the rules, run on a desktop browser |
| `tests/run-the-race.touch.spec.js` | the same game played by touch on a phone |

## Tests

From the repository root:

```powershell
npx playwright test RunTheRace/tests/
```
