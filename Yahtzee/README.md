# Twelve Baskets

A game of five dice. Roll up to three times, hold what you want to keep, and write the dice
in the row where they are worth most. Fill a basket at each of twelve places in the Bible
where there was bread enough.

> Therefore they gathered them together, and filled twelve baskets with the fragments of
> the five barley loaves. — John 6:13

![Twelve Baskets](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

1. **Roll** the five dice.
2. **Hold** the ones you want to keep and roll the others, up to three rolls in all.
3. **Write** the dice in one row of the card. That ends the turn.

Each row is written once. A row the dice do not fit scores 0, and the game asks before it
writes a 0 when another row would score.

### Scoring

| Row | Points |
|---|---|
| Ones to Sixes | the dice of that face, added up |
| Two Fishes | 35 more if those six rows make 63 |
| Three Alike, Four Alike | all five dice, added up |
| Three and Two | 25 |
| Four in Order | 30 |
| Five in Order | 40 |
| Five Loaves (five alike) | 50 |
| Fragments | any five dice, added up |

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Roll | **Space**, **Enter**, **R** or the button | the button |
| Hold a die or let it go | **1** to **5**, or click it | tap it |
| Write in a row | **↑** **↓** and **Enter**, or click it | tap it |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### Two ways to play

- **Twelve places**, from Abraham's tent at Mamre to the shore of Tiberias. Each opens some
  of the rows and sets a goal. Reach it by the last row to go on. The points of every place
  you win add up, and you have three tries for the whole run. Once you have reached a place
  you can start from it, with a score of 0.
- **One full card.** The classic game: all thirteen rows, no goal, as many points as you can.

Each has its own five best scores, kept in your browser with the name you sign. See them
with **High scores** on the menu. Your game is saved after every roll, so you can close the
page and continue later.

### Tips

- Keep Fragments for a turn that goes wrong.
- 2 3 4 5 can become five in order at either end; 1 2 3 4 only at one.
- When nothing fits, write the 0 in a row that is worth little, such as Ones.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Yahtzee/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
