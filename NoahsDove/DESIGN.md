# Noah's Dove — Design

## Concept

A one-button flyer set in Genesis 8. The dove is always falling; a flap lifts
her. Gates scroll towards her, each a storm cloud above and a mountain peak
below, and she must pass between them. The journey is **twelve flights**, one for
each step of the story from the wind over the waters to dry land, and it can be
finished.

The code keeps the genre's names: `bird` is the dove and `pipes` are the gates.

## Mechanics

### World

Everything is in world units. The sky is always 600 units tall (`HEIGHT`) and
between 400 and 900 wide (`viewW`), depending on the window. The dove stays at
`BIRD_X`; the world moves past her.

### Flight

- Each 22 ms tick adds `GRAVITY` to her velocity, and any wind she is in.
- A flap sets her velocity to `FLAP`, whatever it was.
- The top of the sky stops her gently. Clouds, peaks and water do not.

### Flights

`STAGES` has one row per flight: gates, gap height, speed, spacing, `shift` (the
most a gap may move from the one before), wind strength and water depth.

`gatesPassed` counts gates over the whole journey, and `stageOf()` turns that
into a flight. Gates belonging to the next flight can therefore already be in
view, with their own gap size, before the current one is finished. The sky
colour and water level ease towards the new flight's values.

There are 84 gates, about three minutes of clean flying.

### Fairness

- `shift` limits how far apart neighbouring gaps are.
- Gaps keep `GAP_MARGIN` clear of the sky's top and the flight's water line.
- New gates always appear beyond the right-hand edge.
- A test pilot that only flaps when it nears the bottom of the next gap must
  finish all twelve flights on eight seeded courses without a crash.

### Lives, leaves and winds

- **Lives:** a crash costs one of three. The dove tumbles (`phase = 'crash'`),
  then hovers in clear air (`phase = 'ready'`) until the player flaps. Score and
  cleared gates are kept.
- **Leaves:** every second gate has an olive leaf on the way to it, worth a
  point. Every tenth restores a life, up to three. A leaf already gathered does
  not return after a crash, so lives cannot be farmed.
- **Winds:** from flight five, one gate in three has a wind before it, up or
  down at random. The strongest is about a quarter of gravity.

### Continue

The furthest flight reached is saved, and the start and end screens offer to
begin there with a score of zero.

## Controls

| Input | Action |
|---|---|
| Space / ↑ / W | Flap, start, restart |
| Click or tap (anywhere on the page in flight) | Flap |
| P, or ❚❚ on a phone | Pause / resume |

## Code shape

`state` is `idle → running → over | won`, with `paused` beside `running`.
Within a run, `phase` is `fly`, `crash` or `ready`.

One `requestAnimationFrame` loop runs for the life of the page. It refits the
canvas if needed, consumes elapsed time in fixed ticks, and draws. Drawing
interpolates between the last two ticks, so motion is smooth although physics
runs at 45 Hz.

State and functions are plain top-level declarations, so tests can set up an
exact position and call `tick()` directly.

### Fitting the screen

`fitBoard()` measures the page around the canvas and gives the canvas all the
room left. A wider window shows more sky ahead instead of a stretched picture.
The backing store follows the device's pixel ratio (up to 2) so it is sharp on a
phone. `maybeFit()` re-measures several times a second, because the touch
layer's body padding and sliding address bars do not reliably fire `resize`.

## Bugs found and fixed

1. **Flaps were late on phones.** The game listened for `mousedown`, which a
   touch screen only sends after the finger lifts. It now uses `pointerdown`.
2. **A late flap skipped the game-over screen.** Flaps are ignored for 450 ms
   after a run ends. The buttons still work at once.
3. **Holding Space kept flapping**, through keyboard auto-repeat. Repeats are
   now ignored.
4. **The game raced after a stall.** Missed time was saved up and replayed at
   five ticks a frame. The backlog is now dropped.
5. **A gate scored before the dove was clear of it**, so she could score and
   then hit the same gate. It now waits for her tail.
6. **Right-clicking flapped.** Only the main button does now.
7. **Resuming dropped the dove at once.** She now hovers until the next flap.
8. **Leaving the tab left the run live**, so the dove was already falling on
   return. Hiding the tab now pauses.
9. **Blocked storage stopped the game from loading.** Reads and writes are now
   guarded.
10. **The canvas was a fixed 400 × 600**, cut off in short windows and blurred on
    phones.

## Assumptions

This pass ran unattended, so unclear points were settled by the simpler reading.

- **Clouds hang from the top.** The gates used to be rock above and below. Peaks
  rise and clouds hang, so the picture now makes sense; the collision boxes are
  the same shape as before.
- **Peaks are drawn wider at the foot than their collision box.** Any error is in
  the player's favour.
- **Wide windows see further ahead.** This is a small advantage, preferred to
  empty bars or a stretched picture.
- **Continue starts the score at zero**, so a best score still means one run.
- **The old best score is carried over** from its former key, `flappy-best`,
  although the scoring now includes leaves.
- **Verse titles are paraphrases.** The one direct quotation is Genesis 8:11.
- **The rainbow on the final screen** comes from Genesis 9:13, just after the
  part of the story the flights cover.
