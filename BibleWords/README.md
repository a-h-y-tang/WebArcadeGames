# Bible Words

*"Thy word is a lamp unto my feet, and a light unto my path."* (Psalm 119:105)

Find the hidden five-letter Bible word in six tries. Twelve scrolls lead from Genesis to
Revelation, each hides three words, and every word comes with its verse.

![Bible Words](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Type a letter | `A` to `Z` | Tap the letter |
| Take a letter away | `Backspace` | ⌫ |
| Guess | `Enter` | ↵ |
| Show the verse, for half points | `?` | Show the verse |
| Go on after a word | `Enter` or `Space` | Next word |
| Menu (the game waits for you) | `Esc` | ☰ |

After a guess every letter gets a colour and a sign:

- **Green ✓**: in the word, and in the right place.
- **Gold ↔**: in the word, but in another place.
- **Dark**: not in the word. A letter guessed more often than the word has it is dark too.

Any of more than 5,700 five-letter words may be guessed, Bible names included. The name of the
scroll is your first clue.

- **Lamps:** you have three. A word missed puts one out, and with the third the game ends. A
  scroll finished without a miss lights one again.
- **Points:** 600 for a word at the first try, and 100 less for each try after it. A finished
  scroll gives 100 for each lamp still burning.
- **Scrolls:** any scroll you have reached can be chosen from the menu, starting from no points.
- **High scores:** the best five are kept in the browser with their names. See them from the menu.
- **Coming back:** close the page at any time, and Continue takes you back to the same guess.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test BibleWords/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version. The word
list is built from [SCOWL](http://wordlist.aspell.net/); its notice is in `words.js`.
