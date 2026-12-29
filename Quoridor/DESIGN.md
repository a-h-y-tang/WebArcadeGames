# Hedge of Thorns: design

## Concept

A race across a field in which each side can lengthen the other's way but never
close it. The rules are those of the board game this folder is named after; the
theme, fields, opponent, scores and touch play are new. "Quoridor" is a trademark, so
the name is gone from the game. The folder and catalogue id are unchanged, so links
still work.

## Files

| File | What it holds |
|---|---|
| `rules.js` | the rules and the computer; never touches the page |
| `fields.js` | the twelve fields: verse, tip, size, hedges, strength |
| `scores.js` | everything saved, checked as it is read |
| `game.js` | the game, turns, help and the journey |
| `draw.js` | the picture, and what a point on it means |
| `ui.js` | words, menus, input and fitting the screen |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Position.** `open` holds four bits for each square, one for each way out that is
clear. A hedge flips the four pairs of bits it stands across, and flipping them again
removes it. Nothing else decides where anybody can walk.

**Shut in.** `stepsHome()` measures from the home row to every square, breadth first.
A hedge is refused if either traveller's square is not reached. The other traveller
is ignored in this: they can be passed, and always leave a move, because the hedge
rule gives their own square a second way out.

**Fairness.** `newPosition()` turns your start and half of the old hedges about the
middle to make the rest, so both ends of a field are alike.

**Journey.** A win pays `winPoints()` and opens the next field; a loss takes one of
three tries. It ends at the last try, after field twelve, or by choice.

## The computer

`bestMove()` is a negamax search with alpha-beta, looking one move deeper each time
until it has seen `nodes` positions, so it is as strong on a phone as on a desktop.
It considers every walk, and only the hedges across the other side's shortest way.
`slip` is the share of its turns on which it just walks.

A step is worth 10 and a hedge in hand 14. In simulated games, weights that spent
hedges freely lost to weights that saved them, and even to walking straight home.

Strengths and starts were set with simulated games (the scripts are not in the
repository). Starting in the same column favours whoever moves second, who passes
over the first, so some early fields start the two apart. Against one middling
player the fields get harder overall, not strictly one by one. No person has
play-tested them.

## Controls

Listed in [README.md](README.md). `whatIsAt()` decides what a point means: a square
that may be walked to, or else the nearest place for a hedge. A mouse previews the
hedge and plants with a click. A finger hides what it touches, so it only holds the
hedge out, and planting takes a second tap or the button.

## Screen

`fitBoard()` makes the field the largest square there is room for, and puts
everything else beside it in a short, wide window. The canvas uses real device
pixels, up to three per CSS pixel. Movement is skipped under `prefers-reduced-motion`.

## Saves

| Key | Value |
|---|---|
| `hedgeofthorns-scores` | the top five: name, score, field |
| `hedgeofthorns-name` | the last name signed |
| `hedgeofthorns-reached` | the last field that may be started from |
| `hedgeofthorns-journey` | the journey, with the position after each move |

A finished journey stays saved until it is signed. If the page closes first, the next
visit keeps the score under the last name used. If the browser blocks storage,
everything lasts as long as the page.

## Tests

`rules.spec.js` covers the rules and the computer, `hedge-of-thorns.spec.js` the game
on a desktop, and `hedge-of-thorns.touch.spec.js` the phone. The cases from the old
suite were kept, rewritten for the new names.

## Bugs fixed

- **Only the ends of a gap took a click.** The middle of a gap, where most people
  click, did nothing.
- **The arrows could not step round** the other traveller, though the README said so.
- **Hedges could not be planted from the keyboard.**
- **On a phone, a tap planted at once**, often in the wrong gap, with no undo.
- **The board had a fixed size**, cut off in short windows and blurry on phones.
- **Ctrl+R turned the hedge** instead of reloading the page.
- **The computer wasted hedges** and played the same game every time.

## Assumptions

- **The branch is named after the game's new name**, as the task asks.
- **The top five is for journeys**, not single games or two player games.
- **Starting from a later field may reach the top five.** It leaves fewer fields to
  score in, so it is no advantage.
- **Restart can be undone**, and costs points like an undo.
- **Undo does not reach back past reloading the page.**
- **Verses are from the King James Version**, some shortened, marked with an ellipsis.
