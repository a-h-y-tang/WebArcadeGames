# Hezekiah's Tunnel: Design

## Concept

A side-scrolling cave flight. A dove carries a lamp through the tunnel of 2 Kings
20:20, from the Gihon Spring to the Pool of Siloam. The rock never stops coming,
and the oil never stops burning. The only way to get more is to light the lamps
standing along the floor, which means flying low, where the bats are.

The game began as Cavern Raider, an endless flight in a scout ship with missiles
and fuel tanks. The rules are the same ones; the theme, the twelve stretches, the
ending, the loose stones and the dark are new.

## Mechanics

### The tunnel

- A strip of 12-unit **columns**, each with a ceiling and a floor. The mid-line and
  the gap wander by a bounded amount per column, with two sine waves on top, so the
  tunnel snakes and pinches but never jumps.
- Everything comes from a hash of (seed, column, channel). The journey uses a fixed
  `TUNNEL_SEED`, so it can be learned and tested; Without End picks a new seed.
- `edgeAt()` interpolates between columns, exactly as the rock is drawn.
  `hitsCave()` checks both ends of the hull and every column between, which finds
  any contact because the edge only bends at columns.

### The twelve stretches

`STAGES` has a row per stretch: speed, widest gap, how hard it winds, the chance of
bats, lamps and stones, how dark it is, and how fast oil burns. `stageValue()`
blends gap, winding and darkness over the first 20 columns, so nothing jerks.

- Each is `LEVEL_DIST` = 2,400 units = 100 cubits, 9 to 18 seconds of flight. A
  whole journey is about two and a half minutes.
- Each opens with a chamber at least 200 units high, with nothing standing in it.
  That makes any stretch a fair place to start.
- Luck alone could leave a stretch without oil, so every eleventh spawn place is a
  lamp whatever the roll. Each stretch holds about twice the oil it burns.
- Without End uses the same rows, then stays on the last, gaining 8 units/s per
  stretch up to 300.

### Hazards and tools

| In the code | In the game | Behaviour |
|---|---|---|
| `ship` | the dove | 30x14 box; direct velocity, no momentum |
| `bullet` | the beam | flat and fast, every 0.18 s while held |
| `bomb` | a spark | falls in an arc, every 0.45 s while held |
| `fuel` | a floor lamp | +26 oil, 30 points; stays lit behind you |
| `rocket` | a bat | rises within 300 units, 50 points |
| `stone` | a loose stone | shakes 0.3 s within 240 units, then falls; 40 points |

Losing a lamp stops the scroll for 1.2 s. The next one starts mid-channel with full
oil, and nothing but the rock can put it out for `GRACE` = 1.5 s.

### The dark

`drawDark()` fills a quarter-size canvas with shadow, cuts holes for each light and
stretches it over the board. The low resolution is what softens the edges. The
dove's hole reaches further the more oil there is. Unlit lamps glow faintly, so
there is always something to aim for.

## Controls

See the table in [README.md](README.md). Dragging is relative: the dove moves by
1.4 times what the finger does, no faster than the keys allow, so a thumb need not
cover it. Pressing a direction takes over from a drag.

## Fitting any screen

The world is always 720x440 units. `fitBoard()` measures the window, takes away the
text and the touch buttons, sizes the board to the largest rectangle left and gives
the canvas one pixel per device pixel. Upright the buttons go below the board;
sideways, beside it. `maybeFit()` compares a cheap key each frame, because the touch
bar and a phone's address bar change the room without a `resize` event.

## Code structure

| File | Contents |
|---|---|
| `index.html` | Canvas, HUD, overlay with the stretch picker, touch set-up |
| `style.css` | Layout and palette |
| `game.js` | Tunnel, simulation, input, drawing |
| `tests/cavern-raider.spec.js` | The basic flight rules |
| `tests/hezekiahs-tunnel.spec.js` | Stretches, stones, bug fixes, sizing, a pilot that finishes every stretch |
| `tests/cavern-raider.touch.spec.js` | The game on an emulated iPhone, by touch only |

One classic script, so tests reach the state as globals. `step(dt)` runs fixed
1/240 s sub-steps, and the real loop calls the same function.

## Bugs found and fixed

1. **The rock you saw was not the rock you hit.** It was drawn sloping from column
   to column but tested as flat steps, several units out on a slope.
2. **Rock between the three probe points was missed.** A spike could pass through
   the hull.
3. **A held direction went dead after a crash.** Respawning cleared it, and a touch
   button sends no repeat, so on a phone the pad did nothing until pressed again.
4. **Holding Laser on a phone fired once**, for the same reason.
5. **Shift or Caps Lock could leave a letter key stuck**, as `w` went down and `W`
   came up.
6. **Ctrl+S, Ctrl+D and Ctrl+P were taken by the game.**
7. **A held or mashed fire key skipped the game over screen.** It now stays at least
   0.6 s and ignores key repeat.
8. **A fresh ship could be hit at once** by a missile that was already close.
9. **Hiding the tab or clicking away did not pause.**
10. **The best score was lost** if the page was closed mid-run.
11. **The board was a fixed 720x440**, shrunk and blurred on a phone.
12. **The tunnel jumped at each depth**, by up to 11 units a side, as the widest gap
    dropped all at once.

## Testing

The tests were written first and run against the old game, where 37 of 120 failed.
Tests for the picker caption and for Without End's wording came later, also first.

The last group flies every stretch with a pilot that looks 0.6 s ahead, and expects
it to lose no more than one lamp. This shows that each can be finished, not how hard
it feels: difficulty was tuned with simulated pilots, not people.

## Assumptions

- **Theme.** `CLAUDE.md` asks for a Christian theme where one fits, and a game about
  flying down a tunnel has an obvious one. Missiles became bats that are only
  shooed, and a crash puts out a lamp rather than hurting the dove.
- **Folder, catalogue id, test file names and `cavern-raider-*` save keys are
  unchanged**, so links and saved best scores still work.
- **Best scores carry over** although the scoring changed: old endless runs count.
- **The furthest stretch is offered on return**, and after a loss the one you fell
  in. Starting further in scores only what is flown, so a full journey pays most.
- **Endless play is kept** as Without End, open from the start.
- **Named after the inscription, not a map.** The bends are not the real ones.
- **No sound**, like the rest of the repository.
