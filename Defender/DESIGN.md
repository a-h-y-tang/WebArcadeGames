# Bringing in the Sheaves: design

## Concept

> He that goeth forth and weepeth, bearing precious seed, shall doubtless come again
> with rejoicing, bringing his sheaves with him.
> — Psalm 126:6

Ten sheaves stand on a harvest field four screens round. Whirlwinds come down to carry
them off. Fly a crane, still the winds with the beat of its wings, catch the sheaves as
they fall and set them down again. You cannot see the whole field, so the game is
reading the map, choosing what to save, and getting there in time.

The game was Defender, which is the name of a 1981 arcade game: a spaceship, aliens that
abducted people, endless waves and one saved score. The controls are the same, and so
are the rules and points but for the few changes listed below. The name, the theme, the twelve fields, the menus and the high scores are new.
The folder, the game browser id and the `defender-` storage keys keep the old name, so
links and saved best scores still work.

| Was | Now |
|---|---|
| ship, bolt | crane, gust of wind |
| humanoid 500 | sheaf 500 |
| lander 150 | whirlwind 150 |
| mutant 150 | storm 150, which chases the crane |
| enemy bullet | hail |
| smart bomb | a calm, which stills all in view |
| planet lost | the field stripped bare |
| scanner | the map along the top |

## Files

| File | What it holds |
|---|---|
| `fields.js` | the twelve fields: name, verse, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**The land** goes round: an `x` is in `[0, 3200)`. `worldDx(from, to)` is the short way
between two, and every chase, hit and drawing uses it. It is 400 units high, under a map
60 high.

**The crane** pushes and glides: speed builds while a key is held and fades after. It
climbs and dives at a fixed rate. The view looks ahead of it.

**Sheaves** are `standing`, `lifted`, `falling`, `held` or `lost`. A fall of more than
120 units loses the sheaf unless it is caught. One that was caught pays 500 when it
touches the ground again.

**Whirlwinds** go to the nearest standing sheaf, lift it and climb. At the top of the sky
the sheaf is lost and the whirlwind becomes a **storm**, which chases the crane and throws
hail more often. Each pays 150. They throw hail only from where they can be seen.

**Stripped.** When the last sheaf is lost every whirlwind becomes a storm.

**A calm** stills every wind in view, and melts the hail. There are three, one more for
each field, and six at most.

**The end of a field** comes two seconds after the last wind, and waits for a falling
sheaf, since it can still be caught. A sheaf the crane holds is set down and paid for.
Then the field pays 100 × its number for each sheaf left. Every fourth field gives a
crane more.

**Fields.** Each has ten sheaves of its own. `first` whirlwinds are there at the start and
another blows in, out of sight, every `every` seconds until there have been `winds`. If
the sky is clear the next comes at once. `winds` goes from 8 to 24 and `pace`, the speed
of the winds and how often they throw, from 0.8 to 1.3.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between fields) and `over`,
with `won` after the twelfth.

**Time.** `step()` counts a frame as 1/20 s at most and splits it into parts of at most
1/60 s, so a gust cannot jump over a whirlwind.

## Controls

| Keyboard | Phone | |
|---|---|---|
| arrows or `W` `A` `S` `D` | pad | fly |
| `Space` | Gust | beat the wings; hold to go on |
| `B` or `X` | Calm | still all in view |
| `P` | ❚❚ | pause |

## Screen

`fitBoard()` makes the board as large as fits. It always shows the full height, and
spare width shows more of the land (`viewW`, 480 to 800). Upright phones have the touch
buttons below the board, sideways ones either side. The canvas uses real device pixels,
up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `defender-best` | best score, from before the list existed |
| `defender-scores` | the top five: `[{ name, score, field }]` |
| `defender-reached` | how many fields are open |
| `defender-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used. Hiding the page saves the
best score at once, as a phone may then close it without warning. Another tab's progress
is read again before anything is written over it.

## Tests

`bringing-in-the-sheaves.spec.js` has the rules, `fields.spec.js` the fields, scores,
saves, keys and window sizes, and `bringing-in-the-sheaves.touch.spec.js` the phone.
Tests turn `autoStep` off and call `step()` themselves.

`keepField` in `helpers.js` plays a whole field as a careful person might, a fifth of a
second late. It must keep every field with three cranes, most times it tries, so a change
that makes a field unfair fails.

## Bugs fixed

- On a phone, holding Fire fired once.
- After losing a ship, a direction still held did nothing until it was pressed again.
- Holding `Space` when the last life went started a new game before the score was read.
- Switching window left the game running.
- `Ctrl` with a letter was taken as steering.
- A slow frame could carry a shot past an enemy without touching it.
- The stars jumped each time the ship crossed the place where the world joins.
- A smart bomb destroyed the people it was meant to save.
- A best score was lost if the page closed before the game ended.
- On a phone the page was shrunk to fit, which made its text tiny.

## Assumptions

1. **The verses are from the King James Version,** which can be quoted freely. Some are
   part of a longer verse. The places are real harvest fields and threshing floors of the
   Bible; the whirlwinds and the crane are made up.
2. **Nobody is hurt.** The winds are weather and the things to save are sheaves. A crane
   that is hit turns for home, and another comes.
3. **Sheaves stand still.** The people they replace wandered a few steps; sheaves that
   walked would look wrong, and it makes no difference to play.
4. **Rules that are different from the old game:** a calm drops a sheaf instead of losing
   it, and melts hail; every fourth field gives a crane more; the field bonus is 100 × the
   field, as the old README said, where the code paid for the wave after; and `X` works as
   well as `B`.
5. **The endless waves became twelve fields,** each with fresh sheaves. The first is
   gentler than the old first wave so that a new player can finish one. The winds blow in
   over time, not all at once: a field was over in about fifteen seconds before.
6. **A game over offers the same field again** with the score back at zero. Starting from
   a later field is allowed to reach the high scores.
7. **`Space` starts, goes on and beats the wings.** Presses in the half second after a
   game stops are ignored, as is a key held from before.
8. **No sound,** as before.
9. **The branch** is named after the game's new name, as the old one is being retired.
