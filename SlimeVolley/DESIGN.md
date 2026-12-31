# Slime Volley — Design

## Concept

Slime Volley is a two-player physics volleyball match played by two **slimes** —
half-discs that walk and jump on a sand court divided by a net. The player
controls the green slime on the left; the computer controls the pink slime on
the right. The computer plays twelve different rivals in turn, a ladder with a
court for each. A single ball falls under gravity and bounces off the walls, the
ceiling, the net and the domes of both slimes. Whoever lets the ball touch the
sand **on their own side** concedes the point. First to `WIN_SCORE` (7) points
wins the match.

The appeal is the physics: a slime's dome is a curved surface, so *where* on the
dome you make contact decides the angle the ball leaves at. Catching the ball on
the outside flank sends it flat and fast; catching it dead centre lobs it high.
Jumping into the ball adds pace, and walking into it adds sideways drift.

## Mechanics

- **The court** is a 600×400 canvas. The sand line is at `GROUND_Y` (340); the
  net is a `NET_W`-wide (8 px) post standing at `NET_X` (the exact middle) with
  its rim at `NET_TOP` (90 px above the sand).
- **The slimes** are half-discs of radius `SLIME_R` (32). Each is confined to its
  own half — the outer wall on one side, the net post on the other — so neither
  slime can ever cross the net. They walk at `MOVE_SPEED` and jump with
  `JUMP_V`, falling back under `SLIME_GRAVITY`. Jumping is only allowed from the
  ground, so there is no double-jump.
- **The ball** is a circle of radius `BALL_R` (11) under `GRAVITY`. It bounces
  perfectly elastically off the side walls and the ceiling (there is no floor
  bounce — touching the sand ends the point).
- **Hitting.** Only the *upper* half of a slime's disc is solid, so a ball rolling
  along the sand can never be scooped from underneath. On contact, the ball is
  pushed clear of the dome and leaves along the contact normal at its incoming
  speed, clamped to `[MIN_HIT_SPEED, MAX_BALL_SPEED]`, plus a fraction of the
  slime's own walking (`HIT_PUSH_X`) and jumping (`HIT_PUSH_Y`) velocity.
- **Aiming bias.** A contact whose normal is nearly vertical (|nx| < `AIM_MIN_X`)
  is angled toward the opponent's court instead. Without this, a ball struck
  dead-centre bounces straight up and down forever and the point can never end —
  this was found by simulating a full match during development (see *Testing*).
- **The net** is solid: a ball level with the post is turned back sideways; a
  ball dropping onto the rim reflects off the nearest point of the post, so
  tape shots that trickle over are possible.
- **Scoring.** When the ball touches the sand, the side it landed on concedes.
  The winner of the point serves next: the ball is placed above the middle of
  the winner's court and hangs for `SERVE_DELAY` (0.7 s) before dropping.
- **Rally counter.** Every slime contact increments `rally`; a point resets it.
  The longest rally of the session is kept as *Best Rally* and persisted in
  `localStorage` under `slime-volley-best`.

### Key constants

| Constant | Value | Meaning |
|---|---|---|
| `GROUND_Y` | 340 | sand line |
| `NET_H` / `NET_W` | 90 / 8 | net height above the sand, post width |
| `SLIME_R` / `BALL_R` | 32 / 11 | dome radius, ball radius |
| `MOVE_SPEED` / `JUMP_V` | 300 / 740 | player walk speed, jump launch speed |
| `GRAVITY` / `SLIME_GRAVITY` | 1100 / 2200 | px/s² on the ball / on the slimes |
| `MIN_HIT_SPEED` / `MAX_BALL_SPEED` | 380 / 900 | speed floor and ceiling after a hit |
| `AIM_MIN_X` | 0.32 | minimum sideways component of a hit |
| `WIN_SCORE` | 7 | points needed to take the match |
| `TOUCH_GAP` | 0.15 | contacts closer together than this (s) are one hit |
| `TIRE` | 1.2 | px of extra misreading per hit in the rally |
| `RESULT_GRACE_MS` | 500 | keys and taps are ignored this long after a match ends |

## Controls

| Key | Action |
|---|---|
| ← / A | Walk left |
| → / D | Walk right |
| ↑ / W | Jump |
| Space | Start / restart the match; jump while playing |
| P | Pause / resume |

On the start and result screens ← / → (or the ◀ ▶ picker) choose any rival
already reached. On a phone the shared touch layer supplies ◀ ▶, Jump and ❚❚,
and a tap on the court also jumps.

## The ladder

`RIVALS` is a plain table with one row per match:

| Field | Meaning |
|---|---|
| `speed` | walking speed, 170 up to 300 px/s (the player walks at 300) |
| `error` | how far, either way, the rival misreads the landing spot: 52 px down to 6 |
| `jump` | how close the ball must be before it jumps |
| `wind` | steady sideways acceleration on the ball (0 on most courts) |
| `net` | net height, 90 px as standard and up to 115 |
| `name`, `court`, `body`, `sky`, `sand`, `night` | names and colours |

