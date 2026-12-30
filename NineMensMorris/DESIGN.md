# Nine Men's Morris — Design

## Concept

The old board game of making mills, played against the computer in twelve places
around an abbey. The setting is a real one: morris boards can still be seen cut into
the cloister seats of English cathedrals. The name is the game's traditional one and
nobody's trademark, so it stays.

## Mechanics

The rules of nine men's morris are unchanged: place nine stones each, then slide them
along the lines, then fly with the last three. Three in a line is a mill and takes a
stone, from outside a mill if there is one. A side with two stones left, or no move,
loses.

Draws are new. Before, two careful players could slide back and forth for ever. A
game is drawn when a position comes up three times, when 50 turns pass without a
mill, or when the placing fills the board (possible only with twelve men).

### The boards

All three are traditional forms of the game, built by one function, `makeBoard()`.

| Board | Points | Stones | Differs in |
|---|---|---|---|
| Six | 16 | 6 | Two squares, mills only on their sides, no flying |
| Nine | 24 | 9 | — |
| Twelve | 24 | 12 | Lines across the corners, which also make mills |

Points are numbered in reading order.

### The twelve places

`places.js` holds each place's board, verse, tip and the strength of the computer
there.

### Journey, tries and score

- A win pays `winPoints()`, then the next place opens. A loss takes one of three
  tries. A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries. Taking back a mill before
  choosing a stone is free, since nothing has been learnt by it.
- The journey ends at the last try, after place twelve, or by choice from the menu.
