# Handfuls of Purpose

A dice game about knowing when to stop. Glean with Ruth in the fields of Bethlehem: roll
six dice, keep the ones that score, and decide whether to roll the rest for more or carry
home what you have.

> And let fall also some of the handfuls of purpose for her, and leave them, that she may
> glean them. — Ruth 2:16

![Handfuls of Purpose](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

1. **Roll** all six dice.
2. **Pick** one or more that score. Dice with a green edge can. Every die you pick must
   count.
3. **Roll** the dice you did not pick, for more, or **Carry** your load home and end the day.
4. If a roll scores nothing, the day's load is lost.
5. When all six dice have counted, you may roll all six again and keep your load.

### Scoring

| Dice | Points |
|---|---|
| Each 1 | 100 |
| Each 5 | 50 |
| Three 1s | 1,000 |
| Three of another face | 100 × the face |
| Four, five or six alike | 1,000, 2,000 or 3,000 |
| 1 2 3 4 5 6 | 1,500 |
| Three pairs | 1,500 |

Sets must come in one roll.

### Controls

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Roll, or go on to the next day | **Space**, **R** or the button | the button |
| Pick a die or put it back | **1** to **6**, or click it | tap it |
| Pick every die that scores | **A** or Pick all | Pick all |
| Carry home | **C**, **B** or Carry | Carry |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### Two ways to play

- **Twelve fields.** Carry home enough in the days you have. Some fields are too far away
  to carry less than a certain load, unless it finishes the field. A field scores the
  points you carry home and 200 for each day left. You have three tries for the whole run.
  Once you have reached a field you can start from it, with a score of 0.
- **Race to 10,000.** The classic game: reach 10,000 in as few days as you can.

Each has its own five best scores, kept in your browser with the name you sign. See them
with **High scores** on the menu. Your game is saved after every roll, so you can close the
page and continue later.

### Tips

- The line under the dice says how often the next roll would score nothing.
- With one or two dice left, a good load is usually worth carrying home.
- You need not pick everything. Keeping one 1 and rolling five dice is safer than keeping
  a 1 and a 5 and rolling four.

## Tests

From the repository root:

```powershell
npm install
npx playwright test /Farkle/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
