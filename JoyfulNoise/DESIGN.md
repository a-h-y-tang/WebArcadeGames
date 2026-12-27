# Joyful Noise — design

*"Make a joyful noise unto the LORD, all ye lands."* — Psalm 100:1

## Game concept

A falling-notes rhythm game. Four instruments of praise stand at the foot of the
screen — **harp, lyre, timbrel and trumpet** — and the notes of a hymn fall down
their four lanes towards a strike line. Press the lane's key, or tap the lane, as
its note crosses the line and the instrument sounds that note of the melody; play
the whole hymn in time and the tune plays back cleanly under your fingers.

**Twelve public-domain hymns** ship with the game, as twelve stages ordered from
the slowest and plainest to the quickest and busiest, and each can be played at
three speeds. There is no fail state: the hymn always plays to its last note, and
the end screen grades how much of it you caught.

This is the only rhythm game in the collection; the other music-adjacent game
here (Praise Echo) is a memory game rather than a timing one.

## The twelve stages

Each stage is one hymn. The order is by how hard the chart is to play — tempo
first, then how many short notes it holds — so stage 1 is a gentle walk through
the Doxology and stage 12 is a brisk *Rejoice, the Lord Is King*.

| # | Hymn | Tune | Tempo |
|---|------|------|-------|
| 1 | Doxology | Old Hundredth, 1551 | 84 |
| 2 | Amazing Grace | New Britain, 1835 | 96 |
| 3 | Be Thou My Vision | Slane, Irish traditional | 96 |
| 4 | Holy, Holy, Holy | Nicaea, 1861 | 100 |
| 5 | For the Beauty of the Earth | Dix, 1838 | 100 |
| 6 | Come Thou Fount | Nettleton, 1813 | 104 |
| 7 | What a Friend We Have in Jesus | Converse, 1868 | 104 |
| 8 | Joyful, Joyful | Hymn to Joy, Beethoven | 112 |
| 9 | O Worship the King | Lyons, 1815 | 112 |
| 10 | Crown Him with Many Crowns | Diademata, 1868 | 116 |
| 11 | All Creatures of Our God and King | Lasst uns erfreuen, 1623 | 120 |
| 12 | Rejoice, the Lord Is King | Darwall's 148th, 1770 | 126 |

Every stage is open from the start — nothing is locked behind a score. The best
score you have reached on each hymn in this sitting is kept and shown on the
stage's button and on its title screen, so the twelve read as a run to work
through rather than a list to dip into.

## Mechanics

### Charts are built from melodies, not hand-placed

Each song is stored as a melody: a list of `{ p, b }` steps, where `p` is a note
name (`'G4'`, `'F#4'`, `null` for a rest) and `b` is a length in beats. A chart
is derived from it (`buildChart`):

1. Beats become milliseconds at the song's tempo: `ms = beat * 60000 / bpm`.
2. The song's distinct pitches are sorted and split into four buckets, so the
   lowest quarter of the melody's range falls in the harp lane and the highest in
   the trumpet lane (`laneForPitch`). The melody's shape is therefore visible as
   movement across the lanes.
3. Every non-rest step becomes a note `{ time, lane, pitch, dur }`, sorted by
   time. Rests advance the clock only.

Because the chart is derived arithmetically from the melody and the tempo, it is
identical on every run — the tests assert against exact note times.

### Timing and judgement

`songTime` is the number of milliseconds since the hymn's first beat, after a
four-beat lead-in count. A note is judged by the gap between the press and the
note's time, taking the nearest unjudged note in that lane:

| Judgement | Window      | Points |
|-----------|-------------|--------|
| Perfect   | ≤ 50 ms     | 100    |
| Great     | ≤ 100 ms    | 60     |
| Good      | ≤ 160 ms    | 30     |
| Miss      | note passes 160 ms late | 0 |

Where two notes fall close together the press takes the **first** unstruck note
in its window rather than the nearest one, so a press a little late belongs to
the note it was aimed at instead of stealing the note behind it and leaving the
first to be missed.

