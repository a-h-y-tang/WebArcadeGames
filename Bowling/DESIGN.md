# Bowling: design

## Concept

Ten-pin bowling seen from above. The one skill is where, and on most lanes when, you
let the ball go. The scoring, the pins and the straight ball are those of the first
version. The lanes, targets, menus, touch controls and high scores are new.

## Files

| File | What it holds |
|---|---|
| `lanes.js` | the twelve lanes and their handicaps |
| `rules.js` | pins, scoring, the ten frames, slope and sway; no clock, no drawing |
| `scores.js` | everything saved in the browser, checked as it is read |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | the throw, figures, cards, input, the main loop |

They are classic scripts loaded in that order, so the tests reach every name.

## Mechanics

**Units.** One is the distance between two pins; `x = 0` is the middle of the lane.
An aim of -1 to 1 is `x` from -1.9 to 1.9.

**Pins.** `knockPins(x, standing, ballR)` fells every standing pin within `ballR` of
the ball. A falling pin takes with it those within 1.1 that stand further back, or
further out in its own row. The same ball at the same rack always fells the same pins.

**Scoring.** `splitFrames` cuts the list of balls into frames; `frameScores` and
`marks` both work from that. A frame is `null` until its bonus is known, and so are
those after it.

**Lanes.** `slope` moves the ball sideways on its way, `turns` changes its side with
every frame, `sway` moves the hand around the aim, and `ball` is `ballR`. The sway is
two waves of different length, so that it cannot be learnt as a beat.

**The start of a ball.** Every ball is set down where it would not strike, or under
the mouse if that is on the lane.

**High scores.** A finished game scores its total plus the lane's handicap, 10 for
each lane after the first. That is about what the harder lanes cost a careful player.
A gutter game does not count.

**States.** `idle`, `aiming`, `rolling`, `over`. A card (`screen`) can be up over any
of them, and nothing moves while it is.

**The throw.** `bowl()` settles the ball at once. `throwing` holds the pins as they
stood, and the picture, the scorecard and the result follow when the ball gets there.
Times are in milliseconds, so the screen's refresh rate makes no difference.

## Controls

See the [README](README.md). A mouse moves the ball to the pointer. A finger would
cover it, so there the ball moves as far as the finger does, from wherever it began.

## Screen

CSS lays out the page, in one column upright and in two when wider than high. The
lane gets the room that is left, and `fitLane()` draws it as long as that allows. The
game brings its own buttons, so the shared touch layer only changes the wording.

## Saved in the browser

`bowling-scores` (the top five), `bowling-reached` (the last open lane) and
`bowling-name`. Damaged values are ignored. If the browser refuses storage, they last
as long as the page is open.

## Tests

`rules.spec.js` covers scoring, frames, pins and lanes. It also plays 40 games on every
lane: a player whose aim is typically 0.3 off, more where the hand sways, must pass
more than four in five; one who presses Space without aiming must pass almost none.
`bowling.spec.js` covers the page and `bowling.touch.spec.js` a phone, upright and
sideways.

## Bugs fixed

- The ball began in the middle, so pressing Space twelve times scored 300.
- In the tenth frame `5 5 5` was shown as `5 / /`, `0 10 10` as `- X X` and
  `10 0 10` as `X - X`.
- Pins fell, and after a strike stood again, before the ball reached them.
- The final score showed while the last ball was still rolling.
- The ball rolled faster on screens with a higher refresh rate.
- Holding Space bowled ball after ball.
- Aiming with the arrows depended on the keyboard's repeat rate.
- Ctrl+R and other shortcuts restarted the game before the browser acted.
- `roll()` took any number, even more pins than were standing.

## Assumptions

1. **Straight ball only,** and a ball in the middle is a strike rather than a split,
   as before.
2. **The name stays.** Bowling is the name of the sport, not a trademark.
3. **A light theme.** Sports may go unthemed, so the church socials give the lanes
   their names and nothing more.
4. **The first lane is the old game** except for where the ball is set down. Without
   that, every score would be 300.
5. **One list of high scores for all lanes,** made fair by the handicap.
6. **Only finished games count.** A game left early scores nothing.
7. **Unsigned scores are kept** under the last name used, or "Friend".
