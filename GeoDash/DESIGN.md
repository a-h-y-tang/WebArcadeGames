# Geo Dash — Design

## Game concept

Geo Dash is a one-button rhythm platformer. A neon block runs left-to-right at a
constant speed through a procedurally built obstacle course; the only thing the
player controls is **when to press**. Press at the right instant and you clear
the spike, thread the tunnel or flip gravity. Press at the wrong instant and the
run ends and restarts from the start of the level (or from the last checkpoint).

There are **110 levels** — 100 standard levels on a rising difficulty curve plus
10 hidden "secret" levels unlocked by collecting coins or by clearing specific
levels. Progress on every level is kept as a **best percentage**, so a level you
cannot finish yet still records how far you got.

The game is deliberately abstract: geometric shapes on a neon grid. Per the
repository's content policy it carries no theme that needs one (see
*Assumptions* below).

## Mechanics

### The run

- The world is drawn in a fixed **1280 × 720 world-coordinate space**. The
  playfield is the band between `CEILING_Y = 100` and `GROUND_Y = 620`.
- The player is a `40 × 40` square pinned at `x = 300`; the *world* scrolls past
  it (`state.scrollX`), it never moves right itself.
- Each level config carries `speed` (px/s), `grav` (px/s²) and `jump` (px/s, the
  launch velocity). They ramp along a `progress^1.5` curve from level 1
  (380 px/s) to level 100 (~1130 px/s).
- Progress is `scrollX / totalLength`, capped at 99% until the goal portal is
  actually reached — so "100%" always means a genuine clear.

### The five modes

A level is a sequence of 3–8 **sections**; each section is one mode, and a
portal between sections switches the player into the next one. The mode changes
what a press does:

| Mode | What a press does | Dies on |
|---|---|---|
| **Cube** | Jumps, only while on the ground. Hold to re-jump on landing. | Touching a spike, a saw, or the *side* of a block |
| **Ship** | Thrusts upward while held; falls while released | Ceiling, floor, or any obstacle |
| **Wave** | Flies at a fixed 45° — up while held, down while released | The walls of the tunnel it flies through |
| **Ball** | Flips gravity (not a jump), only while on a surface | Spikes and saws |
| **UFO** | Each press is a fresh upward flap, in mid-air too | Ceiling, floor, or any obstacle |

Shared gadgets: **jump orbs** (press near one for a free boost), **gravity
portals** (flip which surface is "down"), **speed portals** (×1.5 or ×0.7 for a
stretch of track), **coins** (3 per level, spent in the shop) and the **goal
portal** that ends the level.

### Forgiveness

- **Auto-checkpoints** (on by default) place a restore point every few hundred
  pixels; dying rewinds to the last one instead of to the start. Clearing a
  level *without* ever using one earns a separate badge.
- **Practice mode** lets the player drop (`Z`) and remove (`X`) their own
  checkpoints. A practice clear is badged separately and does **not** count as a
  real clear, so it cannot be used to unlock secret levels.
- A short invulnerability window after a respawn stops instant re-deaths.

### Progression

- **Coins** are earned in runs and from trophies, and spent in the **shop** on
  skins, trails and death effects (cosmetic only — nothing affects difficulty).
- **15 trophies** reward milestones (first clear, 10 clears, 1000 jumps, all 110
  levels, …), each paying out coins.
- Everything — coins, badges, per-level best %, unlocked cosmetics, settings —
  is saved to `localStorage` under `tangStudios_neonDash_v37`.

## Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Jump / thrust / flap / flip | `Space`, `↑`, or press anywhere on the play area | Tap and hold **anywhere** on the screen |
| Pause | `Esc` or `P`, or the **Pause** button | The **Pause** button |
| Drop practice checkpoint | `Z` | — (practice mode is a desktop aid) |
| Remove practice checkpoint | `X` | — |
| Level select | The **☰** button | The **☰** button |

Holding the button matters: in **ship** and **wave** it is a continuous control,
and in **cube** it re-jumps the moment you land.

## Code structure

Everything lives in the single `index.html` (markup, CSS and script), which is
the convention for the games in this repository that have no build step.

