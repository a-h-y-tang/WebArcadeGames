# Ark Builder

*"Make thee an ark of gopher wood; rooms shalt thou make in the ark, and shalt pitch it within and
without with pitch."* (Genesis 6:14)

Help Noah build the ark, one timber at a time. Twelve stages follow the work from the keel to the
day the LORD shut him in.

![Ark Builder](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Drop the timber | `Space`, `Enter` or `↓` | Tap or click the yard |
| Menu (the timber waits for you) | `Esc` | ☰ |

A timber swings to and fro above the stack. Drop it as straight as you can on the one below.

- **Whatever hangs over is sawn off**, and the next timber is only as wide as what is left.
- **A perfect drop**, almost exactly in line, loses nothing and gives back a little width.
- **A miss ends the game.** A stray second tap while a timber is still at the wall is forgiven.
- **Each stage** asks for a number of timbers and starts again with a wide one. The timbers move
  faster as you build. From the second stage they come from both sides in turn, and from the fifth
  the wind makes them quicken and slow.

| Points | |
|---|---|
| A timber laid | 1 |
| A perfect drop | 2 |
| A stage finished | 10 |

- **High scores:** the best five are kept in the browser with their names. See them from the menu.
- **Stages:** any stage you have reached can be chosen from the menu, starting from no points.
- **Coming back:** close the page at any time, and Continue takes you back to the same stack.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test ArkBuilder/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
