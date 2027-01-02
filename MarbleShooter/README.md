# Marble Shooter

> I have prepared with all my might for the house of my God … all manner of precious
> stones, and marble stones in abundance. (1 Chronicles 29:2)

King David laid up marble for the temple his son would build, and now it is rolling away.
Stand in the middle of the board and fire marbles into the line: three or more alike pop.
Clear the whole line before the first marble drops into the pit. There are twelve stages,
from the threshing floor where the temple was begun to the finished house.

The verses are from the Bible; the rolling marbles and the pit are made up for the game.

![Marble Shooter](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Mouse | Keys | Touch |
|---|---|---|---|
| Aim | move | `←` `→` or `A` `D` | drag |
| Fire | click | `Space` or `Enter` | lift your finger |
| Swap the two marbles | click the shooter, or **Swap** | `S` | tap the shooter, or **Swap** |
| Pause | **❚❚** | `P` or `Esc` | **❚❚** |

The big marble in the shooter goes next and the small one behind it after that. To fire
nothing after all, drag your finger back to the shooter and lift it there.

- **Every marble that lands pushes those ahead of it one place nearer the pit.** Popping
  the front of the line wins that ground back, so don't spray.
- **Chains.** The marbles behind a gap roll up to close it. If the ends that meet make
  three alike, they pop too.
- A shot that meets nothing costs nothing.
- Every colour has its own sign, so the game does not depend on telling colours apart.

## Scoring

Each pop scores `marbles × 10 × stage`, doubled for the second pop of a chain, tripled for
the third, and so on.

The best five scores are kept in the browser with the name you sign them with. Find them
under **High scores** on the menu. A game left halfway can be continued, and you can start
from any stage you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test MarbleShooter/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
