# Harvest Heaps — Design

## Concept

*"Honour the LORD with thy substance, and with the firstfruits of all thine
increase."* — Proverbs 3:9 (KJV)

A tile-clearing puzzle on the rules of *SameGame*. Pick a heap of two or more
touching crops of one kind and it is gathered in; the rest fall into the gap.
Leave as little in the field as you can. There are twelve harvests, from the
garden of Genesis 2 to the tree of life in Revelation 22. The name comes from 2
Chronicles 31:6, where the people bring in their tithes "and laid them by heaps".

The folder is still `SameGame/`, and the catalogue id is still `same-game`, so
existing links work.

## Mechanics

- **Heaps.** Crops touch up, down, left and right, not at corners. A lone crop
  cannot be picked.
- **Settling.** Crops above a gap fall. A column left empty closes up to the left.
- **Score.** A heap of `n` scores `n × (n − 1)`. A bare field adds 1000.
- **Goal.** Each harvest allows a few crops to be left over. Meeting that opens
  the next.
- **Stars.** Three for a bare field, two for up to half the allowance, one for up
  to all of it. Using a hint limits that deal to two, and resetting or reopening
  it does not lift that. A new deal does.
- **Undo.** Unlimited, and it works from the end of a harvest too.
- **New.** Deals another field of the same size and crops.
- Best score and stars are kept per harvest and only improve.

### The twelve harvests

"Careless" is how often picking heaps at random meets the goal, measured over 500
games each. It is a rough guide to difficulty, not a promise.

| # | Harvest | Reference | Field | Crops | May be left | Careless |
|---|---|---|---|---|---|---|
| 1 | The Garden | Genesis 2:9 | 5×5 | 3 | 4 | 98% |
| 2 | Seedtime and Harvest | Genesis 8:22 | 6×6 | 3 | 4 | 88% |
| 3 | Isaac’s Hundredfold | Genesis 26:12 | 7×7 | 3 | 4 | 73% |
| 4 | The Cluster of Eshcol | Numbers 13:23 | 6×6 | 4 | 4 | 75% |
| 5 | A Good Land | Deuteronomy 8:8 | 7×7 | 4 | 4 | 54% |
| 6 | The First of All the Fruit | Deuteronomy 26:2 | 8×8 | 4 | 4 | 53% |
| 7 | The Fields of Boaz | Ruth 2:23 | 9×9 | 4 | 4 | 39% |
| 8 | Loaves for Elisha | 2 Kings 4:42 | 10×10 | 4 | 5 | 41% |
| 9 | Hezekiah’s Heaps | 2 Chronicles 31:6 | 8×8 | 5 | 5 | 25% |
| 10 | Nehemiah’s Storerooms | Nehemiah 10:35 | 9×9 | 5 | 6 | 36% |
| 11 | Thirty, Sixty, an Hundred | Mark 4:8 | 10×10 | 5 | 7 | 18% |
| 12 | The Tree of Life | Revelation 22:2 | 10×10 | 6 | 8 | 13% |

### Dealing a field that can be cleared

A random field often cannot be cleared, so `dealHarvest()` works backwards. It
starts with bare ground and puts heaps *in*, each placed so that picking it gives
back exactly the field before. Those heaps in reverse order are a way to clear it.

Done plainly, this makes easy fields full of ready-made heaps. So the dealer tries
several places for each heap and keeps the one that leaves the most lone crops.
`mix` is how many it tries. If the last gaps cannot be filled, it takes a few
heaps out and goes on.

The tests replay every plan with their own separate copy of the rules.

### Hints

While the player is on a known way to clear the field, the hint is its next step.
Otherwise `findRoute()` looks for one with a beam search. It can miss a way that
exists: it found one in 19 to 25 of 25 trial fields, depending on size. So when it
fails the game says no way was *found*, suggests Undo, and does not count a hint.

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Pick a heap | Click or tap it | Arrows, then Enter or Space |
| See what a heap is worth | Hover (mouse only) | Move the marker to it |
| Undo | Undo | U |
| Hint | Hint | H |
| Reset the field | Reset | R |
| New field | New | N |
| Choose a harvest | List | L (Esc closes it) |
| Begin / next harvest | The gold button | Enter or Space |

## Fitting any screen

The canvas is a square, `viewSize` CSS pixels a side. `fitBoard()` measures what is
stacked around it and takes the largest size that fits, from 200 to 720. In a
short, wide window (a phone turned sideways) the HUD and buttons go in a column
beside the field. The backing store follows `devicePixelRatio`. The loop
re-measures every 150 ms, because the touch layer and a phone's address bar can
change the room without firing `resize`.

No field is larger than 10×10, so a crop is still about 36 pixels wide on a phone.

## Code shape

- `rules.js` holds the harvests, the rules, the dealer and the route finder. None
  of it touches the page or changes a board it is given.
- `game.js` holds the state, drawing and input.
- `board[r][c]` is a crop number or `null`. Row 0 is the top.
- `state` is `idle`, `playing` or `done`. `menuOpen` means the list is showing.
- `settling` is the falling animation. It is only for show: the board has already
  changed, so a quick player never waits, and it is skipped under
  `prefers-reduced-motion`.
- Progress is saved under `harvestheaps-progress`.

## Bugs found and fixed

1. **Many deals could not be cleared**, though clearing was the big prize.
2. **A misplaced click could not be taken back**, and on a phone there is no hover
   to check it first.
3. **The end message covered the field at once**, so the last pick was never seen.
4. **Any arrow key started a new game**, and so threw away a finished one.
5. **The game would not load where the browser blocks storage.**
6. **It could not be played from the keyboard.**
7. **The crops were told apart by colour alone.** Each now has its own shape.
8. **The canvas was a fixed 504×360**, blurry on high-density screens, and a phone
   had to zoom the page out to show it.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **Renamed and themed**, as `CLAUDE.md` prefers. *Firstfruits* was the first
  choice, but an open pull request already uses that name for another game.
- **Fields are at most 10×10**, down from 14×10, so that a finger can hit a crop.
  More kinds of crop make up for the size.
- **"More levels" means a journey with an end.** New still gives an endless supply.
- **Still one tap to pick**, with no confirming tap. Undo covers mistakes.
- **Honey counts as a crop**, since Deuteronomy 8:8 lists it with the others.
- **Verses are from the King James Version**, some shortened.
- **The old `samegame-best` score is not carried over**, since the fields differ.
