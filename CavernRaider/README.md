# Hezekiah's Tunnel

*"...he made a pool, and a conduit, and brought water into the city."* (2 Kings 20:20)

A side-scrolling flight through the tunnel King Hezekiah had cut under Jerusalem.
You are a dove carrying a small lamp from the Gihon Spring to the Pool of Siloam:
1,200 cubits of winding rock, in twelve stretches of a hundred. Mind the walls,
the bats and the loose stones, and light the lamps along the floor to keep your
own from burning out.

(It was called Cavern Raider before, which is why the folder still is.)

![Hezekiah's Tunnel](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is no build step.

| Keyboard | Phone | Action |
|---|---|---|
| Arrows or W A S D | Pad, or lead the dove with a finger on the board | Fly |
| Space (hold to keep shining) | Beam | Shine the beam forward |
| X or B (hold to keep dropping) | Spark | Drop a spark |
| P or Esc | ❚❚ | Pause / resume |
| Space or Enter | The button on screen | Start / carry on |
| ← / → on the start screen | ◀ ▶ | Choose any stretch you have reached |

A mouse works like a finger: hold the button on the board and lead the dove.

- **The rock.** The pale line is exactly what counts as touching.
- **Lamps on the floor.** Reach one with the beam or a spark and it lights up,
  giving you 26 of your 100 oil and 30 points. No oil, no light.
- **Bats** rise as you come near. The beam sends them off unharmed, for 50 points.
- **Loose stones** shake, then fall. The beam breaks them up, for 40 points.
- **The dark.** Some stretches are unlit, and a full lamp shines further.
- **Lamps.** You carry three. Touching anything, or running dry, puts one out, and
  you carry on from the same place with the next. The fifth and ninth stretches
  begin with a spare.
- **Score.** Distance flown, everything you light or clear, and 100 plus your
  remaining oil for each stretch finished.

The tunnel is the same every time, so it can be learned. **Without End**, after the
last stretch in the list, is a new tunnel each time that never reaches the pool.
Your best score and furthest stretch are saved in the browser.

## The history

2 Kings 20:20 and 2 Chronicles 32:30 tell how Hezekiah brought the waters of Gihon
into the city, and the tunnel can still be walked today. An inscription found in it
says that two crews dug toward each other until each could hear the other's voice,
that the water then ran 1,200 cubits, and that the rock stood 100 cubits above
their heads. The stretches are named after that account; the bats, the stones and
the dove are the game's own.

## Development

From the repository root:

```
npm install
npx playwright install chromium
npx playwright test CavernRaider/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
