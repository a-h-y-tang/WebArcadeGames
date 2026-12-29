# Noah's Ark Pairs

> There went in two and two unto Noah into the ark, the male and the female, as
> God had commanded Noah. (Genesis 7:9)

A memory game. Turn two cards at a time, find every pair, and bring them into the
ark. Twelve boards follow Genesis 6 to 9, from four pairs in fair weather to twenty
under the rainbow.

![Noah's Ark Pairs](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install.

- **Begin the voyage** plays all twelve boards in order for points. It is saved as
  you go, so you can close the page and carry on later, even in the middle of a board.
- **Boards** lets you practise any board you have reached. The fewest moves you have
  taken is kept for each.
- **High scores** shows the five best voyages, each signed with a name.

Two cards that match stay up. Two that do not are turned back after a moment, or as
soon as you turn the next card.

## Points

Each pair is worth 100 points. Each **slip** costs 25, though a cleared board never
earns less than 20 points a pair.

A slip is a miss you could have avoided by remembering: you had already seen the
partner of your first card, or had already seen the second card. Turning over two
cards you have never seen is luck, and costs nothing. A voyage without a slip earns
13,700 points. Between equal scores, the quicker voyage comes first.

## Controls

| Input | Action |
|---|---|
| Click or tap | Turn a card |
| Arrow keys | Move between cards |
| `Enter` or `Space` | Turn the card |
| `P` or `Esc` | Pause and resume |

The game pauses by itself when you leave the page. It fits phones, tablets and
desktops, upright or on their side.

## Tests

From the root of the repository:

```
npx playwright test NoahsArkPairs/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
