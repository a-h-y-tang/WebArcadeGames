# 2048

The sliding tile puzzle. Slide every tile at once; when two equal tiles meet they join
into one worth double. A new tile arrives after each turn. Reach the goal, then go on for
as long as there is a move left.

Classic is the original four by four board with its goal of 2048. Eleven more boards come
in other shapes, some with stones in the way. Reaching a board's goal opens the next.

## Play

Open `index.html` in a browser. There is nothing to install.

## Controls

| | Keyboard | Touch or mouse |
|---|---|---|
| Slide | Arrow keys or WASD | Swipe |
| Undo, three times a game | U | Undo |
| New game | N | New |
| Menu | M or Esc | Menu |
| Choose a board, on the menu | ← → | ◀ ▶ |

With a mouse, the buttons work but sliding needs the keyboard.

## Scores

- Each join scores the value of the new tile.
- Every board keeps its own top five, signed with your name. See them under **High
  scores** on the menu.
- Scores, unfinished games and opened boards are kept in the browser's local storage.

## How it works

See [DESIGN.md](DESIGN.md).

## Tests

From the root of the repository:

```
npx playwright test 2048/tests/
```
