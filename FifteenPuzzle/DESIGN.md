# Story Mosaic — Design

## Concept

A sliding-tile puzzle whose tiles make a picture. Twelve mosaics, each of a Bible
story, are put back together in order from Genesis to John. The setting is the
mosaic floors of early churches and synagogues, which told the same stories in
small coloured stones.

It began as *15 Puzzle*, one endless numbered 4×4 board. That game lives on
inside it as **Classic 15**.

It runs in the browser with no build step. Open `index.html`.

## Files

| File | Holds |
|---|---|
| `scenes.js` | The twelve pictures: boards, pars, stories, and the code that paints them |
| `solver.js` | The solver, used for hints and by the tests |
| `game.js` | Rules, saving, layout, drawing and input |
| `tests/classic.spec.js` | The original suite, now run against Classic 15 |
| `tests/story-mosaic.spec.js` | Pictures, solver, hints, stars, saving, layout |
| `tests/story-mosaic.touch.spec.js` | The same game played by touch on an emulated iPhone |

## Mechanics

- `board` is a flat array, row by row. `0` is the gap; tile *n* belongs at index
  *n* − 1. The gap belongs last.
- A tile slides when it shares a row or column with the gap, along with every
  tile between. **Each tile moved counts one move.**
- `trail` lists where the gap was before each slide, which is all Undo needs.
  Undo takes back the whole slide and its moves.
- The clock runs from the first slide. It stops while the list is open or the
  page is hidden.

### Levels

| # | Picture | Board | Par |
|---|---|---|---|
| 1 | The Bow in the Cloud | 3×3 | 6 |
| 2 | Count the Stars | 3×3 | 10 |
| 3 | A Coat of Many Colours | 3×3 | 16 |
| 4 | The Basket in the Reeds | 3×3 | 22 |
| 5 | Through the Sea | 4×4 | 14 |
| 6 | Beside Still Waters | 4×4 | 20 |
| 7 | David's Harp | 4×4 | 26 |
| 8 | Fed by Ravens | 4×4 | 32 |
| 9 | The Great Fish | 4×4 | 38 |
| 10 | The Star over Bethlehem | 5×5 | 26 |
| 11 | A Net Full of Fish | 5×5 | 34 |
| 12 | Five Loaves and Two Fish | 5×5 | 42 |

Every board is fixed, and par is exactly the fewest moves that solve it; a test
solves each one to prove it. The goal shown is par × 1.5, for three stars. Two
stars are given up to par × 3. A hint caps the result at two stars and sets no
record.

### Hints

`Solver.quick()` is a best-first search guided by how far each tile is from home,
plus two for each tile that must step out of its own line (linear conflict). It
looks for the shortest answer first. If that takes too long it searches again
with the estimate weighted more heavily, which gives a longer answer soon. Random
5×5 boards measured 60 ms on average and 231 ms at worst.

The rest of the answer is kept in `plan`, so following hints always reaches the
end. A fresh search at every step could point back and forth between two routes.

### Pictures

Each scene is drawn with canvas shapes, shrunk to 96×96 colours, and laid as that
many stones with slightly uneven shades. A patterned border shows which tiles are
edges and corners. There are no image files. A test compares every pair of tiles
in each picture, so that all of them can be told apart with the numbers off.

### Saving

| Key | Holds |
|---|---|
| `storymosaic-progress` | Stars and best moves for each picture, and the numbers setting |
| `storymosaic-board` | The board in play, with its trail, clock and whether a hint was used |
| `fifteen-best-moves`, `fifteen-best-time` | Classic 15 records, kept from the old game |

A saved board is used only if its trail leads back to the right starting board in
the right number of moves. Anything else is ignored.

## Controls

See the table in [README.md](README.md). An arrow or a swipe names the way a
*tile* moves. A swipe that starts on a tile in line with the gap slides that
tile; any other swipe slides the one beside the gap.

## Layout

`fitBoard()` measures what surrounds the board and makes the board as large as
the rest of the window allows. In a short, wide window, such as a phone on its
side, everything else moves into a column beside it. The canvas matches the
screen's own pixel density.

## Bugs fixed

1. Every deal used exactly 200 single steps, so the gap could only ever start on
   half of the squares.
2. The game did not load where browser storage is blocked.
3. Alt+Left and other browser shortcuts with an arrow were taken by the game.
4. The right mouse button slid tiles.
5. The board was a fixed 500 pixels: too tall for a short window, and blurred on
   a high-density screen.
6. An unreadable saved best was shown as it stood and could never be beaten.
7. The fastest time was saved but never shown.
8. The clock kept counting while the page was hidden.
9. Reloading the page lost the board.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way and
written down here.

- **A picture puzzle instead of more numbered boards.** The collection already
  has *Sliding Puzzle*, which is the same numbered 4×4 game.
- **The folder, link and catalogue id are unchanged**, so existing links work.
- **The first 5×5 has a lower par than the last 4×4.** A larger board is harder
  at the same number of moves, so each size starts gently.
- **Three stars do not ask for par itself.** Few people could find a 42-move
  answer exactly.
- **Numbers are on at first.** They make it kinder to children; turning them off
  costs or earns nothing.
- **Jesus is not pictured** in the two Gospel scenes from his ministry. In the
  Bethlehem scene the child is only a wrapped shape in the manger.
- **Story lines are short retellings**, and only words in quotation marks are
  quoted (NIV, shortened).
- **The difficulty has not been tried by a person.**