A hit extends the combo and a miss ends it; the longest combo of the run is kept.
Accuracy is weighted — perfect 1, great 0.85, good 0.6, miss 0 — over the notes
judged so far, so it reads the same mid-hymn as at the end, where every note has
been judged and the denominator is the whole chart. The end screen turns it into
a grade: 95% "A joyful noise!", 80% "Well played", 55% "Keep praising", below
that "Give it another voice". The bands are set against whole runs — catching
every note of a hymn, even a little late, is always worth more than the bottom
grade, which is reserved for a hymn with notes left unstruck.

Notes approach the strike line over a fixed travel time set by the speed: Gentle
2200 ms, Steady 1600 ms, Lively 1100 ms. Speed changes how far apart the notes
look, never where they fall in time, so the same chart is playable at all three.

A slim progress bar along the top of the canvas fills as the hymn runs, so a long
stage shows how much of it is left.

### Sound

A hit plays its own note of the melody through the Web Audio API (a triangle
voice with a short decay), so a clean run plays the hymn. The audio context is
created on the first press or tap, and every call into it is guarded — the game
plays silently and without errors where audio is unavailable (headless test runs).

## Fitting any screen

The canvas has no fixed size. `fitStage()` measures the window, subtracts
everything else on the page, and resizes the canvas to the largest board that
fits, in whole CSS pixels — so one canvas pixel is always one CSS pixel and a tap
lands exactly where it looks. It runs at load, on `resize` and on
`orientationchange`.

Every size on the board is then derived from the canvas (`layOutStage`), not
written down as a constant:

- `LANE_W` is a quarter of the lane block, which is about seven eighths of the
  width; `LANES_X` centres that block.
- `PAD_H`, the instrument pads, is a share of the height with a floor generous
  enough for a thumb, and a larger floor on a touch screen.
- `STRIKE_Y` sits one small gap above the pads, so the pads are always the
  bottom of the board and the lanes always fill what is left.
- Type sizes, note height and the beat grid scale with the width.

The board is clamped between 300 × 430 and 520 × 680, so it neither shrinks past
readable on a narrow phone nor sprawls on a desktop.

### On a phone

`shared/touch-controls.js` is loaded with `fit: false`: the board already sizes
itself, so letting the shared layer zoom the page out would only make the board
chase the zoom and come out smaller. What the shared layer does here is mark the
page as a touch page (which turns off browser gestures on the canvas), and
rewrite the keyboard wording on the page into touch wording.

Play itself needs no on-screen button bar, because every control is already
something to touch:

- The four lanes are tapped directly — the pads are the bottom fifth of the
  board, and each is a quarter of its width.
- The twelve stage buttons, the three speed buttons, **Play** and **Pause** are
  all laid out on the page under the board, within reach of a thumb.
- `pointerdown` is per-pointer, so two fingers on two lanes are two presses; the
  pads light under each finger independently. Each pointer is remembered by its
  id, so the lane a finger went down in is the lane it lets go of — sliding
  along the pads, or lifting off the board altogether, never leaves a lane stuck
  down. A mouse released away from the board is caught on the document for the
  same reason.

## Controls

| Action                   | Input                                           |
|--------------------------|-------------------------------------------------|
| Start / restart the hymn | **Space**, **Enter** or the **Play** button     |
| Harp lane (lane 1)       | **D** or **←**, or tap the lane                 |
| Lyre lane (lane 2)       | **F** or **↓**, or tap the lane                 |
| Timbrel lane (lane 3)    | **J** or **↑**, or tap the lane                 |
| Trumpet lane (lane 4)    | **K** or **→**, or tap the lane                 |
| Pause / resume           | **P**, **Esc** or the **Pause** button          |
| Start the hymn again     | **R**                                           |
| Choose stage 1–10        | **1**–**9** and **0**, or the stage buttons     |
| Step through the stages  | **[** / **]**, or **,** / **.**                 |
| Choose a speed           | The speed buttons                               |

## Code layout

One plain script, `game.js`, as in the rest of the collection, with the rules and
the live state reachable from Playwright as globals:

