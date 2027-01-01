# Fruit Slice

> … and they shall beat their swords into plowshares, and their spears into pruninghooks.
> (Isaiah 2:4)

Fruit flies up from the orchard. Sweep your pruninghook through it before it falls, and as
much of it as you can in one stroke. Mind the stones that come up with it. There are twelve
orchards, from the Good Land of Deuteronomy 8 to the mountains of Samaria.

The verses are from the Bible; the flying fruit is made up for the game.

![Fruit Slice](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Mouse and keys | Touch |
|---|---|---|
| Cut | Hold the button and sweep | Swipe |
| Pause | `P` or `Esc` | ❚❚ |
| Start | `Space`, `Enter` or the button | The button |

- **Fill the basket** to clear the orchard.
- **Don't let fruit fall.** You have three lives and each fruit that falls past costs one.
  Clearing an orchard gives one back.
- **Don't strike a stone.** One is enough to end the harvest. Stones are grey with a pale
  rim. Let them fall; that costs nothing. Brushing the very edge is forgiven.
- A stroke may begin anywhere, also outside the picture.

## Scoring

| | Points |
|---|---|
| A fruit | 1 |
| Each further fruit in the same stroke | 3 |
| Each orchard cleared | 10 |
| Each life left when an orchard is cleared | 5 |

A stroke lasts until you lift the blade, or until half a second goes by without a cut.

The best five scores are kept in the browser with the names you give them. Find them under
**High scores** on the menu. A harvest left halfway can be continued from the start of its
orchard, and you can start from any orchard you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test FruitSlice/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
