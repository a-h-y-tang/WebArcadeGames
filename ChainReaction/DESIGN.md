# Chain Reaction — Design

## Concept

A strategy game for a grid. Players take turns planting flowers. A plot with as many
flowers as it has neighbours bursts, sending one into each and taking over what is
there, which can set off the next. Take every flower to win.

It began as a game of plain orbs for two people at one screen. The orbs are now
flowers, red poppies against blue cornflowers, in twelve fields with a verse each: the
goodness of creation fits a game about growing and scattering. The rules are the same.
"Chain Reaction" describes the game and has long been used for it by many makers, so
the name stays.

## Mechanics

- Red plays first. You may plant in an empty plot or one of your own colour.
- A plot bursts when it holds one flower for each plot beside it (up, down, left and
  right): 2 in a corner, 3 on an edge, 4 inside. Stones are not plots, so they lower the
  number beside them.
- Bursts go in rounds: every plot that is full bursts together, then every plot that
  filled.
- Once both have played, a side with no flowers has lost. There are no draws: each turn
  adds a flower and none is ever removed, so sooner or later the field is too full to
  settle, and the bursting then takes everything.

### The twelve fields

`fields.js` holds each field's shape, verse, tip and the strength of Blue there. Every
field is joined up, has at least two neighbours for each plot, and is at most eight
plots wide or tall so that a finger can hit them on a phone.

### Journey, tries and score

- A win pays `winPoints()` and opens the next field. A loss takes one of three tries.
- Hints, undos and restarts each cost points, never tries.
- The journey ends at the last try, after field twelve, or by choice from the menu.

### Two players

The original game, on its original six by six board. It has its own save, so a journey
can be left and gone back to. Undo and hints are free, and nothing is scored.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are fields of different shapes with a stronger computer.** The rules are
  not altered.
- **You are always Red, and Red always begins**, as before.
