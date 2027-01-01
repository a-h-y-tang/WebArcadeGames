# Cornerstone

*"The stone the builders rejected has become the cornerstone."*
— Psalm 118:22

An arcade game on an HTML5 canvas. Solomon's masons cut and dressed every
stone at the quarry, so that "no hammer, chisel or any other iron tool was
heard at the temple site while it was being built" (1 Kings 6:7). You are at
the quarry: keep the chisel-stone flying with your mason's board and free every
stone that will come loose. Clear the face and a course of the temple is laid.

![Cornerstone screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser — no build step, no server, no
dependencies.

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Slide the board | move the pointer across the canvas | **←** / **→**, or **A** / **D** |
| Launch the chisel | click or tap | **Space** |
| On to the next stage | **Carry on** | **Space** |
| Pause | **Pause** | **P** |
| New game | **New Game** | **N** |

### The stones

| Stone | Strikes to free | Score |
|---|---|---|
| **Dressed stone** (sandstone) | 1 | 50 |
| **Rough stone** (grey) | 2 — it cracks first | 25, then 75 |
| **Cedar beam** (gold) | 1 | 150 |
| **Bedrock** (slate) | never comes loose | — |

A stage is cleared when every stone but the bedrock is gone, and the bonus is
250 × the stage number. The chisel flies a little faster on each stage.

### Gifts

Freed stones sometimes release a gift, which you catch with the board. Cedar
beams release one far more often than the rest.

| Gift | Mark | Effect |
|---|---|---|
| Wider board | **W** | the board grows for 12 seconds |
| Steadier chisel | **S** | the chisel slows for 10 seconds |
| Three chisels | **M** | every chisel in play splits into three |
| Spare chisel | **+** | one more chisel on the tally, up to five |

Losing a chisel clears any gift that is in hand, so a run of them is worth
protecting. You only lose a chisel from the tally when the **last** one in play
falls past the board — with three in the air you can let two go.

### The five stages

| Stage | The face |
|---|---|
| Quarry Face | plain dressed stone over a seam of rough stone |
| The Foundation | cedar beams in the corners, bedrock in the floor |
| The Pillars | standing columns with gaps to thread the chisel through |
| The Porch | an arch of cedar over a bedrock lintel |
| The Holy Place | cedar at the centre with bedrock either side of it |

Behind the play the temple is sketched out on the building site below. One
course is laid for every stage you clear, the two pillars of the porch go up
with them, and the roof goes on when the last face is clear.

The board steers without ever changing the chisel's speed: where the chisel
strikes decides the angle, up to 60° at the very edge. A perfectly flat bounce
would lock the chisel into one column for ever, so it always leaves with a
little sideways drift.

Your best score is kept in the browser.

## Tests

Playwright covers the controls, the flight and bounces, every kind of stone,
the gifts, the stage and game endings, the best score and a full stage played
through from the first launch to the last stone:

```powershell
npx playwright test Cornerstone/tests/
```
