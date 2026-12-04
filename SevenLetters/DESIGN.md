# Seven Letters — design

## Concept

A top-down delivery arcade game. You are John's courier carrying the seven
letters of Revelation 2–3 down the Roman post road through the province of Asia.
The street scrolls towards you; houses and churches line both sides. When a
church's doorway comes level with you, throw a scroll into it. Deliver all seven
letters — Ephesus, Smyrna, Pergamum, Thyatira, Sardis, Philadelphia, Laodicea —
without stumbling over the market clutter on the road.

> "Write on a scroll what you see and send it to the seven churches."
> — Revelation 1:11

Nothing in the repository plays like this. The closest neighbours are the
driving games (Road Rush, Rally Chase), which only ask you to dodge, and the
shooters, which fire at things that move. Here the aim is sideways and the
timing is the whole skill: a scroll keeps the spot on the road where it left
your hand, so the throw has to be made at the moment a doorway draws level.
Dodging is the secondary pressure, not the point.

## Mechanics

### The road

The world is one long street. `travel` is how far the courier has come, in
world pixels, and it only ever increases — at `speedFor(level)` pixels per
millisecond. Anything on the street carries a world coordinate `wy`; it is
drawn at screen `y = PLAYER_Y - (wy - travel)`, so things further up the road
sit higher on the canvas and slide down past the courier as the journey goes on.

The courier is fixed at `PLAYER_Y` and moves only left and right, between the
two kerbs (`ROAD_X0`/`ROAD_X1`).

### Buildings

A route is 21 rows of buildings, one on each side of the street. Seven of
them — every third row — are churches, named in the order of Revelation 1:11;
the rest are houses. Each building has a **doorway**: a `DOOR_W`-wide strip on
its street-facing edge, spanning the middle third of its height
(`doorRect(building)`).

### Throwing

`throwScroll(side)` spends one scroll and puts a projectile at the courier's
position: `{ x, wy: travel, vx: ±SCROLL_SPEED }`. The projectile moves
sideways only — **its `wy` never changes**. That is what makes the throw a
timing problem: the scroll will reach the kerb at exactly the point on the
road where it was released, so the doorway has to be level with the courier
(within the door's 30-pixel span) when the key goes down.

A scroll that crosses a church's doorway (`hitsDoor`) delivers that letter:
`+DELIVER_POINTS` and the letter count rises. A scroll that reaches a house, or
leaves the canvas, is simply lost. Churches cannot be delivered twice.

If a church passes behind the courier undelivered it is marked missed and the
status line says so. Missed letters cost no life — only the end-of-route bonus.

### Baskets and clutter

- **Scroll baskets** sit on the road; running over one adds `BASKET_SCROLLS`
  scrolls, up to `MAX_SCROLLS`.
- **Clutter** — handcarts, water jars, grain sacks, market stalls — also sits on
  the road. Running into one is a stumble: a life is lost, the courier is
  recentred, and `GRACE_MS` of grace follows so a single obstacle cannot take
  two lives.

Three lives. At zero the journey ends and the best score is kept in
`localStorage`.

### End of a route

When `travel` passes `route.length` the route is finished:
`ROUTE_BONUS` points, plus `ALL_SEVEN_BONUS` if all seven letters were
delivered. The next route is longer in effect because it is faster: speed and
clutter both rise with the level, and the scroll count resets.

## Controls

| Action | Keyboard | On screen |
|---|---|---|
| Move along the road | **←** / **→** (or **A** / **D**) | ◀ / ▶ |
| Throw a scroll to the left | **Z** (or **Q**, **,**) | Throw ◀ |
| Throw a scroll to the right | **X** (or **E**, **.**) | Throw ▶ |
| Start / continue | **Space**, **Enter** or the button | button |
| Pause | **P** or **Esc** | — |

## Code layout

`index.html` holds the HUD, the canvas, the overlay and the rules; `style.css`
the presentation; `game.js` everything else, as a classic script so that the
Playwright suite can call the model directly (the convention the rest of this
repository uses).

The pieces of `game.js`, in order:

1. **Constants** — canvas and road geometry, speeds, scoring, the
   `CHURCHES` name list.
2. **Pure helpers** — `mulberry32` (seeded RNG), `speedFor`, `rectsOverlap`,
   `doorRect`, `hitsDoor`, `screenY`. All of these are tested directly.
3. **`buildRoute(level, seed)`** — generates a whole route from a seed:
   buildings, clutter, baskets and the route length. Same seed, same route.
4. **State transitions** — `startGame`, `nextLevel`, `finishRoute`,
   `loseLife`, `endGame`, `togglePause`.
5. **`update(dt)`** — one simulation step: travel, held keys, projectiles,
   deliveries, misses, pickups, collisions, end of route. The suite drives
   this directly with fixed `dt`, so no test depends on wall-clock timing.
6. **`draw()`** and its helpers — street, buildings, doorways, courier,
   clutter, scrolls in flight.
7. **Input** — keyboard, the on-screen buttons, and `requestAnimationFrame`. A
   held key is let go on `blur` and on every fresh route, so a key released
   while the page was in the background cannot leave the courier walking into
   the kerb.

## Testing

`tests/seven-letters.spec.js` runs the page from `file://` and drives the
globals. The suite is organised as: initial state, pure helpers, route
generation, starting, movement, throwing, delivery, misses, baskets, clutter
and lives, route completion, pause, on-screen buttons, and a console-error
check. Because `update(dt)` takes its own `dt`, every behavioural test is
deterministic; `forcedSeed` pins the route where a test needs a known one.

## Assumptions

The scheduled task that produced this game asked for the simpler reading
wherever something was ambiguous. The choices made:

- **A thrown scroll keeps its place on the road.** The projectile's world `wy`
  is constant, so aiming is purely a question of *when* you throw. A projectile
  that also drifted forward would be a little more forgiving and much harder to
  reason about; the fixed version gives a 30-pixel door window, which is
  generous at every speed the game reaches.
- **Houses are only scenery.** Throwing a scroll at a house wastes it. Nothing
  in this collection rewards damaging other people's property, so there is no
  "wrong house" score at all.
- **Clutter is static.** The obstacles sit on the road rather than moving
  across it. Moving traffic would duplicate Road Rush; the interest here is in
  having to leave the aiming line to dodge.
- **Missing a letter is not fatal.** It costs the all-seven bonus and is called
  out in the status line, but the route still finishes. The game is about
  getting better at the round, not about restarting on one slip.
- **Routes are random but reproducible.** `buildRoute` is seeded, so the game
  picks a fresh seed per route while the tests can pin one.
- **Scrolls are a soft limit.** You start with `START_SCROLLS` and baskets on
  the road refill you; running dry is recoverable, so it never ends the game.
- **No build step.** Plain HTML, CSS and one classic script, opened straight
  from `index.html`, like every other game here.
