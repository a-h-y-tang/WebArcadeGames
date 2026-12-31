# Thorns and Thistles

> Thorns also and thistles shall it bring forth to thee; and thou shalt eat the herb of
> the field. (Genesis 3:18)

The wind is blowing balls of thistle into the harvest. Stand under one and throw your cord
straight up. A big thistle breaks into two smaller ones; the smallest blow away as down.
Clear all twelve fields, from Isaac's at Gerar to the threshingfloor of Ornan, where the
temple was built.

The verses are from the Bible; the bouncing thistles are made up for the game.

![Thorns and Thistles](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Keys | Touch |
|---|---|---|
| Walk | `←` `→` or `A` `D` | ◀ ▶ |
| Throw the cord | `Space`, `↑` or `W` | Throw |
| Pause | `P` or `Esc` | ❚❚ |

- **One cord at a time.** You can throw again when it has hit something or reached the
  top. Hold the key to throw again and again.
- The whole length of the cord counts, not only the hook.
- **Don't be touched.** A thistle that touches you costs a life, and the field begins again
  with the score you came to it with.
- A thistle of one size always bounces to the same height.
- **Stone** stops the cord. **Brushwood** is cut down by it. Thistles bounce off both.

Finish the small ones before you break the next big one.

## Scoring

| | Points |
|---|---|
| Each thistle hit | 50 |
| Each field cleared | 200 |
| Each second of daylight left | 10 |
| Each life left after the last field | 500 |

Nothing happens when the daylight runs out, except that it pays no more. You have three
lives, and gain one after the fourth and the eighth field.

The best five scores are kept in the browser with the names you give them. Find them under
**High scores** on the menu. A game left halfway can be continued from the start of its
field, and you can start from any field you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test Pang/tests/
```

[DESIGN.md](DESIGN.md) explains how it works. The folder keeps the game's old name.
