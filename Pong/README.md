# Streets of the City

> And the streets of the city shall be full of boys and girls playing in the streets
> thereof.
> — Zechariah 8:5

A ball game for two friends, one at each end of a street. You send the ball back and
forth with your bats, and it gets quicker all the time. There are twelve streets, set
in places in and around Jerusalem that the Bible names, each with a friend waiting
and a verse of its own.

The friends and the layouts are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Streets of the City](screenshot.png)

## How to play

You have the blue bat, on the left. Get the ball past your friend's bat for a point.
**First to seven points wins the street** and opens the next. If your friend gets
there first, the game is over, and you can try that street again.

- **Aim with the bat.** The middle sends the ball straight and the ends send it off
  at an angle.
- Your friend can only run so fast. A steep ball to the far corner is the one to try.
- The ball also bounces off the walls and whatever stands in the street: baskets,
  jars, pools, wells, trees, booths, towers and sheep, which wander.
- An arrow by the ball shows which way it will be served.

Later streets are quicker and the bats are shorter.

## Controls

| Key or mouse | Touch | Action |
|---|---|---|
| `↑` `↓` or `W` `S`, or move the mouse | slide a finger anywhere, or hold ▲ ▼ | move the bat |
| `P` | ❚❚ | pause |
| `Space` or `Enter` | the button on the card | start, or go on (on the menu `↑` `↓` `W` `S` start too) |
| `←` `→` on the menu | ◀ ▶ | choose a street you have reached |

There is a short count before each serve and after a pause.

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A point won | 100 |
| Each of your returns in it, up to ten | 10 |
| Each point you win a street by | 50 |

A point you lose is worth nothing.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu, where your longest rally is too.

## Tests

```powershell
npx playwright test Pong/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
