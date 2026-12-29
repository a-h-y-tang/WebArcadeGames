# Cedars to Joppa: design

## Concept

A hopping game on 1 Kings 5. Hiram of Tyre sends cedar and fir for the house of the
LORD "by sea in floats", and the player is one of the men who unload them: out over
four rows of drifting floats, a timber from each fresh row, and ashore with the load
before night.

It was Frostbite: ice floes, an igloo, one endless climb in speed and one saved number.
The rules are the same. The floes are floats, the igloo is the house, and the cold is
nightfall.

Twelve works, one for each part of the house in 1 Kings 6 and 7, each with its verse.

## Files

| File | What it holds |
|---|---|
| `works.js` | the twelve works: verse, timbers, daylight, floats, swells and tide |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**World.** 400 by 520 units, whatever the size on the screen. Row 0 is the far shore,
where the house is built; rows 1 to 4 are floats; row 5 is the near shore.

**Floats.** A row is an endless pattern of floats `width` wide with `gap` between, moved
by one `offset`. Float `k` starts at `offset + k * (width + gap)`, so a float keeps its
number for as long as it is in sight, and a basket can ride on it.

**Hopping** is decided at once: a float under the feet, with 6 units of grace at each
end, or the water. Only the picture takes time to follow.

**Walking** stops at the end of a float, so nobody walks into the sea by holding a key
too long. The danger is the hop, and a float that drifts off the side of the board.

**Timber.** The first landing on a fresh row takes one timber. When all four rows are
taken, all four are fresh again. With the full load, the far shore ends the work.

**Daylight** runs down. Nightfall, the water and a swell each cost a life. The timber is
kept, the day starts again, and the player is back on the near shore.

**Baskets** of wheat, Solomon's payment to Hiram (1 Kings 5:11), ride past on a float
every 8 seconds. Walking to one is worth 50.

**Swells**, from work 5, run along one row, against its drift. Foam shows at the end of
the row 1.3 seconds before. They come for the row the player is on.

**The tide**, from work 9, turns at set times, and every row drifts the other way. The
board says so 1.5 seconds before.

Nothing is left to chance, so a work is the same each time for the same play.

**States.** `idle`, `running`, `paused`, `cleared` (the card between works) and `over`,
with `won` for the last work. `sunk` counts down the moment after a fall, in which
presses do nothing.

## Levels

| Works | Timbers | New |
|---|---|---|
| 1 to 4 | 16 | baskets |
| 5 to 8 | 20 | swells, and a life |
| 9 to 12 | 24 | the turning tide, and a life |

From work to work the floats get faster and narrower and the water between them wider,
and within each four the days get shorter.

They were set with a simple computer player that looks at the board at fixed times and
hops when it is well over a float. Looking every 250 ms, it does every work in one day
with no fall, and a test holds that true. Looking every 400 ms, it does the first seven
so, and falls or is caught by night on works 8, 10, 11 and 12. **No person's play was
measured.**

## Saved in the browser

| Key | What |
|---|---|
| `frostbite-scores` | the top five: name, score, work |
| `frostbite-reached` | the furthest work open |
| `frostbite-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed.

The first game's `frostbite-best` was scored by other rules, so it cannot join the list.
It is left where it is and not shown.

## Bugs fixed

- A player carried to the side of the board stood there on open water, safe for as long
  as they liked. Now they fall when the float has gone.
- Walking off the end of a float did nothing: the player walked on the sea.
- After the igloo was full, blocks could still be taken for points until the cold came.
- The board was a fixed 500 by 500, and did not fit a phone held sideways.
- Leaving the window left the game running and the walking key held down.
- An arrow key restarted a lost game at once, so the result could go unread. Presses in
  the first half second after play stops are ignored.

## Assumptions

- The folder and the catalogue id stay `Frostbite` and `frostbite`, so links go on working.
- The floats came ashore at Joppa and the timber went up to Jerusalem (2 Chronicles 2:16).
  The game shows the house rising behind the shore so that the work can be seen.
- The Bible does not say that men hopped between the floats, or give the order of the
  parts. Both are the game's own.
- Lost, a work is tried again with a score of 0. A game may start at any work reached,
  so the score list shows the work.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- No sound, like the other games here.
