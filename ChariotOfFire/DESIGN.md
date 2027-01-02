# Chariot of Fire: design

## Concept

> And he saw: and, behold, the mountain was full of horses and chariots of fire round
> about Elisha.
> — 2 Kings 6:17

Ride a chariot of fire over twelve cities given over to idols. Each slides past beneath
you, and one thing decides everything: your **height**. Fire flies level from where you
are, so an altar on the ground can only be broken from low down, and low down is where
the city can hurt you. Oil burns all the time, and the only way to get more is to come
down for it.

The name, the theme, the controls and the rules are those the game already had. The first
version had four cities, a dark page of fixed size and one saved score.

## Files

| File | What it holds |
|---|---|
| `cities.js` | the twelve cities: name, verse, colours and what stands in them |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Space

A thing has `x` across the city (0 to 200), `alt` above the ground (0 to 90) and `z`, how
far ahead it is. The chariot stays at `z = 0` and the city comes to it.

```
proj(x, alt, z) = { sx: 40 + x + 0.4 z,  sy: 560 - 0.62 z - 1.5 alt }
```

Far away and high up both mean further up the screen. So everything that flies has a
shadow on the ground below it and a line down to it, and a scale on the right gives the
height. The scale also marks in gold the height of the next gate.

## Mechanics

**The chariot** steers at 120 units a second and climbs or dives at 55.

| Kind | Half width | Height | Points | |
|---|---|---|---|---|
| `jar` | 14 | 0–30 | 150 | gives back 30 oil |
| `altar` | 13 | 0–24 | 200 | throws fire every 1.6 s; it flares up just before |
| `rider`, an enemy chariot | 15 | its own ± 13 | 300 | comes on 70 units a second faster than the city |
| `wall` | all | all but the gate | — | cannot be broken |
| `idol` | 45 | 0–70 | 2000 | takes six hits, throws fire every 1.1 s, and ends the city |

**Our fire** (`flames`) flies level at 420 units a second, three in the air at most. It
hits what is within 16 in depth, within the thing's half width and 4 more across, and
within its height and 4 more.

**Their fire** (`embers`) is aimed at where the chariot is when it is thrown, so moving is
enough to dodge it. It is thrown only from between 70 and 320 units away.

**Oil** starts at 100 and burns 5.5 a second, which is not enough to cross the first city.

**A crash** costs a chariot, fills the oil, goes back to the middle and is safe for 1.5 s.
A word on the board says what happened.

**Crossing a city** pays 1000, and 10 for each measure of oil left. A city is crossed when
everything is broken or behind. The idol can be ridden past, which gives up its points.
Every fourth city gives a chariot more.

**Cities** are laid out by hand with nothing random: each entry says how far it is past the
one before. They scroll at 110 units a second and 6 more each, to 176.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between cities) and `over`,
with `won` after the twelfth.

**Time.** The frame loop calls `step()` in fixed parts of 1/120 s, so a game plays the same
on any screen, and nothing jumps over anything.

## Controls

| Keyboard and mouse | Phone | |
|---|---|---|
| arrows or `W` `A` `S` `D` | pad, or drag on the board | steer, climb and dive |
| `Space`, hold to go on, or click | Fire, or tap the board | throw fire |
| `P` | ❚❚ | pause |

The pad moves one way at a time for one thumb. Dragging does both at once, no faster than
the keys would. The drag is relative, so the finger need not cover the chariot.

## Screen

`fitBoard()` makes the board as large as fits, always 3:4. Upright phones have the touch
buttons below it, sideways ones either side. The canvas uses real device pixels, up to
three per CSS pixel, and its lettering never goes below 11 CSS pixels.

## Saves

| Key | Value |
|---|---|
| `chariot-scores` | the top five: `[{ name, score, city }]` |
| `chariot-best` | the best score |
| `zaxxon-best` | the best score under the first version's key; read, never written |
| `chariot-reached` | how many cities are open |
| `chariot-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a ride left halfway, is kept under the last name used. Hiding the page saves the
best score at once, as a phone may then close it without warning. Another tab's progress
is read again before anything is written over it.

## Tests

`play.spec.js` has the rules, `cities.spec.js` the cities, `menus.spec.js` scores, saves,
keys and window sizes, and `chariot-of-fire.touch.spec.js` the phone. Tests turn `autoStep`
off and call `step()` themselves.

`rideCity` in `helpers.js` rides a whole city as a careful person might, a tenth to three
tenths of a second late. It must cross every city with three chariots, so a change that
makes one unfair fails. Someone who does nothing must lose, and someone who hides up high
must be hit.

## Bugs fixed

- An altar or the idol could throw fire from right in front, where nothing could dodge it.
- Holding `Space` when the last chariot was lost started a new game before the score was
  read, and it skipped the card between cities.
- Switching window left the game running with its keys stuck down.
- `Ctrl` with `P`, `A`, `S`, `D` or `W` was taken by the game.
- A best score was lost if the page closed before the ride ended.
- On a phone the page was shrunk to fit, which made its text tiny.
- The verse was misquoted: it was the mountain that was full of chariots, not the hills.
- The HUD counted "Ships", the altars had steel gun barrels and the idol was a box.

## Assumptions

1. **The name stays.** Chariot of Fire is a phrase from 2 Kings 2:11 and the name this
   repo chose for the game. Only a storage key still has the name before that, so that old
   best scores count.
2. **The verses are from the King James Version,** which can be quoted freely. Most are
   part of a longer verse. The cities and their idols are in the Bible; the ride over them
   is made up.
3. **Nobody is hurt.** What falls is idols and altars. An enemy chariot that is hit turns
   back, and so does yours.
4. **The four old cities are as they were,** at the same speeds, as cities 1, 4, 7 and 10.
   Eight new ones lie between and after them.
5. **Rules that are new:** a chariot more after every fourth city, as there are three times
   as many, and altars that hold their fire when very near.
6. **A game over offers the same city again** with the score back at zero. Starting from a
   later city is allowed to reach the high scores.
7. **`Space` starts, goes on and throws fire.** Presses in the half second after a ride
   stops are ignored, as is a key held from before.
8. **No sound,** as before.
