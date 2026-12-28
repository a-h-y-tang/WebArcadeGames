# Place of Sapphires

*"The stones of it are the place of sapphires: and it hath dust of gold."* — Job 28:6

A dig-and-collect game about the miners of Job 28, built with HTML5 Canvas.
Tunnel through the earth, gather sapphires and reach the way out, without a
falling stone landing on you. (It was called Boulder Dash before, which is why
the folder still is.)

![Place of Sapphires](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is no build step.

| Keyboard | Phone | Action |
|---|---|---|
| Arrows or W A S D | Pad, or swipe the board | Dig and walk; hold to keep going |
| ← / → into a stone | ◀ / ▶ into a stone | Push it, if there is room behind it |
| P or Esc | ❚❚ | Pause / resume |
| R, while paused | Restart Shaft | Start the shaft again, for a life |
| Space or Enter | The button on screen | Start / carry on |
| ← / → on the start screen | ◀ ▶ | Choose any shaft you have reached |

- **Sapphires** open the way out once you have the number shown. Any beyond
  that are worth double.
- **Stones** stay put while something holds them up. Dig away what is under one
  and it falls. One resting just above you is safe; one already falling is not.
  Sapphires fall too, and are just as heavy.
- **Rolling:** a stone on top of another stone or sapphire rolls off to a side
  that is open.
- **Water** runs down and sideways through open tunnels, but earth holds it back
  and it never rises. You cannot walk into it, and it sweeps you away if it
  reaches you. A stone will dam it.
- **The lamp** has only so much oil. Whatever is left when you get out is worth
  points.
- **Three lives.** Losing one starts the shaft again; losing the last ends the
  run, and the next can begin at the same shaft.

There are twelve shafts, one for each of the first twelve verses of the chapter.
Your best score and furthest shaft are saved in the browser.

See [DESIGN.md](DESIGN.md) for how it works.
