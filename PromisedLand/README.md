# Promised Land

> How long are ye slack to go to possess the land, which the LORD God of your fathers hath given you?
> — Joshua 18:3

Claim the land by fencing it off, one field at a time, while a whirlwind and the little
foxes try to stop you. There are twelve lands, from the Jordan to Shechem, each named in
the book of Joshua and each with its own shape and verse.

![Promised Land](screenshot.png)

## How to play

You walk along the edge of the land you own. Step off it into the open and you draw a
**fence**. When the fence touches your own land again, the field it closes off is yours.
The side the whirlwind is on is never claimed. Own **75%** of a land to go on to the next.
Water and rock cannot be fenced, and are not counted.

You have three lives. You lose one, and the fence in hand, to:

- **The whirlwind**, if it crosses the fence you are drawing. On the edge you are safe from it.
- **The foxes** (Song of Solomon 2:15), which run along the edge and hunt you. They
  cannot follow you into the open.
- **The brushfire**, which lights where the fence began if you stop part way, and burns
  along it towards you. Keep moving and it stays where it is.

Each land has a faster whirlwind than the last, and there are more foxes, up to five.

## Controls

| Keys | Touch | |
|---|---|---|
| Arrows or WASD | arrow buttons, or drag over the field and hold | walk and fence |
| hold Shift or Z | hold **Slow** | fence at half speed, for double points |
| P | ❚❚ | pause |
| Space or Enter | the buttons shown | start, go on |

## Points

| | |
|---|---|
| each cell claimed | 10 |
| if the whole fence was drawn slowly | 20 |
| each land cleared | 1000 |

The five best scores are kept in the browser with the name you give, and are on the menu
under **High scores**. You can start from any land you have reached.

## Running it

Open `index.html` in a browser. There is nothing to build. To run the tests:

```powershell
npx playwright test PromisedLand/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
