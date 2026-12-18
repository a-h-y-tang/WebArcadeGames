# Fishers of Men &mdash; design

> &ldquo;Follow me, and I will make you fishers of men.&rdquo; &mdash; Matthew 4:19

## Game concept

A net-casting arcade game on the Sea of Galilee. You crew one of the fishing boats
Simon Peter and his brothers worked, rowing along the surface, dropping the net into
the shoals below and hauling it back aboard before the catch slips away. Each level
is one morning's fishing: land the morning's quota of fish before the light goes, and
you sail on to deeper water. Twelve mornings make the whole voyage.

The theme is drawn from the Gospel fishing accounts &mdash; the call by the lakeside
(Matthew 4:18&ndash;22), the catch that filled the nets until they began to break
(Luke 5:4&ndash;7) and the hundred and fifty-three large fish of John 21:11, which the
last morning is named for. There is no violence and nothing to wager; the only
pressure is the clock and the weight of a full net.

## Mechanics

**The sea.** The canvas is 640&times;520. Everything above the waterline at `y = 80`
is sky, far shore and boat; everything between the waterline and the sea floor at
`y = 500` is water. Fish swim in three horizontal bands:

| Fish | Points | Band | Notes |
|---|---|---|---|
| Sardine | 10 | shallow | small, quick, plentiful |
| Bream | 25 | middle | mid-sized |
| Tilapia | 50 | deep | the big one, slowest to carry |

Fish swim straight across their band and are recycled at the far edge. A fish taken
out of the sea is replaced four seconds later by another swimming in from the edge of
its own band, so the shoals keep moving through and no level can be fished dry and
left unfinishable. A fish that tears its way back out of the net cancels one pending
replacement rather than doubling the shoal. Each level also drifts a number of
**snags** &mdash; waterlogged driftwood tangled with weed &mdash; through the middle
depths.

**Casting.** With the net stowed, the boat rows left and right and the net rides with
it. `Space` casts: the net drops from the middle of the boat at a steady 118 px/s with
a rope trailing to the deck. While the net is in the water the boat holds station and
the arrow keys steer the net itself.

**Catching.** Any fish whose body overlaps the net is scooped up and rides inside it.
The net holds only the morning's capacity (4 at first, 9 on the last morning); once it
is full it turns for home on its own, as it does if it reaches the sea floor.

**Hauling.** `Space` again hauls a sinking net up early. A full net is heavy: haul
speed is `max(48, 140 - 16 × fish aboard)` px/s, so a greedy haul from the deep is a
slow climb back through the snags. **Fish only score when the net reaches the boat**
&mdash; that is the central tension of the game.

**Snags.** Touching a snag tears a hole: one fish slips out and darts back into the
sea, and the tear has a 0.7 s cooldown so a single piece of driftwood can never empty
a net in one pass. An escaped fish is un-catchable for 1.5 s so it genuinely gets away
rather than falling straight back into the mesh. An empty net passes a snag unharmed.

**Scoring.** A landed fish pays its own points, plus a **net bonus** of 10 points for
every fish beyond the first in the same haul &mdash; three fish in one haul beat three
separate trips. The best score is kept in `localStorage`.

## The twelve mornings

Each morning is named for a passage in the Gospel fishing accounts, and the subhead
shows the reference under the name. Quota, net capacity, fish speed and the number of
snags all rise; every morning still allows 1:30, so the voyage gets harder without
ever getting longer.

| # | Morning | Reference | Quota | Net | Snags |
|---|---|---|---|---|---|
| 1 | Launch Out into the Deep | Luke 5:4 | 8 | 4 | 1 |
| 2 | Cast on the Right Side | John 21:6 | 10 | 4 | 1 |
| 3 | Shoals of Galilee | Matthew 4:18 | 12 | 5 | 2 |
| 4 | Mending the Nets | Mark 1:19 | 13 | 5 | 2 |
| 5 | Toiled All the Night | Luke 5:5 | 14 | 6 | 3 |
| 6 | The Other Boat | Luke 5:7 | 15 | 6 | 3 |
| 7 | Nets Began to Break | Luke 5:6 | 16 | 6 | 4 |
| 8 | Bethsaida Morning | John 1:44 | 17 | 7 | 4 |
| 9 | A Net Cast into the Sea | Matthew 13:47 | 18 | 7 | 5 |
| 10 | Breakfast on the Shore | John 21:9 | 19 | 8 | 5 |
| 11 | They Forsook All | Luke 5:11 | 20 | 8 | 6 |
| 12 | A Hundred and Fifty-Three | John 21:11 | 21 | 9 | 7 |

