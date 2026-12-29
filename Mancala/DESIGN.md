# Seedtime and Harvest: design

## Concept

Mancala (the Kalah rules) as a journey through twelve fields. Sowing and reaping are
already the game's own words, so the theme is Genesis 8:22 and the farmland of the
Bible. The opponent is a neighbour, not an enemy. The folder and catalogue id are
unchanged, so links still work.

## Files

| File | What it holds |
|---|---|
| `rules.js` | the rules and the neighbour's thinking; never touches the page |
| `fields.js` | the twelve fields: verse, sowing, strength, colours |
| `scores.js` | everything saved, checked as it is read |
| `game.js` | the journey, scoring, help and motion |
| `draw.js` | where everything is, and the picture |
| `ui.js` | cards, input, fitting the screen, the main loop |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Position.** A board is fourteen counts in sowing order: your furrows 0 to 5, your
barn 6, the neighbour's furrows 7 to 12, their barn 13. `sowPit()` returns a new board
and what happened on the way (path, reaping, final sweep, whose turn).

**True and shown.** `journey.board` changes the moment a furrow is chosen, and is
saved then. `shown` is what the player sees, and catches up as `motion`, a queue of
short phases, plays out. A test plays every field and checks that the two always meet.

**Settling.** A field is won, lost and paid for at that same moment, before anything
moves, so closing the page can neither lose a result nor count it twice.

**Score.** Listed in [README.md](README.md). A win is never worth less than 20.

## The neighbour

`bestMove()` is a negamax search with alpha-beta. `depth` is how many sowings it looks
ahead, and `slip` the share of turns on which it sows any furrow at all. Hints use the
same search, seven sowings deep.

The table gives how often two simulated players win each field, over 300 games: a
casual one (one sowing ahead, 25% slips) and a careful one (three ahead, 10%). The
script is not in the repository, and no person has play-tested the fields.

| # | Field | Verse | In each furrow | Depth, slip | Casual | Careful |
|---|---|---|---|---|---|---|
| 1 | Seedtime | Genesis 8:22 | 4 4 4 4 4 4 | 1, 60% | 80% | 97% |
| 2 | Isaac in Gerar | Genesis 26:12 | 3 3 3 3 3 3, neighbour first | 1, 60% | 70% | 87% |
| 3 | Joseph's Plenty | Genesis 41:49 | 5 5 5 5 5 5 | 1, 30% | 61% | 95% |
| 4 | Hills and Valleys | Deuteronomy 11:11 | 2 4 6 6 4 2 | 1, 30% | 63% | 85% |
| 5 | Gideon's Wheat | Judges 6:11 | 8 0 0 0 0 8 | 1, 30% | 66% | 90% |
| 6 | Barley at Bethlehem | Ruth 1:22 | 1 2 3 4 5 6 | 2, 20% | 31% | 94% |
| 7 | The Valley of Beth-shemesh | 1 Samuel 6:13 | 6 4 2 2 4 6 | 2, 20% | 67% | 86% |
| 8 | Ornan's Threshingfloor | 1 Chronicles 21:20 | 0 6 0 6 0 6 | 2, 20% | 25% | 78% |
| 9 | Sown in Tears | Psalm 126:5 | 4 4 4 4 4 4 | 3, 10% | 20% | 75% |
| 10 | Fallow Ground | Hosea 10:12 | 0 0 9 9 0 0 | 3, 10% | 10% | 59% |
| 11 | White Already to Harvest | John 4:35 | 5 5 5 5 5 5 | 4, 10% | 17% | 66% |
| 12 | Sown Bountifully | 2 Corinthians 9:6 | 6 6 6 6 6 6 | 5, 10% | 10% | 40% |

## Controls

Listed in [README.md](README.md). Each of your furrows is a real button laid over the
canvas, so mouse, touch, keyboard focus and screen readers all work the same way. A
finger that slides off before lifting sows nothing.

## Screen

`layOut()` fits the board to the room the page leaves it. When that is narrow, the
board turns a quarter round: your barn is at the bottom and your furrows run down the
left. Seed still goes round the same way, and each furrow is wide enough for a finger.
The canvas uses real device pixels, up to three per CSS pixel. Nothing flies under
`prefers-reduced-motion`.

## Saves

| Key | Value |
|---|---|
| `mancala-scores` | the top five: name, score, field |
| `mancala-name` | the last name signed |
| `mancala-reached` | the last field that may be started from |
| `mancala-journey` | the unfinished journey, with the position after each sowing |

A finished journey enters the list at once under the last name used, and signing it
changes the name. If the browser refuses storage, everything lasts as long as the page.

## Tests

`rules.spec.js` covers the rules, the fields and the neighbour,
`seedtime-and-harvest.spec.js` the game on a desktop, and
`seedtime-and-harvest.touch.spec.js` the phone. The cases from the old suite were kept,
rewritten for the new names.

## Bugs and gaps fixed

- **On a phone the furrows were about 37 pixels across**, in a blurry, shrunken board.
- **A sowing happened all at once**, so it was hard to see what the computer had done.
- **The computer looked one sowing ahead** and played the same game every time.
- **The number keys ignored the numeric keypad**, and took Ctrl+1 to Ctrl+6 from the
  browser.
- **There were no levels, scores, hints, undo or explanation of the rules**, and
  leaving the page lost the game.

## Assumptions

- **The branch is named after the game's new name**, as the task asks.
- **The top five is for journeys**, not single fields.
- **Starting from a later field may reach the top five.** It leaves fewer fields to
  score in, so it is no advantage.
- **A new journey ends the unfinished one**, whose score is kept under the last name.
- **A lost or tied field pays nothing**, so losing on purpose gains nothing.
- **Undo does not reach back past reloading the page.**
- **Verses are from the King James Version**, some shortened.
