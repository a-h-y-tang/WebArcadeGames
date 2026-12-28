# Harvest Heaps

*"Honour the LORD with thy substance, and with the firstfruits of all thine
increase."* — Proverbs 3:9 (KJV)

Gather the field in heaps, and leave as little behind as you can.

![Harvest Heaps](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is nothing to build or install.

Pick a heap of **two or more touching crops of the same kind** and it is gathered
in. The crops above fall into the gap, and an empty column closes up. A crop left
on its own cannot be picked, so the order matters.

There are **twelve harvests**, from *The Garden* (Genesis 2:9) to *The Tree of
Life* (Revelation 22:2). Every one can be cleared completely. Leave no more than
the **Goal** and the next one opens. Your progress is saved in the browser.

| Stars | For |
|---|---|
| ★★★ | Leaving nothing |
| ★★☆ | Leaving up to half the goal, or nothing with a hint |
| ★☆☆ | Meeting the goal |

A heap of `n` crops scores `n × (n − 1)`, so one heap of six (30) beats three
pairs (6). Leaving nothing adds 1000.

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Pick a heap | Click or tap it | Arrows, then Enter or Space |
| Undo a pick, as far back as you like | Undo | U |
| Show a good heap to pick | Hint | H |
| Start the field again | Reset | R |
| Deal another field | New | N |
| Choose a harvest | List | L |

The field sizes itself to the window. On a phone turned sideways, the buttons move
beside it.

## Development

See [DESIGN.md](DESIGN.md) for how it works. From the repository root:

```bash
npm install
npx playwright test SameGame/tests/
```
