# Wheat and Tares: design

## Concept

Minesweeper, with the rules unchanged, told as the parable in Matthew 13:24-30. The
servants offer to pull up the tares, and the householder answers, "Nay; lest while ye
gather up the tares, ye root up also the wheat with them." So tares are marked and
left, and rooting one up loses the field.

The folder is still `Minesweeper/`, so links to it keep working.

## Files

| File | Holds |
|---|---|
| `rules.js` | the field, sowing, gathering and deduction; nothing about the screen |
| `fields.js` | the twelve fields, their verses, and points |
| `scores.js` | everything saved |
| `game.js` | the journey, the clock, winning and losing |
| `draw.js` | the canvas |
| `ui.js` | the words around the field, menus, input and fitting the screen |

They are plain scripts sharing one scope, so the game opens from disk without a build,
and the tests can set up a position directly.

## Mechanics

- **Sowing** waits for the first square, which is kept clear with those around it.
  `sow()` places tares at random until `needsNoGuess()` can clear the field from there.
  That takes a few milliseconds even on the last field.
- **Deduction** (`deduce()`) compares numbers one and two at a time, then counts the tares
  left. The same reasoning checks new fields and gives hints, so a hint can always be
  found, whichever squares have been gathered. It ignores the player's marks, which may
  be wrong.
- **Fields** grow from 7 by 7 with 6 tares to 10 by 14 with 30. The fourth, 9 by 9 with
  10, is the board of the first version.
- **A journey** has three tries. A lost field is sown again; the third loss ends it.
- **The clock** starts with the first square. It stops, and the field is hidden, while
  the menu is open. It also stops while the page is out of sight.

## Controls

Listed in [README.md](README.md). A press counts when it is let go on the square where it
began, so it can be taken back by sliding off. A finger held for 0.4 seconds does what a
tap would not: it marks, or gathers while **Mark** is on.

## Screen

`fitField()` tries the words below the field and beside it, and the field upright and on
its side, and keeps whichever gives the largest squares. The canvas uses real device
pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `wheatandtares-scores` | the top five: name, score, field |
| `wheatandtares-name` | the last name signed |
| `wheatandtares-reached` | the last field that may be started from |
| `wheatandtares-journey` | the journey, with the field after each move |
| `wheatandtares-best-N` | the best time for field N, in seconds |
| `minesweeper-best` | the best time for field 4, kept from the first version |

A journey that has ended stays saved until its score is signed. If the browser blocks
storage, everything lasts as long as the page.

## Tests

`rules.spec.js` covers the rules, `wheat-and-tares.spec.js` the game on a desktop, and
`wheat-and-tares.touch.spec.js` the phone. The cases from the first version's suite were
rewritten for the new names.

## Bugs fixed

- **The first square could be a tare.** Clicking a marked square before any other sowed
  the field around it but opened nothing, so the next click was not protected.
- **The clock ran on** after a win or a loss.
- **Any key at all**, even Shift, started a new game over the result.
- **The result covered the field at once**, so there was no seeing what went wrong. Wrong
  marks and the tare rooted up looked like the rest.
- **The game did not start** when the browser blocked storage.
- **It could not be played from the keyboard.**
- **The board had a fixed size**, blurry on phones.
- **Turning a phone back upright** left the field too wide for the screen. (Found while
  building this version.)

## Assumptions

- **The name was changed** although Minesweeper is a generic one. The repository asks for
  a Christian theme wherever one fits, and a theme changes names and art, not rules.
- **The branch is named after the game's new name.**
- **Gathering round a number** was left out of the first version. It is usual in the game
  and saves many taps on a phone, so it is added.
- **The top five is for journeys**, by points. Best times are kept for each field.
- **Starting from a later field may reach the top five.** It leaves fewer fields to score
  in, so it is no advantage.
- **Verses are from the King James Version**, some shortened.
- **No person has play-tested** how hard the fields are. They were set by size and by the
  share of squares that are tares.