The quotas are not guesswork. `a careless player can finish all twelve mornings` in
the test suite drives a deliberately careless scripted player &mdash; it chases the
fish nearest the net and ploughs straight through driftwood &mdash; through every
morning in turn and fails if any one of them is not cleared with more than five
seconds left on the clock. As the table stands the bot clears every morning with
between 50 and 77 seconds of the 90 still on the clock, so a human player &mdash; who
is a good deal slower and less single-minded &mdash; has real room. Finishing is
therefore within reach of any player; the skill shows in the score, not in whether you
get to the end.

Filling the quota clears the morning; running the clock out ends the game.

## Controls

| Key | Action |
|---|---|
| &larr; &rarr; (or A / D) | row the boat; steer the net once it is in the water |
| `Space` | cast the net; press again to haul it in |
| `P` | pause / resume |
| `R` | restart the level |
| mouse / touch | drag to row the boat or steer the net; tap the water to cast, tap again to haul; tap an overlay to start, sail on or resume |

The Start button casts off from the title screen and advances to the next morning, and
the Restart Level button mirrors `R`.

### On a phone

`index.html` loads `../shared/touch-controls.js`, the touch layer every game in the
collection shares. On a coarse pointer it zooms the page out until the whole sea and
the buttons fit the screen, and draws a bar along the bottom:

| Button | Sends |
|---|---|
| &#9664; &#9654; | `ArrowLeft` / `ArrowRight`, held while the finger is down |
| Cast | `Space` |
| &#10074;&#10074; | `P` |

Those are real keyboard events, so the phone and the keyboard run through exactly the
same code and there is no second control path to keep in step. The layer also rewrites
the keyboard wording the game prints (&ldquo;Press Space to put out from shore&rdquo;
becomes &ldquo;Tap Cast to put out from shore&rdquo;) and swaps the keyboard help
panel for a one-line touch hint.

Dragging works too, and the game handles that itself:

- **A tap is a tap, a drag is a drag.** A press that goes down and comes up within
  12 CSS px works the handle &mdash; cast, haul, or pick the nets back up. A press
  that travels further only steers. Without that split a phone player could not move
  a finger to steer without also hauling the net, which was the one thing that made
  the game unplayable by touch.
- **The canvas captures the pointer** on `pointerdown`, so a drag that wanders off
  the edge of the sea keeps steering.
- **`pointerleave` only clears the target for a mouse.** A finger does not leave the
  canvas, it lifts, and the browser reports that as a leave as well; ignoring it means
  the boat rows on to the spot the drag finished at, which is the point of dragging it
  there. A cursor leaving the canvas does stop steering.

The stylesheet does the rest: under 560 px wide the five HUD readouts share the row
out between them rather than wrapping, and under 620 px tall the title and help text
give their room to the sea, whose wrapper is capped at
`min(100%, (100vh - 176px) × 640 / 520)` so the whole 640&times;520 sea is on screen
in a short or landscape window without scrolling.

## How the code works

`game.js` is a plain script (no modules), so every piece of state is a page global.
That is deliberate: the Playwright suite can switch the render loop off with
`autoRun = false`, empty the sea, drop in one fish or one snag at an exact position
and advance the world one `simStep()` at a time.

- **Fixed step.** `simStep()` advances the world by exactly `DT = 1/60` s. The
  `requestAnimationFrame` loop accumulates real elapsed time and runs whole steps,
  so the simulation behaves the same on any refresh rate and is fully deterministic
  under test.
- **State machine.** `state` is one of `title`, `running`, `paused`, `cleared`,
  `gameover`, `won`. `simStep()` returns immediately unless the state is `running`,
  which is what freezes the clock when the game is paused or over.
- **Sea layout.** `loadLevel(n)` seeds a small `mulberry32` generator with
  `0x5ea + n × 7919` and stocks the lanes from it, so a morning always lays out the
  same sea &mdash; replayable for a player, reproducible for a test.
- **Collision.** Fish, snags and the net are all axis-aligned boxes; `overlaps()` is
  the only collision primitive in the game.
