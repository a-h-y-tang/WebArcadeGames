# Hearts — design notes

## Game concept

Four-handed Hearts against three computer players, on an HTML5 canvas with
plain JavaScript — no build step, no dependencies. Hearts is a *trick-avoiding*
game: every heart costs a point, the queen of spades costs thirteen, and the
player with the **fewest** points when somebody reaches 100 wins.

The collection already has eight patience games and two dice games, but no
trick-taking card game — this fills that gap. As a classic card game whose
rules are the point, it stays unthemed, which the repository's content policy
allows. There are no stakes of any kind: Hearts is scored on paper, and nothing
is wagered.

## Mechanics — the rules implemented

- A standard 52-card deck, dealt 13 each to four players.
- **Passing.** Before each hand every player passes three cards: left on the
  first hand, right on the second, across on the third, and the fourth hand is
  played as dealt. Then the cycle repeats.
- **The lead.** Whoever holds the two of clubs leads it to the first trick.
- **Following.** You must follow the suit led if you can; otherwise anything
  goes, subject to the two rules below.
- **No blood on the first trick.** No heart and no queen of spades may be
  played to the first trick, unless a player holds nothing else.
- **Hearts must be broken.** Hearts may not be *led* until a heart has been
  played to an earlier trick, unless the leader holds nothing but hearts. The
  queen of spades may be led at any time.
- **Winning a trick.** Highest card of the suit led takes it, and leads next.
- **Scoring.** Each heart is 1 point, the queen of spades is 13 — 26 in a hand.
  Take all 26 and you have **shot the moon**: the other three players take 26
  points each instead.
- **The game** ends when any player reaches 100 points. Lowest score wins; the
  tie-break is a shared win, which is the normal house rule.

## Code shape

The rules are pure functions over plain data, and the canvas layer holds no
rules of its own — the same split the other games in this repository use, and
what makes the Playwright suite able to set an exact deal and drive it.

```js
card   = { rank: 2..14, suit: 'S' | 'H' | 'D' | 'C' }   // 14 is the ace
hands  = [[...], [...], [...], [...]]   // 0 = you (South), then clockwise
trick  = [{ player, card }, ...]        // in the order played
taken  = [[...], ...]                   // cards each player has won this hand
scores = [0, 0, 0, 0]                   // running game score
```

Players are indexed clockwise from you: **0 South (you), 1 West, 2 North,
3 East**, so "pass left" is `(i + 1) % 4` and play simply moves to the next
index. Cards are written in tests as two characters — `QS`, `TH`, `2C` — and
`parseCard()` / `cardName()` convert both ways.

The key rules functions:

| Function | What it answers |
|---|---|
| `legalPlays(player)` | Which cards that player may legally play right now |
| `trickWinner(trick)` | Which player takes the trick on the table |
| `passDirection(handNumber)` | `'left'`, `'right'`, `'across'` or `'none'` |
| `scoreHand(taken)` | The four hand scores, moon included |
| `pointsOf(card)` | 1 for a heart, 13 for the queen of spades, else 0 |

## A table that fits any screen

The table was a fixed 760×600 canvas stretched by CSS, so a phone could only
show it shrunk: thirteen cards across a 390-pixel screen left a four-pixel
sliver of each to aim a finger at. Nothing is a fixed pixel size any more.

**One number settles the table.** `layoutFor(cardW, rows)` turns a card width
into every other size — card height (×1.42), the slice of an overlapped card
that still shows (×0.62), the face-down cards (×0.62), the gaps around the
trick — and reports the width and height the table then needs. `bestFit()`
walks card widths down from 78 and returns the first that fits a given box, and
`fitTable()` measures the window (`chromeHeight()` adds up the real heading,
scoreboard, status line and buttons rather than guessing them), picks the
layout and resizes the canvas to it.

Width is taken from the window, never from the container: the container is only
as wide as the table already is, so measuring it would hand back the width the
table has and the table could never grow again. The canvas's CSS size is set to
its pixel size, so one canvas pixel is one CSS pixel and a click or a tap lands
exactly where it looks, at any size.

**One row or two.** Thirteen cards side by side on a narrow screen leave only a
sliver of each. When a single row would force a card under 52 pixels wide — or
a slice under 30, which is less than a fingertip — the hand fans onto two rows
of seven and six instead, and `fitTable()` takes that layout only if it really
does buy a bigger card. An iPhone 13 upright ends up with cards about 60 wide
in two rows, rather than 41 in one. `handLayout()`, `cardAt()` and
`handCardCentre()` all work from the same row list, so hit-testing follows the
fan automatically; the suite checks at six window sizes that the spot each card
is clicked at comes back as that same card.

**Nothing is drawn over anything else.** The middle band of the table runs from
North's label down to `trickBottom()`, the line your own label sits on. The
trick is centred in that band, and West's and East's columns of face-down cards
are centred on the trick with their spacing squeezed to fit the band, so they
never reach down into your hand however many cards are left. Their labels sit
*above* their columns, where nothing else is ever drawn. A test at every window
size checks that no stack, label or trick card overlaps the top of your hand.