| Part | Role |
|---|---|
| `generate100Names()` / `BASE_LEVELS` / `SECRET_LEVELS` | Build the 110 level configs. Names come from a `Math.sin`-based PRNG seeded at 42, so the list is **deterministic** across reloads and machines. |
| `generateLevel()` | Lays out `levelData` — an array of obstacle objects (`spike`, `rect`, `sawblade`, `orb`, `coin`, `portal`, `grav_portal`, `speed_portal`, `waveTunnel`, `checkpoint`, `goal`) — for the current level. Uses `Math.random`, so the layout is fresh on every load. |
| `update(dt, t)` | Physics, collision, coins, checkpoints, progress, trophies. |
| `checkCollision(px, py)` | One function for every mode; returns true if the 40 × 40 player box at `(px, py)` is in anything solid. |
| `draw()` | Renders parallax, the playfield box, obstacles, particles and the player in world coordinates. |
| `loop(t)` | `requestAnimationFrame` loop, `dt` clamped to 50 ms so a backgrounded tab cannot teleport the player through a wall. |
| `layoutStage()` | Sizes the letterboxed stage and picks the HUD layout (see below). |

The canvas backing store is **always 1280 × 720**, so every number in the game
logic is in world coordinates and none of the rendering code has to know what
size the window is.

## Fitting the screen

This is the part of the game that was reworked most recently, and it is worth
describing in full.

### The stage is letterboxed, never stretched

The canvas used to be `width: 100%; height: 100%` over a 1280 × 720 backing
store, so on any window that was not exactly 16:9 the whole game was
**non-uniformly scaled** — on a portrait phone the player was stretched into a
tall thin sliver and circles were ovals.

Now `layoutStage()` computes the largest 16:9 box that fits the viewport and
sizes `#stage` to it. The canvas fills `#stage`, so the displayed aspect ratio
always matches the backing store and nothing is distorted at any window size.
The stage is centred, except on a phone, where it is pinned below the top HUD
bar so the leftover space all ends up at the bottom, under the thumb.

### Two HUD layouts

`layoutStage()` also sizes `#ui-layer`, and puts one of two classes on `<body>`:

- **`.wide`** (stage ≥ 560 px across — desktops, tablets, landscape phones):
  `#ui-layer` hugs the stage and the HUD keeps its original corner anchoring.
  Font sizes scale with the stage through the `--ui` custom property.
- **`.compact`** (anything narrower — portrait phones): `#ui-layer` covers the
  **whole window**, so the HUD can use the letterbox bands above and below the
  playfield rather than sit on top of it. It becomes two honest bars: stats
  and the progress bar sit in a row **above** the playfield;
  the level name, coin count and the buttons sit **below** it. Nothing overlaps
  the playfield and nothing overlaps anything else, because the two bars are
  ordinary flex rows rather than four absolutely-positioned corners fighting
  over 390 px.

`--ui` does **not** shrink below `0.72`, which keeps the smallest text in the
bar (14 px nominal) at just over 10 px. Because it stops shrinking, a narrow
wide-mode stage has to shed buttons instead, or the top row collides with
itself. `layoutStage()` therefore adds two more classes:

| Class | Stage width | Dropped from the top bar |
|---|---|---|
| `.tight` | under 1000 px | Practice, Auto-checkpoints |
| `.very-tight` | under 700 px (a phone held sideways) | …and Trophies, Shop |

Compact mode drops the same two toggles. Nothing becomes unreachable: every
dropped button is still on the pause screen, and Shop and Trophies are also in
the level menu.

The overlays get their own compact sizing and scroll rather than clip, so the
110-level list, the shop and the trophy wall are all usable on a phone. The
level list also switches between one and two columns on its own width
(`auto-fit` / `minmax`), so a long level name never crowds its score.

One consequence of the HUD layer no longer starting at the top of the window:
the new-best banner and the trophy toast park *just above* it and slide down
into view, and that parking spot is now inside the window. `#ui-layer` has
`overflow: hidden` so it stays out of sight until it fires.

### The whole screen is the jump button

The press handlers used to be on the canvas. On a letterboxed portrait phone
that is a small strip in the middle of the screen, so taps in the bands below it
did nothing. The handlers now live on `#game-container` (the whole viewport).
A press whose target is inside `.interactive-btn`, `.overlay`, a `button` or an
`input` is ignored, so a tap on a control still only does that control's job —
and on touch that guard also decides whether to call `preventDefault()`, since
cancelling the default on a control would cancel the tap that activates it.
`handleInput()` separately ignores presses while a menu or the pause screen is
open.

