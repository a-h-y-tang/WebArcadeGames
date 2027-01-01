# Rocks of the Wild Goats

> Then Saul took three thousand chosen men out of all Israel, and went to seek
> David and his men upon the rocks of the wild goats. — 1 Samuel 24:2

You run for David. Gather his friends out of twelve hiding places, from the stone
Ezel to the hill of Hachilah, before Saul's searchers find you. Scatter a little
grain and the wild goats crowd the path behind you.

The places and verses are from 1 Samuel 20–27. The mazes, the runner and the goats
that come for grain are made up for the game.

Open `index.html` in any browser. There is no build step and no server.

![Rocks of the Wild Goats](screenshot.png)

## How to play

Reach every friend to clear a place. The maze is bigger than the board; the map
shows all of it.

- **The singer**, in gold, makes every friend after him count double, so look for
  him first.
- **Grain** is your food as well as your defence. The bag lasts about a minute.
- **Goats** come to a handful of grain, behind you. A searcher who runs into them
  is held for three seconds, and you can slip past him.
- **Bread** puts back 40% of the bag.
- **Caves** come in pairs of one colour. Go in at one and you come out at the
  other. Searchers do not know the way.
- **Searchers**, in red, come straight for you, but you are faster. **Scouts**, in
  black, make for the road ahead of you.

Being caught, or running out of grain, costs a life and sends you back to the
middle with a full bag. Friends you have gathered stay gathered.

## Controls

| Key | Touch | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | d-pad, or swipe on the board | run; the next turn is remembered |
| `Space` or `Enter` | Grain | scatter grain |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A friend | 100 |
| A friend after the singer | 200 |
| Each 1% of grain left when a place is cleared | 10 |

You have three lives, and gain one after the fourth and eighth places. Any place
you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open
them with **High scores** on the menu.

## Tests

```powershell
npx playwright test RallyX/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
