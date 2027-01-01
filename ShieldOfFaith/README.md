# Shield of Faith

> Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery
> darts of the wicked. (Ephesians 6:16)

Fiery darts fall on six villages in the night. From the watchtower between them, send up
rays of light: where each one arrives, a shield opens and quenches every dart it touches.
There are twelve places to keep, from Hebron, where God said to Abram "I am thy shield", to
Ephesus.

The verses are from the Bible; the darts over the villages are made up for the game.

![Shield of Faith](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Mouse | Keys | Touch |
|---|---|---|---|
| Aim | Move | `←` `↑` `↓` `→` or `W` `A` `S` `D` | |
| Raise a shield | Click | `Space` | Tap the sky |
| Pause | ❚❚ | `P` or `Esc` | ❚❚ |

- **Aim ahead of the dart.** A ray takes a moment to arrive, and the shield a moment to open.
- **You have 25 rays for each place.** One shield can quench several darts.
- **A dart that comes through makes its village dark.** When all six are dark the journey is
  over. After the third, sixth and ninth place one dark village is lit again.

From place to place there are more darts, and they fall faster and closer together.

## Scoring

| | Points |
|---|---|
| Dart quenched | 25 |
| Each village lit at the end of a place | 100 |
| Each ray kept back at the end of a place | 5 |

The best five scores are kept in the browser with the names you give them. Find them under
**High scores** on the menu. A game left halfway can be continued from the start of its
place, and you can start from any place you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test ShieldOfFaith/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