### Orientation hint and the tap zone

A portrait phone can only ever show the 16:9 playfield as a thin strip. The game
stays fully playable there, but it shows a dismissible "turn your phone
sideways" hint the first time, because landscape is roughly three times the
playfield area. The hint is hidden automatically in landscape and on desktop.

Once the hint is dismissed, the space it occupied is marked out as the tap zone
with a faint dashed outline, so the bottom of a portrait screen reads as a
control rather than as a gap. The outline never takes a tap itself
(`pointer-events: none`); the press goes through to the window underneath.

## The game browser

The game is listed in the central catalogue at
`game-browser/src/assets/games.json`:

```json
{ "id": "geo-dash", "name": "Geo Dash", "category": "Action",
  "dir": "GeoDash", "path": "games/GeoDash/index.html",
  "thumbnail": "games/GeoDash/screenshot.png" }
```

`game-browser/scripts/copy-games.mjs` copies the folder into the production
build, skipping `tests/`, `README.md` and `DESIGN.md`, and
`game-browser/e2e/catalogue.spec.ts` checks the entry against the folder on
disk. `screenshot.png` is the card thumbnail: it is an 800 × 600 capture of the
level menu, matching what `scripts/capture-thumbnails.mjs` would produce, and
it was retaken after this rework. The game is also listed in the repository's
root `README.md`, which it previously was not.

## Testing

Tests are Playwright specs in `tests/`, run from the repository root with
`npm test`:

- `tests/geo-dash.spec.js` — 29 tests in the **chromium** project (desktop,
  keyboard and mouse): booting, the 110-level catalogue and its deterministic
  names, keyboard and click-to-jump (including a click in the letterbox band),
  pausing and resuming, progress, the aspect ratio at seven window sizes and
  across a resize, the HUD neither overlapping itself nor leaving the window
  nor becoming unreadable, level cards not crowding their score, the banner
  and toast staying parked out of sight, and the content policy.
- `tests/geo-dash.touch.spec.js` — 15 tests in the **iphone** project
  (iPhone 13, touch only): fitting the screen, tapping to jump both on and
  below the playfield, the compact HUD not overlapping itself or the
  playfield and staying readable, tappable level cards, scrolling the level
  list by touch, the orientation hint appearing and dismissing, the HUD with
  the phone held sideways, and pausing by touch.

Because `generateLevel()` is random, tests never assert on a specific obstacle
layout — they assert on geometry, UI state and the published `state` object.

## Assumptions

Decisions taken without being able to ask, recorded here as the repository's
automation guidelines require:

1. **The game keeps its neon/geometric theme rather than taking a Christian
   one.** `CLAUDE.md` prefers a Christian theme "wherever a game can sensibly
   take one" but exempts abstract games where a theme "would only be
   decoration". A one-button geometry runner with no characters or story is in
   that category, and the existing art direction (and the author's "Tang
   Studios" branding) is clearly deliberate, so it was left alone.
2. **The name "Geo Dash" was kept.** `CLAUDE.md` forbids trademarked arcade
   titles. "Geo Dash" is not one — it is a generic descriptive name already in
   `games.json` and in the published catalogue — and renaming would have broken
   the folder path, the thumbnail path and the catalogue entry for no clear
   gain.
3. **Two shop/trophy names were changed for the content policy**, since the site
   must stay family friendly: the "HELLFIRE" trail is now **"SOLAR FLARE"** and
   the "FIRST BLOOD" trophy is now **"FIRST STUMBLE"**. Nothing about the
   gameplay changed.
4. **No new levels were added.** The brief offered "more levels *or* mobile/
   browser work"; at 110 levels the catalogue is already deep, while the game
   was close to unplayable on a phone, so the whole effort went into fitting the
   screen.
5. **Portrait phones get a hint, not a forced rotation.** Rotating the stage with
   a CSS transform would fight the browser's own orientation handling and the
   shared touch-control layer, so the game simply plays in a strip in portrait
   and suggests landscape.
6. **The existing `localStorage` key was kept** (`tangStudios_neonDash_v37`), so
   nobody loses their coins, badges or cosmetics to this change.