It re-fits on `resize` and `orientationchange`, and again shortly after load,
once the shared touch layer has decided whether this is a phone and rewritten
the hint line — which changes the page's height.

## On a phone

`../shared/touch-controls.js` is loaded with `fit: false`: the table already
sizes itself, and letting the shared layer widen the layout viewport would only
make the table chase the zoom and come out smaller. So the page keeps its
natural scale and its text keeps its size.

Every control is a real button on the page, under the table and within reach of
a thumb — **Start**, **Pass 3 cards**, **New game** and the level — so there is
no floating button bar costing the table height, and nothing needs a keyboard:
`R` and `Space` are conveniences, not requirements. The hint line is rewritten
for touch, and sideways on a phone a line appears suggesting the screen upright,
where the table is much bigger. It is a hint only; the game plays either way.

## The computer players — three levels

A documented heuristic rather than a search — Hearts is a game of hidden
information, so a deep search over unknown hands would be false precision.
`aiChoosePass(player, level)` and `aiChoosePlay(player, level)` take the level
as an argument and default to the one chosen on the page, which is remembered
in `localStorage` under `hearts-level`.

| Level | Plays |
|---|---|
| **Gentle** | Never aims points at anybody |
| **Club** | The full heuristic below — the default |
| **Sharp** | Club's game, and remembers which cards have gone |

**Passing.** Pass the queen of spades unless she is well guarded (four or more
spades); pass the ace and king of spades; then fill up with the highest cards
left, taking the one from the shorter suit when two are of equal rank. *Gentle*
never passes the queen on at all — it would rather carry her itself.

**Leading.** Lead the lowest safe card — again preferring the shorter suit when
ranks tie — to get out of the lead cheaply. Do not lead the king or ace of
spades while the queen is still out. Hearts are led only when nothing else is
allowed. *Sharp* counts what has already been played: if it holds a card that
every outstanding card of its suit can beat, that card is a certain way out of
the lead whatever its rank, and shedding a high one is worth more than a low
one, so it leads that instead.

**Following.** If a lower card of the suit led is available, play the highest
card that still loses the trick — shedding big cards without taking points.
Otherwise, forced to win it, win as cheaply as possible.

**Discarding (void in the suit led).** Throw the queen of spades first, then
the ace or king of spades, then the highest heart, then the highest card.
*Gentle* instead sheds its own risk without putting points on the table: the
highest spade it can spare, otherwise its highest harmless card, and the queen
only when it holds nothing else.

None of the computer players look at anyone else's cards. Sharp's counting uses
only `cardsSeen()` — the cards face up on the table and the tricks already
taken — which any player at the table can see too.

## Controls

| Input | Action |
|---|---|
| Click or tap three cards, then **Pass 3 cards** | Pass at the start of a hand |
| Click or tap a chosen card again | Take it back out of the pass |
| Click or tap a card | Play it (illegal cards do not respond) |
| **New game** | Start over, keyboard or not |
| Level picker | Gentle, Club or Sharp — changeable mid-game |
| `Space` | Start, confirm a pass of three, or carry on to the next hand |
| `R` | New game |

## Files

| File | Contents |
|---|---|
| `index.html` | Canvas, HUD, overlays, buttons, level picker, touch setup |
| `style.css` | Layout and theme, including the phone and sideways rules |
| `game.js` | Rules, computer players, the fitting layout, rendering, input |
| `tests/hearts.spec.js` | Playwright suite, keyboard and mouse (written first) |
| `tests/hearts.touch.spec.js` | Playwright suite on an emulated iPhone 13 |

## Assumptions

Decisions taken without asking, as the task requires them to be recorded:

1. **Hearts break on a heart being played**, not on the queen of spades. The
   queen may be led at any time. This is the most common house rule.
2. **Shooting the moon gives the other three 26 points each**, rather than
   offering the shooter a choice of −26. One rule, no prompt.
3. **The game ends at 100 points** and the lowest score wins; if two players
   tie for lowest they share the win.
4. **No "jack of diamonds" variant**, no passing of fewer than three cards, no
   doubling, and no scoring options screen. One ruleset, learnable from the
   hint line.
5. **"More levels" means levels of play, not more stages.** Hearts has no
   stages to add — a hand is a hand — so the three levels are three strengths
   of opponent. Club is exactly the opponent the game shipped with, so an
   existing player's game is unchanged unless they ask for another.
6. **Sharp counts only the current hand.** It remembers what has been played
   since the deal, not across hands, and never infers anyone's holding from
   what they chose to play. It is a fair club-level opponent, not an expert.
7. **A level change takes effect immediately**, in the middle of a hand if you
   like: it only decides how the three computer players choose, so the deal,
   the scores and the trick on the table stay exactly as they were.
8. **Tap to play, with no confirmation step.** A tap plays the card, exactly as
   a click does — the controls are the same on both, as the repository asks.
   Two rows of bigger cards are what makes that safe on a phone, rather than a
   second "are you sure" tap.
9. **Sideways on a phone is allowed, not blocked.** There is very little height
   in landscape, so the table comes out small and a hint suggests turning the
   phone upright, but nothing is disabled.
10. **The level is remembered, the game is not.** A refresh starts a new game at
    the level you last chose; no game state is stored.
