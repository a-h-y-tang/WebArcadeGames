# Led to Water

> Doth not each one of you on the sabbath loose his ox or his ass from the stall, and
> lead him away to watering?
> — Luke 13:15

The ox is thirsty, and the stall is crowded. Slide the hay racks, the mangers and the
lambs out of his way, and lead him out by the gate at the bottom. There are twelve
stalls, each harder than the last. The twelfth is the classic board of this old
sliding-block puzzle, which takes 81 moves at best.

Open `index.html` in any browser. There is no build step and no server.

![Led to Water](screenshot.png)

## How to play

Pieces slide over clear floor. They never turn, and never pass over each other. Posts
do not move.

| Input | Action |
|---|---|
| Drag a piece | it follows, round corners too |
| Click or tap a piece | it moves if there is only one way to go; if not, it is picked up |
| Click or tap clear floor | the piece picked up goes there, if it can (white dots show where) |
| `Space`, `Shift`+`Space` | pick up the next or the last piece that can move |
| Arrow keys or `W` `A` `S` `D` | move the piece picked up |
| `U`, or **Undo** | take the last move back, or a start over |
| `H`, or **Hint** | see the next move of the shortest way, for three moves |
| `R`, or **Start over** | set the stall out again and count from nothing |
| `P`, or **Pause** | pause, end the journey, or go to the menu |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

One piece going any distance is one move. **Aim** is the fewest moves the stall can be
done in. Stall 1 pays up to 100 points, stall 2 up to 200, and so on to 1200. Match
the aim for full pay; take twice as many moves and the stall pays half. No stall pays
less than a quarter.

A journey is saved as you go, so you can close the page and carry on later. When it
ends, a top five score can be signed. **High scores** on the menu shows the list. You
can start from any stall you have reached.

See [DESIGN.md](DESIGN.md) for how it works.
