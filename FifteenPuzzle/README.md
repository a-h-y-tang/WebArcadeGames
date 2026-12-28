# Story Mosaic

*"We will tell the next generation the praiseworthy deeds of the LORD."* — Psalm 78:4 (NIV)

A sliding-tile puzzle with pictures. Slide the tiles into the gap until the
mosaic is whole, and read the story it shows.

![Story Mosaic](screenshot.png)

## How to play

Open `index.html` in any modern browser. There is nothing to build or install.

There are **twelve pictures**, from *The Bow in the Cloud* (Genesis 9:13) to
*Five Loaves and Two Fish* (John 6:9). The first four are 3×3, the next five
4×4 and the last three 5×5. Finishing one opens the next. Your stars and a
half-finished board are saved in the browser.

**Classic 15**, the plain numbered puzzle, is in the Pictures list and is dealt
afresh each time.

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Slide a tile | Click or tap it, or drag or swipe | Arrow keys (the way the tile moves) |
| Slide a whole line | Click or tap a tile further along from the gap | |
| Take back a slide | Undo | U |
| Show a good tile to slide | Hint | H |
| Start the board again | Reset | R |
| See the finished picture | Peek | P |
| Turn the tile numbers on or off | Numbers | T |
| Deal a new board (Classic 15) | New | N |
| Choose a picture | Pictures | L |

### Stars

| Stars | For |
|---|---|
| ★★★ | Finishing within the **Goal**, without a hint |
| ★★☆ | Up to twice the Goal, with or without hints |
| ★☆☆ | Finishing at all |

The Goal is one and a half times the fewest moves possible. Each tile that slides
counts as one move, and undoing gives its moves back.

### A tip

Finish the top row and the left column first, and then leave them alone. What is
left is a smaller puzzle.

## Development

See [DESIGN.md](DESIGN.md) for how it works. From the repository root:

```bash
npx playwright test FifteenPuzzle/tests
```
