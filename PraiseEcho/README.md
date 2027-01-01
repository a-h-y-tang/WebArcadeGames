# Praise Echo

*"Praise him with the sound of the trumpet: praise him with the psaltery and harp."* (Psalm 150:3)

A musical memory game. A melody plays round a ring of instruments. Echo it, note for note, and it
comes back one note longer. Twelve songs follow the singers of the Bible, from the Red Sea to
Paul and Silas in prison. The last one has no end.

![Praise Echo](screenshot.png)

## How to play

| Do this | Keyboard | Touch or mouse |
|---|---|---|
| Strike a pad | `1` to `6`, in reading order | Tap it |
| Hear the melody again, for half its points | `H` | Hear again |
| Sound on or off | `M` | The speaker |
| Go on after a song | `Enter` or `Space` | Next song |
| Menu (the game waits for you) | `Esc` | ☰ |

`Tab` also moves between the pads, and `Enter` strikes the one it is on.

- **Listen:** the pads light up and sound one after another. Wait for "Your turn".
- **Echo:** strike the same pads in the same order. Then the melody plays again with one more note.
- **Chances:** you have three. A wrong note costs one, shows which was right, and the same melody
  plays again. The third wrong note ends the game.
- **Points:** 10 for each note of a melody echoed whole. A finished song brings 100 times its
  number.
- **Songs:** start at any of the twelve from the menu. Later songs have more instruments and longer,
  quicker melodies. The twelfth is the first version of this game: four instruments, from one note,
  for as long as you can.
- **High scores:** the best five are kept in the browser with their names, and with the longest
  melody each player echoed. See them from the menu.
- **Coming back:** close the page at any time, and Continue takes you back to the same melody.

The game can be played by ear or by eye alone.

## Playing

Open `index.html` in a browser. There is nothing to build.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test PraiseEcho/tests/
```

[DESIGN.md](DESIGN.md) explains the code. The verses are from the King James Version.