- **Melodies and charts** — `SONGS`, `laneForPitch`, `buildChart`, `pitchToMidi`.
- **State** — `state` (`score`, `combo`, `bestCombo`, counts per judgement,
  `phase`), `chart`, `songIndex`, `speedIndex`, `bests`.
- **Timing** — `nowMs`, `songTimeMs`, `lastNoteMs`, `tick`, and a deterministic
  test clock:
  `freezeClock(ms)` pins the clock, `advanceClock(ms)` moves it on and runs a
  tick, and `thawClock()` hands timing back to the browser. A suite (or the
  console) can therefore place a press a known number of milliseconds from a
  note without waiting in real time. Unfrozen, `nowMs` is `performance.now()`.
- **Layout** — `fitStage`, `layOutStage`, and the live sizes `LANE_W`,
  `LANES_X`, `STRIKE_Y`, `PAD_H`, `SPAWN_Y`.
- **Play** — `pressLane`, `judgeFor`, `releaseLane`, `startSong`, `togglePause`.
- **Drawing** — `draw`, called from the animation frame. It lays down the lanes,
  a beat grid that scrolls with the hymn, the count and combo watermark, then the
  notes, the strike line, the instrument pads, the progress bar and the
  judgement flash, in that order, so no text ever hides a falling note.

## Tests

`tests/joyful-noise.spec.js` drives the desktop game through the pinned clock, so
a press can be placed an exact number of milliseconds from a note: it covers the
chart built from each of the twelve melodies, every timing window, misses,
combos, accuracy and grading, the keyboard, the pads, pausing, the stage
selection, the responsive layout and the drawing.

`tests/joyful-noise.touch.spec.js` runs in the `iphone` project — an iPhone 13
with a touch screen and no keyboard — and plays the game with a finger only: it
checks the board fits the screen at its natural zoom, that a tap on a lane
strikes its note, that two fingers strike two lanes at once, and that the stage,
speed, Play and Pause controls all work by touch.

## Assumptions

- **Branch name.** The task asks for a branch named after the game, so this work
  is on `joyful-noise-polish`, matching the recent polish pull requests in this
  repository (`hearts-polish`, `nonogram-polish`, `curling-polish` and the rest).
  The earlier note in this file, which pinned the work to a
  `claude/compassionate-ramanujan-…` branch, is superseded.
- **Stages are open, not unlocked.** The simpler reading of "more levels": twelve
  hymns, all playable at once, ordered by difficulty. Gating stage 2 behind a
  score on stage 1 would only stand between a player and the hymn they came for.
- **Best scores last the sitting, not forever.** They are kept in memory, not in
  `localStorage`: a game opened straight off the disk (`file://`) cannot always
  reach storage, and a score board that sometimes vanishes is worse than one that
  plainly resets.
- **No fail state.** Missing notes costs score and combo but never ends the hymn
  early. The simpler and kinder reading for a family-friendly site, and it keeps
  the end screen's accuracy meaningful.
- **A press on an empty lane is ignored.** It neither scores nor breaks the
  combo. Arcade rhythm games usually punish it; for young players the gentler
  rule was chosen, and it keeps mashing from being scored as skill because every
  note still has to be struck in its own window.
- **Hymn melodies are approximations.** The twelve tunes are public-domain
  melodies transcribed into the melody format at a readable tempo; they carry the
  shape and the singable line of each hymn rather than a hymnal's exact rhythm.
- **Lane assignment is by pitch bucket**, not by hand-authored choreography, so a
  repeated pitch always falls in the same lane. Simpler, deterministic, and it
  makes the melody's rise and fall legible on screen.
- **One note per lane at a time.** The melodies are single-voice, so no chart
  needs two notes struck together, and `pressLane` judges exactly one note. Two
  fingers can still strike two different lanes in the same instant.
- **The board sizes itself; the page does not zoom.** On a phone the shared touch
  layer runs with `fit: false`. The two cannot both drive the size: whichever ran
  second would measure a page the other had already changed.
