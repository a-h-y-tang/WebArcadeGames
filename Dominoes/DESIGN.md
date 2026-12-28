# Walk Together — Design

## Concept

Draw dominoes for one player against the computer. It began as Dominoes, a single
match to 100 points. The rules are the same. The theme comes from the rule that
touching numbers must agree (Amos 3:3): the train of bones is a road, and each of
the twelve levels is a road two people in the Bible travelled together. The other
player is a friend, not an enemy.

## Files

| File | Contents |
|---|---|
| `rules.js` | bones, dealing, laying, drawing, scoring, the friend's choices, checking a saved match. Never touches the page |
| `roads.js` | the twelve roads, their goals, tries and pay |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `table.js` | where each bone goes, and the SVG for it |
| `game.js` | the journey, panels, controls and fitting the screen |
| `tests/` | `rules.spec.js`, `game.spec.js` and a phone suite |

## Mechanics

`match` is plain data (described at the top of `rules.js`), so saving it is one
`JSON.stringify`. `play`, `draw` and `pass` refuse anything the rules do not allow
and return false or null, so the page never has to check first.

A hand ends in one of three ways, kept in `result.by`: the `last` bone was laid, the
road is `blocked`, or under the fives rule the `ends` took a side to its goal.

### Levels

| Dial | Values |
|---|---|
| Rule | `draw`, `block` (nothing drawn), `fives` (ends score) |
| Friend | 1 any bone that fits; 2 the most points, then the heaviest; 3 also keeps its hand easy to play and leaves numbers you have shown you lack |
| Goals | each side has its own, and the friend's is higher on all but road 4 |

The friend uses only its own hand, the road and what everyone has seen. A test
changes the hidden bones and checks that its move does not change.

Goals were set by simulation. Someone playing as well as level 3 finishes the whole
journey about two times in five. That is a guide, not a substitute for people playing.

## The table

`roadShape` works in units of half a bone. The opening bone stays at the middle. The
right-hand end grows to the edge, then back along the row below; the left-hand end
does the same upwards. So bones already laid never move relative to each other, and
the two ends cannot meet. Rows are straight and the road bends between them, which
means a double never has to turn a corner.

`chooseAcross` picks the row width that lets the longest road be drawn largest in the
space there is, and keeps it for the hand. If a road needs more rows than fit, the
whole table shrinks. A test lays long roads at several widths and checks that nothing
overlaps.

The table is SVG, so it is sharp on any screen. The hand and the two ends are real
buttons, which gives focus, keyboard and screen reader support without extra code.
`fitHand` picks the bone size, and moves the table beside the rest on a phone held
sideways.

## Flow

Every action ends in `settle()`, which pays or charges for a finished road, saves,
draws, and then opens a panel or wakes the friend. It is the only place that changes
the score and tries, so reloading on a results panel cannot pay or charge twice.

There is one panel; `showPanel` says what is in it. The rest of the page is `inert`
behind it and the friend waits. For the first 0.4 s, a panel that play has opened
ignores taps, clicks and Enter, so a press meant for the table cannot skip it.
Closing a panel puts focus back where it was.

## High scores and saves

| Key | Holds |
|---|---|
| `walktogether-scores` | the best five: name, score, road reached |
| `walktogether-run` | the journey and its match |
| `walktogether-plain` | the plain game, kept apart from the journey |
| `walktogether-reached` | the furthest road reached |
| `walktogether-name` | the last name signed |

A finished journey is held until it is signed. Leaving the panel another way signs it
with whatever is in the box, or "Walker". If the browser refuses storage, everything
is kept in memory until the page closes.

## Bugs fixed

- There were no touch controls and no phone tests, so the shared phone suite failed.
  Bones were 13 pixels tall on a phone, and blurred.
- Ctrl+R laid a bone while the page reloaded. Ctrl+D and Ctrl+P were caught too.
- Enter never worked on the Draw, Pass or New Game button, because the page took the
  key first and laid a bone instead.
- A long train jumped to a new row like text, and every bone moved whenever one was
  added at the left.
- Nothing was saved, and New Game threw the match away. It is now saved, and the
  plain game says when a new one will replace it.

## Assumptions

1. The folder stays `Dominoes`, so saved links keep working.
2. The branch is `walk-together`, after the game's new name.
3. The README row for Dominoes becomes Walk Together, and its catalogue
   entry says "Dominoes" so that searching for it still works.
4. Under the fives rule the pips at the end of a hand are not rounded to a five, and
   the opening bone scores. One double alone counts once.
5. Reaching the goal in the middle of a hand wins there and then.
6. The plain game is not in the high scores, which are for journeys only.
7. The roads are told in Bible order, with the words of the King James Version.