- **Input.** Keys set flags in a `keys` map; a pointer records a canvas-space
  `pointerX`, scaled from the element's real box so it works at any layout size.
  `simStep()` reads both: a held arrow key moves at full speed and takes priority,
  otherwise `chase()` eases the boat or the net toward the pointer at that same
  speed without overshooting. Keyboard and touch therefore share one code path and
  one set of clamps. Pressing an arrow key clears `pointerX`, so a cursor left
  parked over the water cannot drag the boat back the moment the key is released,
  and losing window focus clears the key map rather than leaving a key stuck down.
- **HUD.** `updateHud()` runs every frame but `setReadout()` only writes to the DOM
  when a readout's text has actually changed, so the page is not touched hundreds of
  times a second. The morning counter (`Morning 6 of 12`) rides along with it.
- **Rendering.** `draw()` paints sky, shore, water with a moving foam line and sun
  shafts, the sea bed, snags, fish (each with a wagging tail), the rope, the net with
  its catch inside, and the boat with its sail and fisherman. Drawing never mutates
  simulation state, so it can be called in any state without side effects.

### Files

| File | Purpose |
|---|---|
| `index.html` | HUD, canvas, overlay, help text and the touch-layer setup |
| `style.css` | lakeside palette, responsive layout, small-screen rules |
| `game.js` | constants, the twelve-morning table, simulation, rendering, input |
| `tests/fishers-of-men.spec.js` | 75 Playwright tests, keyboard and mouse |
| `tests/fishers-of-men.touch.spec.js` | 11 Playwright tests on an emulated iPhone 13 |

Run them from the repository root with `npx playwright test FishersOfMen/tests/`.
The repository-wide `shared/tests/all-games.touch.spec.js` also checks that this game
loads the touch layer, fits a phone screen without sideways scrolling and ships a
touch test of its own.

## Assumptions

These were decided without being specified, taking the simpler reading each time:

1. **Branch name.** The task asked for a branch named after the game
   (`fishers-of-men`), but this session's standing instructions pin all development
   and pushes to `claude/compassionate-ramanujan-62bl9t` and forbid pushing elsewhere
   without explicit permission. The work therefore lives on the designated branch;
   the game name is carried by the folder instead.
2. **Twelve mornings, not twelve minutes.** &ldquo;More levels&rdquo; was read as more
   mornings at the same 1:30 each, rather than longer ones: the game stays a
   sit-down-for-five-minutes arcade game and the difficulty curve gets twice the room.
3. **The level table keeps its shape.** Every new morning is the same kind of thing as
   the old ones &mdash; a quota, a capacity, a snag count and three stocked lanes
   &mdash; so nothing in the simulation needed to learn a new trick.
4. **A tap threshold of 12 CSS px.** Big enough that a finger resting on glass still
   registers a tap, small enough that a deliberate steer never does. The slop is
   measured in CSS pixels rather than canvas pixels so it means the same thing
   however far the page is zoomed out.
5. **A lifted finger keeps the helm.** Alternatives &mdash; stopping the boat dead on
   release &mdash; made a drag feel like it had been cancelled, because the boat rows
   slower than a finger moves and is usually still catching up when the finger lifts.
6. **No separate phone build.** The shared touch layer sends real key events, so there
   is exactly one input path. A phone-only control scheme would be a second thing to
   keep correct.
7. **The canvas stays 640&times;520.** It is scaled by CSS rather than resized, so all
   the game's geometry, the saved best scores and every existing test keep their
   meaning on any screen.
8. **No lives.** The pressure is the clock alone. A torn net costs fish, not a life,
   which keeps the game gentle enough for younger players.
9. **Time, not accuracy, is the limit.** Every fish landed is restocked from the edge
   a few seconds later, so a morning can always be finished; the question is whether
   it can be finished in time.
10. **Escaped fish swim free.** A fish shaken out of the net is immune for 1.5 s. The
    alternative &mdash; letting it be re-caught instantly &mdash; made snags
    meaningless.
11. **Steering while hauling** stays enabled, so a player can dodge driftwood on the
    way up. That is what makes a heavy net interesting rather than merely slow.
12. **Score is cumulative across mornings** but `R` rewinds the score to where the
    morning began, so restarting cannot be used to farm points.
13. **Category.** Filed under `Action` in the game browser: it is a real-time arcade
    game, not a puzzle.
14. **Finishing should be reachable, scoring should not.** Quotas are set so a
    careless player still clears the morning; the net bonus is where skill pays.
15. **Verse placement.** Matthew 4:19 sits on the title overlay and in both READMEs,
    and each morning carries its own reference in the subhead &mdash; quoted
    accurately, and without turning the gospel into a prize to be won.
