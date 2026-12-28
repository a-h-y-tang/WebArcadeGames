# Walk Together

*"Can two walk together, except they be agreed?"* Amos 3:3 (KJV)

Dominoes with a friend. The bones make a road, and where two of them touch their
numbers must agree. Walk twelve roads that people in the Bible walked side by
side, from Abraham and Isaac to Paul and Silas.

![Walk Together](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to build.

1. You and your friend, who is played by the computer, are dealt seven bones each.
   Whoever holds the highest double has to lead with it.
2. Take turns laying a bone at either end of the road so that the touching numbers
   match. The bones that fit are bright.
3. If nothing fits, draw from the pile until something does. If there is nothing to
   draw, pass.
4. Lay your last bone to win the hand and score the pips your friend still holds. If
   both of you pass, the lighter hand wins and scores the heavier one.
5. The first to reach their own goal wins the road.

Some roads change the rules:

- **No drawing.** If nothing fits, you pass.
- **Counting fives.** When the two ends add up to 5, 10, 15 or 20, whoever laid the
  bone scores that at once. A double at an end counts both halves.

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Lay a bone | Click it, or **←** **→** and **Enter** | Tap it |
| Choose an end, when both fit | Click a yellow space, or **L** / **R** | Tap a yellow space |
| Draw | **D** or Draw | Draw |
| Pass | **P** or Pass | Pass |
| Menu | **M** or Menu (**Esc** closes it) | Menu |

### The journey

- You have three tries. Losing a road uses one, and every third road you finish gives
  one back.
- A road pays 100 points, 20 for each road number and 2 for each point you are ahead.
- The best five scores are kept in your browser with the name you sign. See them with
  **High scores** on the home screen.
- Your journey is saved after every move. Once you have reached a road you can start
  a new journey from it, with a score of 0.

**Plain game** is draw dominoes, first to 100, against a gentle, steady or keen
friend. It is not scored.

### Tips

- Lay heavy bones and doubles early.
- When your friend draws or passes, remember the numbers at the ends. Your friend had
  neither of them.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Dominoes/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
