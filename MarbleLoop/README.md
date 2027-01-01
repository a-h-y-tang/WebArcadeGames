# Prepare the Way

> "Prepare the way for the people. Build up, build up the highway! Remove the
> stones." Isaiah 62:10

Stones roll down the road toward the city gate. Throw stones in among them: three
or more alike that touch are cleared away. Clear the whole road before the first
stone blocks the gate. There are twelve roads, from the Jericho Road to the Way of
Holiness.

![A road with stones rolling toward the gate](screenshot.png)

## How to play

Open `index.html` in a browser, or choose the game in the game browser.

| To | Mouse and keyboard | Touch |
|---|---|---|
| Aim | Move the mouse, or ← → (A D) | Drag |
| Throw | Click, or Space | Lift your finger |
| Think again | | Bring your finger back to the launcher, then lift |
| Swap the two stones | S, or click the launcher | **Swap**, or tap the launcher |
| Pause | P | **❚❚** |

- **Combos.** The stones behind a gap rush forward to close it. If the ends that
  meet make three alike, they go too. Each clearing within 1.4 seconds of the last is
  worth more, up to five times.
- **A throw buys ground.** A stone set into the line pushes the ones behind it back.
  One that lands in front of the leader does not.
- **Ringed stones** appear from the third road. Clear one with a white ring (❚❚) and
  the stones rest for four seconds; a gold ring (◀◀) rolls them back up the road.
- **Every colour has its own sign**, so the game does not depend on telling colours
  apart.
- **Three lives.** If the gate is blocked the road starts again, with the score you
  brought to it.

## Scoring

| For | Points |
|---|---|
| Clearing `n` stones | `10 × n × combo` |
| Clearing a road | `100 × its number` |
| Each life left after the last road | `500` |

The best five scores are kept in the browser with the names you give, and open from
**High scores** on the home screen. A road once reached can be chosen there too.

## Tests

From the repository root:

```sh
npx playwright test MarbleLoop
```

How it works is in [DESIGN.md](DESIGN.md).
