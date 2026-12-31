# Dan's Rearguard

> The standard of the camp of the children of Dan set forward, which was the rereward of
> all the camps throughout their hosts.
> — Numbers 10:25

When Israel marched through the wilderness, the tribe of Dan came last. You are a watchman
of Dan. Walk and sling at once: drive off the beasts, and bring in those who have fallen
behind. The march goes through twelve of the camps in Numbers 33, from Mount Sinai to the
plains of Moab, each with a verse below the board.

The camps are from Scripture. The beasts and stragglers at each are made up for the game.
No beast is killed: a stone sends it running.

Open `index.html` in any browser. There is no build step and no server.

![Dan's Rearguard](screenshot.png)

## Controls

| Input | Action |
|---|---|
| W A S D | Walk, in eight directions |
| ← ↑ ↓ → (hold) | Sling stones that way, in eight directions |
| P | Pause or resume |
| Space or Enter | Start, or the main button of a menu |
| Left stick, right stick, ❚❚ | Walk, sling and pause on a phone or tablet, in any direction |

## Rules

- Drive off every beast and the camp moves on to the next place.
- Touch a straggler to bring them in. The first at a place is worth **100**, the next 200,
  then 300, and so on up to 1000. Beasts leave stragglers alone, and any you do not reach
  come in by themselves once the way is clear, for no points.
- A beast or its venom costs one of three **lives**. You get up in the middle, safe for two
  seconds, and the beasts already driven off stay away.
- Each life left at the end of the march gives **500**.
- Any place you have reached can be started from the menu, with a score of 0.

| Beast | What it does | Points |
|---|---|---|
| Scorpion | Comes straight for you | 100 |
| Ostrich | Runs straight on, and back again from the edge | 125 |
| Adder | Slow. Spits venom, and takes two stones | 150 |
| Wolf | Fast, and heads for where you are going | 200 |

At night you see only what is near, and eyes in the dark. In the wind your stones bend to
the right.

The top five scores are kept in your browser with the names you give, and can be opened
from the menu.

## Tests

From the repository root:

```
npx playwright test RobotArena/tests/
```

How it works is in [DESIGN.md](DESIGN.md).