- `level` is the rival on court, `chosen` the one the next match will be against,
  and `unlocked` the furthest reached. Only `unlocked` is saved
  (`slime-volley-unlocked`), and it only ever goes up.
- Winning lines up the next rival. Losing lines up the same one again. Beating
  the twelfth shows the champion screen and lines up the first.

## Points and the top five

- `points` belongs to one match. `scorePoint()` adds `POINT_VALUE × round + rally`
  for each point the player wins, and `POINT_VALUE × round × margin` on winning
  the match. Points lost earn nothing.
- `scores.js` holds everything read from or written to `localStorage`: the longest
  rally, the furthest rival, the last name used (`slime-volley-name`) and the list
  (`slime-volley-scores`, an array of `{ name, score, round }`). Rows that make no
  sense are dropped on reading. If storage is blocked, the values live in memory
  until the page closes.
- `endGame()` puts the entry in the list **at once**, under the last name used, and
  `sign()` only renames it. Closing the page, or going straight on to the next
  match, therefore never loses a score.
- `unsigned` is the entry whose name is still being asked for. While it is set the
  form stands in for the picker, the arrow keys do nothing, and Space goes to the
  name box instead of starting the next match, so mashing jump cannot skip it.
- Keys typed in the name box never reach the game, and the court is not refitted
  while a phone's keyboard shortens the window.

## Opponent AI

`think(slime, side, skill, mind)` decides for any computer-run slime:

1. Once per *flight* (each time the ball is served or struck, `flight` goes up)
   it flies an imaginary ball ahead with the same `flyBall()` the real one uses,
   so walls, net and wind are all accounted for (`predictLanding`).
2. It adds a random misreading within ±`error`, and commits to that spot until
   the next flight. The misreading grows by `TIRE` px for every hit in the rally.
3. It stands 9 px behind the spot, which sends the ball back over the net.
4. It drifts to mid-court when the ball is not coming down on its side, and jumps
   at a falling ball that is within `jump` px.

The old rival used a fixed 0.12 s lead and the same skill for ever.

`side` exists so the tests can put a scripted player on the left. Thirty matches
per rival were simulated with a steady scripted player (misreading ±26 px, walking
at 300). Its share of the points fell from 0.83 against Pip to about 0.4 against
the last three, and no match got stuck. Before `TIRE` was added, matches between
two good slimes averaged four minutes and some never ended; now they average
about two and a half at the top of the ladder.

## Fitting any screen

The logic lives in the fixed 600×400 world. `fitCourt()` picks the largest 3:2
rectangle the window has room for (200 to 900 px wide), and `draw()` applies it as
one transform. The canvas is backed by real device pixels, so it is sharp on a
phone.

The touch layer normally zooms the whole page out to fit. This game turns that
off (`fit: false`) and makes room for the buttons itself: a strip along the bottom
when upright, the two lower corners, with the court between them, when sideways.
`maybeFit()` compares a small key every frame, because the buttons appearing and a
phone's address bar sliding away do not reliably send a resize event.

A court narrower than `MENU_MIN_W` (340 px) cannot hold the menus, so on the
smallest phones the overlay gets the class `full` and takes the whole screen.

## Code structure

The game is two classic (non-module) scripts, `scores.js` and `game.js`. Everything
lives as plain globals so the Playwright tests can reach state and helpers directly.

| Area | Functions |
|---|---|
| Controls | `movePlayer(dir)`, `jump()`, `togglePause()` |
| Match flow | `startGame()`, `endGame(winner)`, `serve(who)`, `scorePoint()` |
| Physics | `step(dt)`, `substep(h)`, `integrateSlime()`, `collideBounds()`, `collideNet()`, `ballRoom(aimDir)`, `collideSlime(slime, aimDir)` |
| Ladder | `RIVALS`, `selectRival(i)`, `setCourt(i)`, `updatePicker()` |
| Scores | `addScore()`, `renameScore()`, `loadScores()`, `sign()`, `openScores()`, `updateMenu()` |
| AI | `think()`, `predictLanding(side)`, `updateAi(h)` |
| Screen size | `fitCourt()`, `maybeFit()` |
| Presentation | `draw()`, `drawSlime()`, `drawShadow()`, `updateHud()`, `showOverlay()` |
| Test hook | `setBall(x, y, vx, vy)` — place the ball and put it straight into play |

### Determinism

`step(dt)` advances the world in fixed `1/240 s` sub-steps, so:

- fast balls cannot tunnel through the 8 px net or a slime between frames;
- the result depends only on the total `dt`, not on the frame rate;
- tests can call `step(0.016)` in a loop and get exactly the same world the
  browser produces at 60 fps.

The render loop (`frame`) does nothing but clamp `dt`, call the same `step()` the
tests call, and draw. The rivals' misreadings come from a small seeded generator
(`rngState`, reseeded by `startGame()`), so a test can replay a match exactly.
The cosmetic impact sparks are random but never touch the simulation.

## Testing

