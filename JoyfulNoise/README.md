# Joyful Noise

*"Make a joyful noise unto the LORD, all ye lands."* — Psalm 100:1

A falling-notes rhythm game on four instruments of praise. The notes of a hymn
fall down four lanes — **harp, lyre, timbrel and trumpet**, low notes on the left
and high notes on the right. Strike a lane as its note crosses the line and that
instrument sounds the note, so a clean run plays the tune under your fingers.

**Twelve public-domain hymns** are included, as twelve stages ordered from the
slowest and plainest to the quickest and busiest, and each can be played at three
speeds. There is no way to lose: the hymn always plays through to its last note,
and the end screen grades how much of it you caught.

The board sizes itself to whatever screen it is on, and every control — the four
lanes, the twelve stages, the speeds, Play, Pause and Restart — can be used with
a finger, so the game plays the same on a phone as on a desktop.

## How to play

1. Open `index.html` in any modern browser (no build step, no server).
2. Choose a stage and a speed, then press **Space** (or tap **Play**) to begin.
3. A four-beat count leads in, then strike each note as it reaches the line.

### The twelve stages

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

Every stage is open from the start. Your best score on each is kept while the
page is open and shown on the stage's button, so the twelve read as a run to work
through rather than a list to dip into.

### Controls

| Action                   | Input                                           |
|--------------------------|-------------------------------------------------|
| Start / play again       | **Space**, **Enter**, or the **Play** button    |
| Harp lane (far left)     | **D** or **←**, or tap the lane                 |
| Lyre lane                | **F** or **↓**, or tap the lane                 |
| Timbrel lane             | **J** or **↑**, or tap the lane                 |
| Trumpet lane (far right) | **K** or **→**, or tap the lane                 |
| Pause / resume           | **P**, **Esc**, or the **Pause** button         |
| Start the hymn again     | **R**, or the **Restart** button                |
| Choose stage 1–10        | **1**–**9** and **0**, or the stage buttons     |
| Step through the stages  | **[** / **]**, or **,** / **.**                 |

A lane can also be played by clicking or tapping anywhere in its column, and
tapping the title or end screen starts the hymn, so no key is needed at all.
Two fingers on two lanes are two separate strikes.

### Scoring

| Judgement | How close           | Points |
|-----------|---------------------|--------|
| Perfect   | within 50 ms        | 100    |
| Great     | within 100 ms       | 60     |
| Good      | within 160 ms       | 30     |
| Missed    | the note passes by  | 0      |

Every note struck lengthens your combo and a note let slip ends it; the longest
combo of the run is kept. A press on an empty lane costs nothing, so there is no
penalty for a stray finger — but mashing scores nothing either, because each note
still has to be struck inside its own window.

Accuracy weighs the judgements (perfect 1, great 0.85, good 0.6) and the end
screen turns it into a grade, from *Give it another voice* up to *A joyful
noise!* at 95%. Catch every note of a hymn, even a little late, and you will
always better the bottom grade — that one is for a hymn with notes left
unstruck. Where two notes fall close together, a press takes the first note
still standing in its window, so playing a shade late never costs you the note
behind it.

## How it works

`DESIGN.md` covers the design in full. In short: each hymn is stored as a melody
of notes and beats, and the chart — note times, and which lane each note falls in
— is derived from it arithmetically, so it is the same on every run. Hits are
judged on the gap between the press and the note's time, and each hit plays its
own pitch through the Web Audio API. The board has no fixed size: `fitStage()`
measures the window and every other size on the board is derived from the canvas.

## Tests

```powershell
npx playwright test JoyfulNoise/tests/
```

The desktop suite drives the game through a pinned clock (`freezeClock` /
`advanceClock`), so a press can be placed an exact number of milliseconds from a
note: it covers the chart built from each of the twelve melodies, every timing
window, misses, combos, accuracy and grading, the keyboard, the pads, pausing,
the stage selection, the best scores, the responsive layout and the drawing.

`tests/joyful-noise.touch.spec.js` runs on an emulated iPhone with no keyboard
and plays the game with a finger only.
