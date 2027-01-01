# Mahjong Solitaire

> O LORD, how manifold are thy works! in wisdom hast thou made them all.
> — Psalm 104:24

Take matching pairs of tiles until the board is clear. There are twelve stacked boards, from
an altar of stones to the city foursquare, with a fresh deal each time. **Every deal can be
cleared.**

Open `index.html` in any browser. There is no build step and no server.

![Mahjong Solitaire](screenshot.png)

## How to play

- A tile is **free** when nothing lies on it and its left or right side is open. Free tiles
  are the bright ones.
- Choose a free tile, then another with the same face, and both are taken. Each face is on
  four tiles.
- Clear the board to open the next. If no two free tiles match you can take pairs back,
  start again, or finish there and keep your points.

| Key | Button | Action |
|---|---|---|
| arrows, then `Enter` or `Space` | the tiles | go to a tile, and choose it |
| `U` or `Ctrl`+`Z` | Undo | take back the last pair |
| `R` | Restart | lay the same deal out again; Undo brings your game back |
| `H` | Hint | show the next pair of a way to clear the board, or say there is none left |
| `N` | New deal, on the menu | deal the board afresh, asking first if a game is in hand |
| `Esc` or `M` | Menu | leave the board; the game is kept and the clock stops |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| Each tile taken | 10 |
| Clearing the board | 500 |
| The board's number, once cleared | 100 times the number |
| Each second under 6 a tile, once cleared | 2 |
| Each undo | −20 |
| Each hint | −50 |

A cleared board never pays less than 100. The best five scores are kept in the browser with
the names you give them. Open them with **High scores** on the menu. The game is saved after
every pair, so you can close the page and go on later.

## Tests

```powershell
npx playwright test MahjongSolitaire/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
