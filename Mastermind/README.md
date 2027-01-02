# Hard Questions

*"And when the queen of Sheba heard of the fame of Solomon… she came to prove him with hard
questions."* (1 Kings 10:1)

The classic code-breaking game, with precious stones for pegs. A row of stones is hidden. Lay a row
of your own, and learn how near it comes. Twelve questions follow the queen of Sheba's visit to
Solomon, each harder than most before it.

![Hard Questions](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Lay a stone | `1` to `8` | Tap the stone |
| Choose a place in the row | `←` `→` | Tap the place |
| Take a stone back | `Backspace` | ⌫ |
| Clear the row | `Delete` | |
| Check the row | `Enter` | Check |
| Hint, for half the points | `H` | Hint |
| Go on after a question | `Enter` or `Space` | Next question |
| Menu (the game waits for you) | `Esc` | ☰ |

After a guess, the signs beside the row tell how near it was:

- **Green ✓**: a right stone in the right place.
- **Gold ring**: a right stone, but in the wrong place.

They do not say *which* stone they are for. That is the question. A stone laid more often than the
hidden row has it counts only as often as it is there.

The line under each question's name gives its rules: how many places and stones it has, and whether
a stone can come twice. The fourth question is the classic game: four places, six stones that may
repeat, ten guesses.

- **Chances:** you have three. A question missed costs one and is asked again with other stones.
  With the third miss the game ends.
- **Points:** 100 times the question's number, and 50 for each guess left over. After the twelfth
  question, 500 for each chance left.
- **Hint:** opens one place of the hidden row, once in each question, and halves its points.
- **Questions:** start at any of the twelve from the menu. Starting at the first can earn the most.
- **High scores:** the best five are kept in the browser with their names. See them from the menu.
- **Coming back:** close the page at any time, and Continue takes you back to the same row.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test Mastermind/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
