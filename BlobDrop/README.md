# Dew of Hermon

*"As the dew of Hermon, and as the dew that descended upon the mountains of
Zion"* (Psalm 133:3)

Dew falls two drops at a time. Join **four or more alike**, side to side, and
they are gathered. Whatever was above them falls, and may join up in its turn:
that is a **chain**, and chains are where the points are. Gather enough dew to go
on to the next of twelve places, south from Mount Hermon to Mount Zion.

![Dew of Hermon](screenshot.png)

This game used to be called Blob Drop.

## How to play

Open `index.html` in a browser. There is nothing to install or build.

| | Keyboard | Phone | On the board |
|---|---|---|---|
| Move | ← → or A D | ◀ ▶ | Drag sideways |
| Turn | ↑, W or X (Z the other way) | Turn | Tap or click |
| Lower a row | ↓ or S | | Drag down |
| Drop | Space | Drop | |
| Pause | P | ❚❚ | |
| Restart the run | R | | |

- The outlines show where each drop will come to rest, and **Next** shows what follows.
- Each colour has its own sign: a flower, a sun, a leaf and a moon.
- From the fourth place on there is **dry ground**. Gather dew beside it to water it away.
- If there is no room for the next pair you lose one of three lives and the place
  starts again.
- Once you have reached a place you can start from it on the menu.

## Scoring

| For | Points |
|---|---|
| Each drop gathered, and each patch of ground watered | 10 × the length of the chain |
| Clearing a place | 250 |
| Each life left after the twelfth place | 1000 |

A chain's length counts for everything in it, the first group too. The best five
scores are kept in your browser with the name you give, and open from **High
scores** on the home screen.

## Development

[`DESIGN.md`](DESIGN.md) explains how it works. To run its tests, from the root
of the repository:

```powershell
npx playwright test BlobDrop/tests/
```
