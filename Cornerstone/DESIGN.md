# Cornerstone — design

## Concept

A stone-cutting arcade game themed on the building of Solomon's temple
(1 Kings 5–6) and on the cornerstone of Psalm 118:22. The quarry face above
you is a wall of **dressed stones**; you swing a mason's board at the bottom
of the screen and keep a flying **chisel-stone** in the air until every stone
that *can* be freed has been freed. Each cleared face is one stage of the
temple, from the quarry itself up to the Holy Place.

Mechanically this is the paddle-and-bricks family, which — surprisingly — had
no entry in the collection. The nearest neighbours are all different games:
Pang (harpoon vs. falling bubbles), Split Ball (claim area with walls),
Marble Shooter and Bubble Shooter (aim-and-match), Walls of Jericho (bringing
a wall *down* as the story's set piece). Cornerstone is about *construction*:
the stones you free are carried off to the building site, and the HUD tracks
the temple rising rather than a city falling.

Three things keep it from being a plain brick game:

- **Three kinds of stone.** Dressed stone frees in one strike, rough stone
  must be struck twice (it cracks first), and *bedrock* never moves — it is
  part of the quarry and has to be played around.
- **Cedar beams** (the gold blocks) are worth triple and are the stones that
  most often release a gift.
- **Gifts** fall from freed stones: a wider board, a slower chisel, three
  chisels at once, or a spare chisel for the tally.

## Mechanics

### The board, the chisel and the quarry

| Thing | Size | Notes |
|---|---|---|
| Canvas | 480 × 620 | drawn 1:1, CSS-scaled on small screens |
| Mason's board (paddle) | 84 × 14, y = 580 | 128 wide while a *wide* gift is active |
| Chisel-stone (ball) | r = 7 | 340 px/s on stage 1, +16 px/s per stage |
| Quarry face | 10 columns × up to 5 rows | 44 × 34 cells, 40 × 26 stones, top edge y = 96 |

The chisel starts **docked** on the board and follows it until it is launched,
which it leaves at a fixed angle (0.35 rad off vertical) so that a launch is
repeatable. It reflects off the two side walls and the ceiling. Off the board
it reflects vertically and takes sideways spin from where it struck: the
offset from the board's centre, times a maximum deflection of 1.05 rad, sets
the new direction, and the **speed is unchanged** — the board steers, it does
not accelerate. A dead-flat bounce is nudged out to 0.2 rad, in the direction
the chisel was already drifting: without that, a player who tracks the chisel
perfectly locks it into one vertical column and the stage never ends. (The
bot in the specs does exactly that, and clears every stage in 78–118 s.)

Stone collisions are resolved one stone at a time: the stone's rectangle is
grown by the chisel's radius, and if the chisel's centre is inside it the
smaller of the two overlaps decides which axis flips. That keeps a chisel
travelling along a row from tunnelling through the stone above it.

### Stones

| Stone | Strikes | Score | Gift chance |
|---|---|---|---|
| Dressed (`s`) | 1 | 50 | 12% |
| Rough (`r`) | 2 | 25 then 75 | 12% on the strike that frees it |
| Cedar beam (`g`) | 1 | 150 | 45% |
| Bedrock (`b`) | — | — | — |

A face is finished when no stone other than bedrock is left; the stage bonus
is 250 × the stage number. Finishing the last stage finishes the temple and
wins the game.

| Stage | Loose stones | Shape |
|---|---|---|
| Quarry Face | 30 | solid courses over a seam of rough stone |
| The Foundation | 32 | cedar in the corners, bedrock in the floor |
| The Pillars | 34 | standing columns with gaps to thread |
| The Porch | 30 | cedar arch over a bedrock lintel |
| The Holy Place | 32 | cedar at the centre, bedrock beside it |

Stones are never walled off: an earlier Holy Place put two stones in a channel
between the wall and a bedrock block, and the bot could not finish it inside
five minutes.

### Gifts

Gifts fall at 110 px/s and are caught by overlapping the board. Timed gifts
last 12 s (wide) and 10 s (slow) and are cleared when a chisel is lost or a
stage ends.

| Gift | Mark | Effect |
|---|---|---|
| Wide board | **W** | board 84 → 128 |
| Slow chisel | **S** | chisel speed × 0.7 |
| Three chisels | **M** | every chisel in play splits into three |
| Spare chisel | **+** | one more chisel on the tally, up to 5 |

Gift choice uses a small seeded generator (mulberry32, seeded per stage) so a
stage plays the same way twice and the tests can rely on it.

### Losing

A chisel below the floor is gone. Only when the *last* one in play is lost
does the tally drop by one; the chisel then re-docks on the board. At zero the
game is over and the best score is kept in `localStorage`
(`cornerstone.best`).

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Move the board | move the pointer over the canvas | **←** / **→**, or **A** / **D** |
| Launch the chisel | click / tap | **Space** |
| Next stage | click **Carry on** | **Space** |
| Pause | — | **P** |
| New game | click **New Game** | **N** |

## Code layout

Freeing a stone also throws a little dust (ten short-lived specks in the
stone's own colour), and the canvas carries its own two labels — the stage
name top left, one mark per chisel top right. Behind the play the whole
temple is sketched on the building site: a course is filled in for every
stage cleared, the two pillars of the porch rise with them, and the roof goes
on at the end.

`index.html` holds the page furniture (verse, HUD, canvas, overlay, rules);
`style.css` the sandstone-and-slate look; `game.js` everything else, as plain
script-scope globals so the Playwright specs can reach them:

- `game` — the whole mutable state: `status`, `score`, `best`, `lives`,
  `levelIndex`, `paddle`, `balls`, `bricks`, `gifts`, `effects`, `paused`.
- `step(dt)` — one simulation step, `dt` in seconds. Returns early while
  paused or while the status is not `ready`/`playing`, so the specs can drive
  time by hand.
- `autoStep` — set `false` and the requestAnimationFrame loop stops advancing
  the simulation (it keeps drawing), which is how every spec removes timing
  from its test.
- `startGame()`, `setLevel(i)`, `launch()`, `spawnGift(kind, x, y)` — hooks
  used by the specs and by the buttons.

`status` runs `ready` → `playing` → (`levelClear` → `ready` …) → `won` or
`gameover`.

## Assumptions

Made while building this without anyone to ask:

1. **Branch name.** The task asks for a branch named after the game
   (`cornerstone`, which is what the work was done on), but this session is
   only permitted to push to `claude/compassionate-ramanujan-3p2mtu`, which is
   also how every recently merged game reached `main`. The commits are pushed
   there.
2. **No new dependencies.** Plain canvas and a single script, matching every
   other game in the collection, so `index.html` still opens straight from
   disk with no build step or server.
3. **Scope of "polished".** Five hand-built stages, four gifts, three kinds of
   stone, keyboard *and* pointer *and* touch control, a kept best score, and
   no audio — the collection has no shared sound convention and silence is the
   safer default for a family site.
4. **Difficulty.** The chisel speeds up a little each stage rather than on a
   timer, so a stage cannot become unplayably fast through no fault of the
   player.
5. **Theme.** The stones are freed *for* the building, so nothing is destroyed
   and no biblical figure is a target; the verse on the title is quoted, not
   gamified, and the win text is simply that the temple is finished.
