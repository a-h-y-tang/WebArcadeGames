# On His Way Rejoicing: design

## Concept

> And when they were come up out of the water, the Spirit of the Lord caught away Philip,
> that the eunuch saw him no more: and he went on his way rejoicing.
> — Acts 8:39

The treasurer of the queen of Ethiopia had been up to Jerusalem to worship. On the desert
road home Philip told him the good news about Jesus, and he was baptized by the wayside.
This game is the rest of that road: his chariot has a long way to go, and everyone else
seems to be coming the other way. Steer between the ox carts, camels and laden donkeys,
from Gaza to home.

This is the game that was called Turbo Racer: a road with four lanes, things to steer
between, twelve stretches and three lives. The rules and the controls are the same; see
Assumptions for why the name is not.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve stretches: name, verse, length, speed and colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and `draw.js` asks it
whether the game is `playing()`.

## Mechanics

The board is always 400 by 600 units, whatever its size on the screen, and time is in
milliseconds. The road runs from 40 to 360, in four lanes of 80.

**The chariot** is 48 by 78, stays near the bottom and steers at 0.34 units a millisecond.
The road comes to it.

**Travellers** come one at a time, in a lane drawn at random, at the speed of the road and
up to 0.09 more. The time between two is the stretch's `every`, shorter as the road gets
faster, give or take 30 %, and never under 360 × 0.7. What a traveller is, an ox cart, a
camel or a donkey, is only for show: all have the same size. Each keeps up to 14 units off
the middle of its lane, so that no line along the road is safe. Two rules keep it fair:

- one never drives through another in its lane, but waits behind it;
- each keeps 170 units behind the one two places ahead, so two lanes at most are shut at
  any height and there is always a way through.

**A knock** is an overlap of more than 6 units on every side. It costs a wheel, goes back to
the middle, sends everyone within 170 units off the road and is followed by 1.6 s in which
nothing can touch the chariot. The third knock ends the drive.

**Stretches** run on from one to the next without a stop. Each gets faster evenly from
`from` to `to` and is a little longer than the last: 0.22 units a millisecond at Gaza, 0.70
at home, 52,800 units in all, which is under two minutes of road. The next starts with an
empty road. Lives are not given back.

**Points**: 1 for every 20 units of road, 25 × *n* for the end of stretch *n*, and, at the end
of the twelfth, 250 for each wheel still whole.

**States.** `idle`, `playing`, `paused` and `over`, with `won` after the twelfth.

**Time.** The frame loop calls `step()` in fixed parts of 1/120 s, so a game plays the same on
any screen. Random numbers come from a seeded generator, so the tests can repeat a road.

## Controls

| Keyboard and mouse | Phone | |
|---|---|---|
| `←` `→` or `A` `D` | pad | steer |
| hold the mouse button on the road | finger on the road | the chariot comes to it |
| `P`, or ❚❚ above the road | ❚❚ | pause |
| `R` | Start again on the pause card | start this drive again |
| `Space`, `Enter` or `↑` | the button on the card | start, and go on |

On the menu `←` and `→` choose the stretch to start from.

## Screen

`fitBoard()` makes the board as large as fits, always 2:3. Upright phones have the touch
buttons below it, sideways ones either side. The canvas uses real device pixels, up to
three per CSS pixel, and its lettering never goes below 11 CSS pixels.

A new stretch does not replace the old one at once: its ground comes down from the top with
a milestone at the border. Travellers sent off the road turn aside and fade (`aside`), and
can no longer be hit.

## Saves

| Key | Value |
|---|---|
| `rejoicing-scores` | the top five: `[{ name, score, place }]` |
| `rejoicing-best` | the best score |
| `turboRacerBest` | the best score under the old name; read, never written |
| `rejoicing-reached` | how many stretches are open |
| `rejoicing-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody signs,
or a drive left halfway, is kept under the last name used. Hiding the page saves the best
score at once, as a phone may then close it without warning. Another tab's progress is read
again before anything is written over it.

If the phone does close it, the score of that drive waits in `sessionStorage`
(`rejoicing-pending`) and joins the top five when the tab is opened again. If the tab is gone
for good, only the best score is left of it.

## Tests

`play.spec.js` has the rules, `places.spec.js` the stretches, `menus.spec.js` scores, saves,
keys and window sizes, and `rejoicing.touch.spec.js` the phone. Tests turn `autoStep` off and
call `step()` themselves.

`drive` in `helpers.js` drives as a careful person might, a fifth of a second late. It must
finish every stretch, on six different roads, with fewer than three knocks, and the whole way
home too, so a change that makes a stretch unfair fails. Someone who never steers must be hit.

## Bugs fixed

- **Standing still won the game.** Everyone kept to the exact middle of a lane, so a car left
  where it started, on the line between two lanes, could never be hit.
- Travellers drove through each other when a quick one caught up with a slow one, and enough
  of them could come level to shut the road.
- The key that was steering when the last life went, or the next tap of it, started a new game
  at once, before the score could be read.
- A steering key held through a knock went dead until it was pressed again.
- Switching window left the game running, with its keys stuck down.
- `Ctrl` with `R`, `P`, `A` or `D` was taken by the game: `Ctrl R` restarted the drive on its
  way to reloading the page.
- A second finger lifted anywhere let go of the first.
- A best score was lost if the page closed before the drive ended.
- Everyone who finished had the same score, whatever they had been through.
- On a screen with fine pixels the board was blurred, and its text on a phone was tiny.

## Assumptions

1. **The name had to go.** *Turbo* is Sega's arcade driving game of 1981, and CLAUDE.md asks
   for original names. It also asks for a Christian theme when a game is reworked. The folder
   keeps its name, so links and saved games go on working.
2. **The route is made up.** Acts says only that he went on his way rejoicing. The places are in
   the Bible and lie in order up the Nile. Nobody drives from Gaza to Ethiopia in two minutes.
3. **The verses are from the King James Version,** which can be quoted freely. Most are part of a
   longer verse.
4. **Nobody is hurt.** A knock costs a wheel, and the others turn aside. Philip is not in the
   game: by then he was gone.
5. **Rules that are new:** points for whole wheels at the end, travellers off the middle of their
   lanes, and the two rules that keep the road fair. Lengths, speeds and numbers of travellers are as they were.
6. **Starting further along is allowed to reach the high scores.** The shorter road pays less.
   A game over offers the stretch it ended on, with the score back at zero.
7. **No sound,** as before.
