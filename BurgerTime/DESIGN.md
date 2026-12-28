# Joseph's Storehouse: Design

## Concept

A single-screen ladder-and-platform game. A steward walks the full width of a load to
knock it loose; it falls to the loft below and knocks on whatever it lands on. When
every load is on its cart, the year is done. The setting is Genesis 41 to 47: seven
years of plenty, when food is laid up, then seven of famine, when it is sent out.

It began as *BurgerTime*. That is a trademarked arcade title, so it was renamed and
rethemed. The rules and controls are the same.

| Then | Now |
|---|---|
| chef, burger pieces, plates | steward, loads, carts |
| hot dog, pickle, egg, sausage | goat, weevil, mouse, crow |
| pepper | chaff |
| squashed | shooed off (it scampers away unhurt) |

## World

All logic is in a fixed 560 × 460 world, so sizes on screen never affect play.

| Constant | Value | Meaning |
|---|---|---|
| `TILE_W`, `COLS` | 28, 20 | grid columns |
| `FLOOR_Y` | 66, 146, 226, 306, 386 | walking line of each floor; the last is the cart floor |
| `LOAD_TILES` | 4 | a load is four columns wide |

`YEARS` holds all fourteen years: name, verse, stack columns, ladders, starting ladder
and pest roster. `loadYear(n)` turns one into `LADDERS`, `STACK_LEFT`, `loads` and
`carts`. From every floor there must be a ladder up and a ladder down, or pests could be
stranded. A test checks this for every year, and another plays every year to the end.

## Mechanics

### Steward

Three modes: `floor`, `ladder` and `riding`. If a side key and an up/down key are both
held, the later one wins as soon as it can be obeyed (`lastAxis`). That lets a player
ask for a turn early. A side key alone, partway up a ladder, carries on to the nearest
floor and steps off.

### Loads

A load with all four `steps` pressed falls at `FALL_SPEED` to the next floor. There:

- on the cart floor, it is stored;
- on a resting load, it knocks that one loose and follows it down one floor more, with
  the chain one longer;
- otherwise it rests.

So dropping the top load of a full stack stores the lowest two and leaves the others on
the lofts. (The old README said the whole stack reached the plate. It never did.)

### Pests

A pest level with the steward walks at them; otherwise it takes the nearest ladder that
leads their way. If the steward is on a ladder it can get onto, it uses that one.
`PEST_KINDS` scales walking and climbing separately, and both are capped below the
steward's speeds.

New pests take the next corner in turn, passing over any within 150 px of the steward.
They flicker for 0.8 s, still and harmless, before they set off.

### Years and lives

Pace, spawn rate and the number of pests rise each year. Finishing a year gives a life
back, up to five. Losing one keeps the stored loads. After year 14 the game is won.
The furthest year reached is saved as `josephs-storehouse-unlocked`.

### Fitting the screen

`fitBoard()` sizes the board to the room left by the heading and touch buttons. The
buttons go below the board upright and beside it sideways. The canvas is backed with
real device pixels. `maybeFit()` checks each frame, because touch buttons and phone
address bars change the space without a resize event.

## Bugs fixed

1. Hanging halfway up a ladder was completely safe: pests gathered at the foot of it
   and waited.
2. Stepping off a ladder partway needed the key released within 2.5 px of the floor.
   Side keys did nothing there.
3. A pest could appear on top of the steward, costing a life with no warning.
4. Holding Space emptied the whole pepper shaker through key repeat, and holding P
   flickered the pause.
5. Shift or Caps Lock could leave a letter key stuck.
6. Ctrl+S, Ctrl+D and Ctrl+P were taken by the game.
7. Clicking away or hiding the tab neither paused nor released held keys.
8. A mashed key skipped the game over screen.
9. Space did nothing when paused.
10. The best score was lost if the page was closed mid-run.
11. The board was a fixed 560 px: small on a monitor, blurred on a phone.
12. Every level used the same layout, and there was no ending.

## Balance

Checked with a simulated pilot that looks 1.5 seconds ahead. It could finish every year,
losing on average under one life in year 1 and up to about five in the hardest later
years. Years 3, 5, 7, 11 and 13 were re-laid after early runs showed spikes. It has not
been tuned with human players.

## Code structure

One classic script, `game.js`, so tests can reach state and helpers as globals. All
motion goes through `step(dt)`. Test seams: `placeSteward`, `spawnPest`, `spawnEnabled`,
`storeEverythingForTest`, and `frozen` on a pest.

## Assumptions

1. **Theme.** The repository asks for original names and a Christian theme where one
   fits, so polishing included a rename. The player is a steward, not Joseph himself.
2. **Folder, catalogue id and `burgertime-best` are unchanged**, so links and scores
   survive. Old scores came from an endless game and still count as the best.
3. **Year names** follow the order of the story in Genesis. The Bible does not tie the
   events of chapter 47 to particular years, so the numbering of years 9 to 14 is ours.
4. **The game ends** after year 14 rather than looping.
5. **Starting later** begins from zero points, so it is never a shortcut to a best score.
6. **Riding is safe**, as before.
