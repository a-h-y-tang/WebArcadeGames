# Temple Vessels

> Also Cyrus the king brought forth the vessels of the house of the LORD.
> — Ezra 1:7

King Cyrus is sending the vessels of the temple home, but word has not reached the
storehouse guards. Find every vessel, then climb out at the top. You cannot jump
and you cannot fight, but you can **dig**: open the brick beside your feet and let
a guard walk into the hole. Twelve storehouses, each with a verse.

The storehouses and their guards are made up for the game. The Bible tells of no
chase: Cyrus gave the vessels back freely.

Open `index.html` in any browser. There is no build step and no server.

![Temple Vessels](screenshot.png)

## How to play

- Run over a **vessel** to take it. When you have them all, blue **ladders home**
  appear. Climb one to the top row.
- Only **brick** can be dug, and only while standing on a floor: not from a ladder
  or a rope. Grey stone cannot be dug.
- A guard who walks into a **hole** is stuck for three seconds. You can run over
  his head.
- A hole closes after five seconds, and flickers first. A guard still in it goes
  back to his post. If you are in it, you lose a life.
- A hole is also a way down. Step in and press down to drop through, if there is
  space below. Some vessels are walled in and can only be reached that way.
- A guard who touches you costs a life. You keep what you have found.

Nothing moves at a new start until you do, so there is time to look around.

## Controls

| Key | Touch | Action |
|---|---|---|
| `←` `→` or `A` `D` | ◀ ▶ | run |
| `↑` `↓` or `W` `S` | ▲ ▼ | climb; down lets go of a rope |
| `Z` or `,` | ◀ Dig | dig to the left |
| `X` or `.` | Dig ▶ | dig to the right |
| `P` or `Esc` | ❚❚ | pause |
| `Space` or `Enter` | the button | start, go on |

It plays on a phone, upright or sideways, and on any size of window. On a small
screen the board follows you, and arrows at its edges point to vessels (gold) and
guards (red) out of sight.

## Scoring

| | Points |
|---|---|
| A vessel | 100 |
| A guard falls in a hole | 50 |
| A hole closes on a guard | 100 |
| Climbing out | 500, and 100 for each life left |
| Each second under two minutes | 5 |

Only the first ten catches in a storehouse pay. You have three lives, and gain one
after the fourth and eighth storehouses. Any storehouse you have reached can be
started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test TempleVessels/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
