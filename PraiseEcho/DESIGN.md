# Praise Echo: design

## Concept

The memory game of the first version: a melody plays, the player echoes it, and it comes back one
note longer. The name and the rules stay. New are twelve songs to play through, sound, three
chances instead of one, and a named top five. The songs follow people who sang or played to God in
the Bible, and each ends with the verse it is named after.

## Mechanics

- The melody plays from its start each round. Then it is the player's turn.
- A right note moves on. A melody echoed whole grows by one note, until the song reaches its goal.
- A wrong note costs one of three chances and starts the same melody over.
- **Points:** 10 for each note of a melody echoed whole, and `100 × song number` for a finished song.
  Songs 1 to 11 bring 9,550 without help. The twelfth adds 360 by the eighth note and 2,100 by the
  twentieth.
- **Hear again:** plays the melody over as often as the player likes. That melody then brings half.
- Notes are drawn at random, but no note comes three times running.

| # | Song | Instruments | Notes | Beat (ms) |
|---|---|---|---|---|
| 1 | By the Red Sea | 4 | 1 to 4 | 640 |
| 2 | Miriam's Timbrel | 4 | 2 to 5 | 600 |
| 3 | Deborah's Song | 4 | 2 to 6 | 560 |
| 4 | Hannah's Song | 4 | 3 to 7 | 520 |
| 5 | David's Harp | 5 | 3 to 6 | 520 |
| 6 | The Ark Comes Home | 5 | 3 to 7 | 500 |
| 7 | As One | 5 | 4 to 8 | 480 |
| 8 | Before the Army | 5 | 4 to 9 | 460 |
| 9 | The Foundation Laid | 6 | 4 to 8 | 460 |
| 10 | Mary's Song | 6 | 4 to 9 | 440 |
| 11 | At Midnight | 6 | 5 to 10 | 420 |
| 12 (classic) | While I Live | 4 | 1, without end | 460 |

No beat is short enough for a light to flash three times in a second, the limit in the web
accessibility guidelines.

## Controls

See the table in [README.md](README.md). The same buttons are on the page on every device.

## Code

Plain scripts, loaded in this order. Only `ui.js` touches the page.

| File | Holds |
|---|---|
| `songs.js` | `INSTRUMENTS` (names, colours, icons, pitches) and `SONGS` (sizes, tempo, verses) |
| `scores.js` | Storage and the top five. Checks all it reads |
| `game.js` | The rules, on one `game` object, and saving it. Knows nothing of time |
| `sound.js` | The voices of the instruments, made with Web Audio. No sound files |
| `ui.js`, `style.css` | Ring, playback, menus and input |

`game.phase` goes `menu` → `play` → `told` (the verse is shown) → `play` … → `over`. While it is
`play`, `game.turn` goes between `listen` and `echo`, and notes count only in `echo`.

One timer, `step`, drives all that happens by itself: the next note, the player's turn, the result
after the last wrong note. `halt()` stops it, so nothing plays on behind the menu. `takeTurn()` ends
the playing at once, which lets tests skip the wait.

The ring is an SVG drawing. It stays sharp at any size, the browser itself knows which pad was hit,
and a screen reader finds each pad as a button. Pads answer when a finger goes down, because a
browser sends no click for the second of two thumbs. `--ring` in `style.css` is the largest ring
that leaves room for the rest. In low, wide windows the ring goes beside the rest.

### Storage

| Key | Holds |
|---|---|
| `praiseecho-scores` | Top five: `{ name, score, longest }` |
| `praiseecho-save` | The game in hand, written after every change |
| `praiseecho-name` | The last name used |
| `praiseecho-muted` | Whether the sound is off |

A save that does not make sense is ignored. If storage is blocked, the game remembers things until
the page is closed. A finished game stays saved until its score has been dealt with, so closing the
page early loses nothing: the next visit opens at the name box.

### Tests

`rules.spec.js` tests the rules, `praise-echo.spec.js` the page on a computer and
`praise-echo.touch.spec.js` on a phone. `startGame(song, melody)` starts with a known melody. The
first version's tests drove its canvas, so they were replaced. The rules they covered are in
`rules.spec.js`.

## Bugs fixed from the first version

- Every game played the same melody, because the random numbers started from a fixed seed.
- A game about music made no sound.
- A key held down repeated itself, which counted as a wrong note and ended the game.
- `Ctrl+1` and other shortcuts struck a pad.
- A click beside the ring, in the corner of its box, counted as a pad.
- The melody played on in a hidden tab, where nobody saw it.
- The board had a fixed size, did not fit a low window, and was blurry on phones.
- Pads could not be reached with `Tab` or by a screen reader.
- The game did not start where the browser blocks storage.

## Assumptions

- "More levels" is met by the twelve songs. The endless game of the first version stays whole as
  the twelfth, except that it too now has three chances.
- The first version's best score (`simon-best`) counted notes, not points, so it is not carried
  over. It is left in the browser untouched. The high scores show the longest melody beside the
  points, which is the same measure.
- Leaving during an echo and coming back plays the melody again, so it counts as Hear again.
  Leaving while it is still playing costs nothing.
- All twelve songs are open from the start. Starting later earns less.
- The strings of the first version were a violin. They are now a harp, as in the psalm. The bell
  stays, though Psalm 150 does not name one, and the pipe stands for its "organs".
- Verses are from the King James Version, some shortened. "…" shows words left out. They were
  checked by script against a digital copy.
- Leaving the result without saving a name still keeps a top five score, under the name in the box
  or "Friend".
- Starting a new game over one in hand loses its points, so it has to be asked for twice.
