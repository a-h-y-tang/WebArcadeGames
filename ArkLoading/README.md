# Ark Loading

*"Take thou unto thee of all food that is eaten, and thou shalt gather it to thee."*
(Genesis 6:21)

Help Noah load the ark before the rain begins. Push every crate of food onto a mark. Crates
can be pushed, never pulled, and only one at a time, so think before you push one into a
corner. There are twelve rooms.

![Ark Loading](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Walk, and push | Arrow keys or `W` `A` `S` `D` | The arrow pad, or draw a finger along the floor |
| Walk to a place | | Tap it |
| Walk up to a crate, then push it | | Tap it, and tap again |
| Take back a move | `U` or `Z` | Undo |
| Set the room out again | `R` | Reset |
| See the next push, for five moves | `H` | Hint |
| Leave the room for the next one | `N` | Pause, then Next room |
| Pause | `P` or `Esc` | Pause |

- **Aim:** the fewest moves that can load the room. **Best:** the fewest you have taken.
- **Points:** room 1 is worth 100 and room 12 is worth 1200. You get the whole for loading a
  room in its aim and less for more moves, but never under a quarter. A room you leave pays
  nothing.
- **Undo** is free and gives the move back. What a hint cost stays counted.
- **Stuck?** If a room can no longer be finished, asking for a hint is free and tells you how
  many moves to undo.
- **Rooms:** any room you have reached can be chosen from the menu, starting from no points.
- **High scores:** the best five are kept in the browser with their names. See them from the menu.
- **Coming back:** close the page at any time, and Continue takes you back to the same move.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test ArkLoading/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
