# Doubting Castle

> For all the promises of God in him are yea, and in him Amen.
> — 2 Corinthians 1:20

In John Bunyan's *The Pilgrim's Progress* (1678), Giant Despair shuts Christian up in
Doubting Castle, until he remembers the key he has carried all along: "a key in my
bosom, called Promise". Help him through twelve chambers, from the dungeon door to the
iron gate. Doubts crowd round him; answer them with promises, and be gone before the
giant comes. Each chamber has its own promise from Scripture below the board.

The chambers and the kinds of doubt are made up for the game. The points are only for
play: the promises are given, not won.

Open `index.html` in any browser. There is no build step and no server.

![Doubting Castle](screenshot.png)

## Controls

| Input | Action |
|---|---|
| ← ↑ ↓ → or W A S D | Walk, in eight directions |
| Space (hold to go on) | Speak a promise the way you face |
| P | Pause or resume |
| Arrow buttons, Speak, ❚❚ | The same on a phone or tablet |
| Thumb dragged on the board | Walk that way |

## Rules

- Only one promise can be on its way at a time.
- Any doorway leads to the next chamber. Leave with every doubt answered for **100**
  more points.
- A doubt, one of its darts, or Giant Despair costs one of three **hopes**, and the
  chamber starts afresh. Nothing can harm you for the first second and a half.
- A dart that hits another doubt ends it, but gives no points.
- Giant Despair comes after 20 seconds (14 by the last chamber), or five seconds after
  the last doubt is gone. Walls and promises do not stop him. He starts slower than
  you and ends faster, so leave.
- Each hope left at the iron gate gives **200**.
- Any chamber you have reached can be started from the menu.

| Doubt | What it does | Points |
|---|---|---|
| Fear, a dark cloud | Follows you and throws darts | 50 |
| Worry, green and thin | Hurries after you, throws nothing | 70 |
| Murmur, blue and wide | Keeps its place and throws often | 80 |
| Old doubt, red and square | Slow. Takes two promises | 100 |

The top five scores are kept in your browser with the names you give, and can be
opened from the menu.

## Tests

From the repository root:

```
npx playwright test Berzerk/tests/
```

How it works is in [DESIGN.md](DESIGN.md).
