# Slime Volley

A physics volleyball match between two slimes, built with plain HTML5 canvas and
JavaScript — no build step, no dependencies. You are the green slime on the left;
a computer-controlled rival defends the right. Keep the ball off your own sand
and land it on theirs. First to **7 points** wins the match, and there are
**twelve rivals** to beat, each on their own beach.

![Slime Volley screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer or a phone. Press
**Space** (or click **Start Match**) to begin.

| Key | Action |
|---|---|
| ← / A | Walk left |
| → / D | Walk right |
| ↑ / W | Jump |
| Space | Start / restart the match — and jump while playing |
| P | Pause / resume |
| ← / → on the start or result screen | Choose a rival you have reached |

**On a phone** use the ◀ ▶, **Jump** and ❚❚ buttons; tapping the court also
jumps. Upright, the buttons sit below the court. Sideways, they sit on either
side of it. The court resizes to fit whatever screen it is on.

## High scores

Every match earns points, won or lost:

- **A point won** is worth 10 × the round, plus one for each hit in its rally.
- **Winning the match** adds another 10 × the round for every point you won by.

So 7–3 against Pebble in round 2 is 140 for the seven points and 80 for the
margin, plus the rallies. A top five score asks for your name. Open **High
Scores** on the start or result screen to see the list, which is kept in this
browser. A match you leave from the pause screen (**Leave Match**) counts too.

## The twelve rivals

| # | Rival | Court | Look out for |
|---|---|---|---|
| 1 | Pip | Home Beach | |
| 2 | Pebble | Shell Cove | |
| 3 | Dune | Sandy Point | |
| 4 | Coral | Coral Bay | Taller net |
| 5 | Breeze | Windy Spit | Wind → |
| 6 | Marsh | Reed Shallows | |
| 7 | Cedar | Cedar Shore | Taller net |
| 8 | Gale | North Cape | Wind ← |
| 9 | Ember | Sunset Strand | |
| 10 | Flint | Rocky Ledge | Taller net |
| 11 | Storm | Storm Point | Wind →, taller net |
| 12 | King Tide | Lighthouse | Wind ←, taller net |

Each rival is quicker and reads the ball better than the last. Winning unlocks
the next one; losing costs nothing, so try again as often as you like. Progress
is saved in the browser, and any rival you have reached can be replayed.

## Tips

- A slime is a **dome**, so the angle the ball leaves at depends on where you
  make contact. Meet it on the outside flank for a flat, fast drive; take it dead
  centre for a high lob over the net.
- **Jump into the ball** to add pace, and **walk into it** to add sideways drift —
  both of your slime's velocities are passed on to the ball.
- Neither slime can cross the net, and neither can jump twice without landing
  first.
- The net is solid. Balls can rattle off its side or clip the tape and trickle
  over, so a rally is never quite over until the ball hits the sand.
- The side that **wins a point serves next**: the ball hangs briefly above their
  court, then drops.
- Rivals **tire**: the longer a rally lasts, the more they misjudge the ball.
- Your longest **rally** (*Best*) is tracked and saved in the browser's
  `localStorage`.

## Development

Slime Volley follows the repo-wide test setup. From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test SlimeVolley/tests/
```

See [DESIGN.md](DESIGN.md) for how the physics, the opponent AI and the
deterministic simulation loop are built — and for the assumptions behind the
match rules.