`tests/slime-volley.spec.js` drives the page from `file://` with Playwright — no
server needed — and covers the initial state, starting, movement and jumping
limits, ball/wall/ceiling physics, all three net cases, dome-contact angles and
speed clamping, scoring and serve rotation, match end, the best-rally record, the
AI's behaviour, pause/restart, the ladder and its difficulty curve, fitting the
window, and a regression test for each bug below. `tests/scores.spec.js` covers the
points, signing, the list and leaving a match. `tests/slime-volley.touch.spec.js`
plays the game by touch on an emulated phone, upright and sideways.

Two behaviours came out of writing tests and simulating matches rather than from
the original sketch:

1. **The vertical-stalemate bug.** A scripted match between two mirror-image AIs
   ran for three simulated minutes at 0–0 with a 260-hit rally: the ball was
   being struck dead centre every time and bouncing straight up. `AIM_MIN_X` is
   the fix. After it, the same scripted match finishes 7–5 in ~70 s with rallies
   averaging ~6 hits.
2. **Test fixtures must respect the AI.** Several scoring tests originally
   dropped the ball at `x = 450`, which is exactly where the rival stands at rest
   — it kept saving them. They now pull the rival aside first, which is a fixture
   fix, not a game change.

Run them from the repository root:

```powershell
npx playwright test SlimeVolley/tests/
```

## Bugs found and fixed in the ladder pass

Each has a regression test that failed on the old code.

1. **One jumping hit could count several times in the rally.** A slime jumping
   about as fast as the ball leaves stays in contact for several sub-steps, and
   each one added to the rally and the saved record. Contacts within `TOUCH_GAP`
   are now one hit.
2. **The result screen could be skipped unseen.** Space both jumps and restarts,
   so holding or mashing it on the last point began a new match at once.
   Auto-repeat is ignored on the menus, and so is any key in the first half second.
3. **The slime could run on by itself.** Pressing `a` and letting go of `A` (Shift
   or Caps Lock changed in between) left the key stuck, and so did losing window
   focus with a key down. Letters are stored in lower case and `blur` releases
   everything.
4. **A direction held across a restart was forgotten** until the key repeated. A
   touch button never repeats, so on a phone the slime stood still.
5. **The match ran on in a hidden tab** for a moment, and on return. Hiding the
   tab now pauses.
6. **A ball dropped dead-centre on the net bounced there for ever.** It is now
   tipped off, away from the server.
7. **The game did not load when browser storage was blocked**, because the best
   rally was read without a guard.
8. **The court was a fixed 600×400**, shrunk and blurry on a phone.

## Bugs found and fixed in the high score pass

1. **A slime could squeeze the ball through the net.** Contact lifts the ball clear
   along the normal, and when it was pinched low between a slime and the net that
   put its centre past the post, so the net then pushed it out on the *far* side.
   `ballRoom()` now keeps it on its own side and it rides up the dome.
2. **Choosing another rival on the result screen kept the old score** and showed it
   against the new rival's name.
3. **There was no way out of a match** except finishing it or reloading. The pause
   screen now has *Leave Match*.
4. **The menus and scoreboard spilled out of the court on a small phone** held
   sideways.
5. **A tap on the court meant as a jump could land on *Next Rival*** the moment the
   result appeared. The menu now ignores taps for its first half second, as it
   already did keys.
6. The rival's score was always pink, whatever the rival's colour.

## Assumptions

The task description left some things open. Where it did, the simpler reading was
taken and recorded here.

- **Branch name.** The ladder pass was made on `slime-volley`, which is merged, so
  the high score pass is on `slime-volley-polish`.
- **The name stays.** "Slime Volley" describes the game and is not an arcade
  trademark that we know of.
- **A score is one match, not a run up the ladder.** Losing costs nothing here, so
  there is no natural end to a run. Later rounds are worth more, which gives the
  ladder its pull. A lost match counts for the points it won.
- **One list for all rivals**, five long, rather than one each.
- **No Bible theme.** This is a sport, and names from Scripture on the rivals would
  only be decoration, which `CLAUDE.md` says is a reason to leave a game plain.
- **"More levels" means rivals.** Twelve matches in a row, like the twelve stages
  of the other polished games here.
- **No lives.** Losing a match simply offers it again. A match is already long
  enough that sending the player back down the ladder would only annoy.
- **Match format.** First to 7 points, with no win-by-two requirement and no
  deuce. Simpler to explain, and it keeps a match to roughly a minute.
- **Serving.** The winner of a point serves the next one (rally scoring, as in
  modern volleyball). The serve is a drop, not a struck serve: the ball simply
  hangs for 0.7 s above the server's court and then falls.
- **One touch per side.** There is no three-touch rule and no rotation — a slime
  may hit the ball as many times in a row as it can reach. Enforcing volleyball's
  touch rules would need per-side touch tracking with little gain in fun.
- **No floor bounce.** The ball touching the sand always ends the point, so there
  is never a question of whether a bounce was "in".
- **`setBall` is a test hook.** It exists so tests can construct a situation
  directly. It also cancels any pending serve delay, since "put the ball here
  moving like this" means "in play now". Nothing in the game itself calls it.
- **Single player only.** The right slime is always the computer; there is no
  two-human mode, since the repo's other head-to-head games (Air Hockey, Pong)
  are also player-vs-computer.
