# Gopher Wood

*"Make thee an ark of gopher wood."* (Genesis 6:14)

Help Noah cut the timber for the ark. Chop a tall trunk from the left or the right, always on the
side where no branch is coming down, and be quick: daylight fades, and every chop wins a little of
it back. Twelve stages follow Genesis 6 and 7, and the ark behind the tree grows with every plank.

![Gopher Wood](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Chop on the left | `←` or `A` | ◀ Chop, or the left half of the picture |
| Chop on the right | `→` or `D` | Chop ▶, or the right half of the picture |
| Start, or go on to the next stage | `Enter`, `Space` or a chop key | The gold button |
| Menu (the game waits for you) | `Esc` or `P` | ☰ |

Every chop brings the trunk down by one piece. Look at the piece above the lowest one: if it has a
branch on the side you chop from, the game is over. The other side is always clear.

- **Daylight** is the green bar. It fades faster at each stage, and the game ends when it is gone.
- **Planks** are the gold bar. Cut them all and the stage is done.
- **Points:** 10 for each plank, and at the end of a stage 1 for each tenth of a second to spare.
- **Stages:** any stage you have reached can be chosen from the menu, starting from no points.
- **High scores:** the best five are kept in the browser with their names. See them from the menu.

| # | Stage | Genesis | Planks |
|---|---|---|---|
| 1 | Gopher Wood | 6:14 | 10 |
| 2 | Rooms in the Ark | 6:14 | 12 |
| 3 | Pitch Within and Without | 6:14 | 14 |
| 4 | Three Hundred Cubits | 6:15 | 16 |
| 5 | Fifty Cubits Broad | 6:15 | 18 |
| 6 | A Window Above | 6:16 | 20 |
| 7 | The Door in the Side | 6:16 | 22 |
| 8 | Lower, Second and Third | 6:16 | 24 |
| 9 | Two of Every Sort | 6:19 | 26 |
| 10 | Food for the Voyage | 6:21 | 28 |
| 11 | Thus Did Noah | 6:22 | 30 |
| 12 | The Lord Shut Him In | 7:16 | 32 |

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test GopherWood/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
