# Knit Together — Design

Hashi (Hashiwokakero, or Bridges) on the theme of Colossians 2:2 and Ephesians 4:16.
The folder keeps its first name, so that links to the game still work.

## Concept

Numbered houses stand on a cloth. The player ties cords between houses that face
each other until every house has its number and all of them are one. Being joined
together is what the puzzle is about, so the theme needed no change to the rules.

## Mechanics

### The board

`parseLevel()` turns a map into:

| Field | Contents |
|---|---|
| `houses` | `{ r, c, need }` |
| `pairs` | `{ a, b, across, cells }`: two houses that face each other, and the cells between |
| `crossings` | For each pair, the pairs that would cross it |
| `pairsOf` | For each house, its pairs |

The cords tied are one array, `cords`, with a count for each pair. Tying goes
0, 1, … `most`, then back to 0. A cord that would cross another is refused with a
message and costs no move. Too many cords on a house is allowed, and shown.

A board is solved when every number is right and every house can be reached. If only
the second is missing, the game says so: it is the rule most easily forgotten.

### Solver

`solutions()` keeps a least and a most for each pair. It narrows them by each house's
number and by crossings, gives up when some house can no longer be reached, and tries
each count in turn where that is not enough. The tests check it against trying
everything on small random boards, and check that each of the twelve has one answer.

### Boards

Board 1 is the original first board. The other two were replaced: the second had ten
answers and the third was one plain ring. Boards 2 to 12 came from a random search that
kept only boards with one answer. Difficulty was measured by how many cords no single
house can prove (`house` -1 in a hint): none on boards 2 and 3, rising to four on board
8 and seven on board 12. Boards 9 to 12 allow three cords, after Ecclesiastes 4:12, "a
threefold cord"; board 9 is easier again, to bring the new rule in.

### Hints

`nextHint()` answers in this order:

1. a cord that is not in the answer;
2. a cord that one house proves, because its other neighbours cannot take all it has
   left. The house is ringed and the message says so;
3. any other cord of the answer.

A second press before moving costs nothing.

### Journeys, points and high scores

A journey is all twelve boards in order. `boardPoints()` gives 100 a board, less 2 a
move over par and 20 a hint, with a floor of 10. Every cord ends at two houses, so par
is half the sum of the numbers. On a journey, Undo and Reset keep the moves counted;
otherwise a board could be tried freely and scored as perfect.

The list holds five scores, ranked by points, then time, then age. Time is counted only
while a board is in play. A score that makes the list asks for a name. The journey stays
saved, marked `over`, until the name is in, so closing the page there does not lose it.

### Screens

`state` is `title`, `playing`, `solved` or `complete`. One card (`showPanel()`) serves
as title, solved board, board list, name form and high scores. While it is up,
everything behind it is `inert`.

## Controls

| Input | Action |
|---|---|
| Click or tap a house, then one it faces | Tie |
| Drag from a house | Tie in that direction, even if the drag stops short |
| Click or tap between two houses | Tie. Where two ways cross, the one that has a cord |
| Right-click between two houses | Take one cord off |
| Arrows; `Space`, then an arrow | Walk between houses; hold one, then tie that way |
| `U` / `H` / `R` / `N` / `Esc` | Undo / hint / reset / next board / menu |

Only the first finger down counts.

## Layout

`fitBoard()` makes the board as large as the window allows once everything around it
has been measured. In a short, wide window (a phone on its side) the rest moves into a
column beside it. The message keeps room for two lines, so that the board does not
change size as messages come and go. The canvas is drawn at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `rules.js` | The boards, the rules, the solver, hints and points; never touches the page |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `draw.js` | The picture; only reads the state |
| `game.js` | State, journeys, panels, input and fitting |
| `tests/boards.spec.js` | The rules, the solver, hints and every board |
| `tests/journey.spec.js` | Title, journeys, scores, saves, mouse, keyboard, window sizes |
| `tests/knit-together.touch.spec.js` | Play on an emulated phone |

State lives on the global scope, as in the other games here, so that the tests can
drive the engine directly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `knittogether-best` | Fewest moves per board, without hints |
| `knittogether-progress` | Highest board open; one more than there are once all are solved |
| `knittogether-run` | The journey in hand |
| `knittogether-scores` | The top five |
| `knittogether-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. A refused cord gave no sign, so the game seemed not to have heard the press.
2. With every number right but the houses in two groups, nothing said what was wrong.
3. `R`, `N` and Ctrl+R worked the game even behind the title, and restarted a board
   just solved.
4. A drag that ended off the board or short of a house was lost.
5. A second finger replaced the first one's house.
6. The game could not be played by keyboard.
7. The board was a fixed 560 × 560 picture: blurred on phones and cut off in short windows.
8. The solved panel covered the board at once.
9. The second board had ten answers, so it could not be reasoned out.

## Assumptions

- **"Home screen" is the game's title screen.** The high scores are one press away there.
  The game browser has no place for scores.
- **Only journeys go on the list.** Single boards are for practice and keep their own best.
- **Old bests (`hashi-best-N`) are not carried over.** Two of the three boards are gone,
  and there was never a score.
- **A hinted board opens the next one but sets no best.**
- **Names are up to twelve characters**; a blank one becomes "Friend".
- **The difficulty of the boards was judged by measurement**, not by people.
