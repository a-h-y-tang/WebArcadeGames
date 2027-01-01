# Fallow Ground

> Break up your fallow ground, and sow not among thorns. (Jeremiah 4:3)

The ground has lain untilled, and thorns and serpents have it. Lay bundles of sticks, step
round a corner, and let the fire clear the way. When the last serpent has gone down its
hole, the field is ready for the plough. There are twelve fields, from the ground outside
Eden to the island of Melita, where Paul met a viper in a bundle of sticks.

The verses are from the Bible; the burning is made up for the game.

![Fallow Ground](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Keys | Touch |
|---|---|---|
| Walk | `←` `↑` `↓` `→` or `W` `A` `S` `D` | ◀ ▲ ▼ ▶ |
| Lay a bundle of sticks | `Space` | Lay |
| Pause | `P` or `Esc` | ❚❚ |

- **A bundle blazes up after two seconds**, one cell each way at first. Fire goes straight,
  so round a corner you are safe.
- **Thorns** burn, and stop the fire. **Stone** stops it and does not burn.
- **Fire that reaches another bundle** sets it off at once.
- **Gifts** lie hidden under some thorns. A jar of oil makes the fire reach one cell
  further; a bundle lets one more lie at a time. You keep them from field to field. The
  figures at the foot of the field say how many you have, up to six.
- **Your own fire and the touch of a serpent cost a life.** You come back to the first
  corner, sheltered for two seconds while the pale ring is round you.

Serpents go straight on until something is in the way. Hold a second arrow on the way past
a gap and you turn into it.

## Scoring

| | Points |
|---|---|
| Thorns burnt | 10 |
| Gift picked up | 50 |
| Serpent driven off | 100 |
| Each life left after the last field | 500 |

You have three lives, and gain one after the fourth and the eighth field.

The best five scores are kept in the browser with the names you give them. Find them under
**High scores** on the menu. A game left halfway can be continued from the start of its
field, and you can start from any field you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test Bomberman/tests/
```

[DESIGN.md](DESIGN.md) explains how it works. The folder keeps the game's old name.
