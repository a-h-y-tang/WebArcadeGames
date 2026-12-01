# Gin Rummy — design notes

## Concept

Two-handed **Gin Rummy** against the computer, drawn on a single HTML5 canvas
with no build step and no dependencies. You and the computer each hold ten
cards and race to arrange them into **melds** — sets of equal rank, or runs of
the same suit — while shedding the high cards that are left over. When the
cards you cannot meld are worth **ten points or less** you may *knock* and end
the hand; whoever is further behind pays the difference. First to **100 points**
wins the match.

Nothing is wagered: a hand is worth points on a scorepad and nothing else.
There are no chips, no stakes and no betting of any kind.

## Rules as implemented

* A standard 52-card deck. Ace is low and worth 1, pip cards are worth their
  face value, and 10/J/Q/K are worth 10 each.
* Ten cards are dealt to each player. The next card is turned face up to start
  the discard pile; the other 31 cards are the stock.
* **A turn is draw, then discard.** You draw either the top of the stock (its
  face is hidden until it reaches your hand) or the face-up top of the discard
  pile, then throw one card away. The card you have just taken from the discard
  pile may not be thrown straight back.
* **Melds.** A *set* is three or four cards of the same rank; a *run* is three
  or more cards in sequence in one suit (A-2-3 is a run, Q-K-A is not). A card
  may only be used in one meld, and the game always scores a hand by its
  *best* arrangement — the one leaving the least valuable deadwood.
* **Deadwood** is everything not in a meld, totalled by card value.
* **Knocking.** After drawing, if you can discard and be left with ten points
  of deadwood or less, you may knock instead of simply discarding. The hand
  stops there and both hands are laid out.
* **Lay-off.** Unless the knocker has gin, the defender may lay odd cards onto
  the knocker's melds — a fourth card of a set, or a card that extends a run —
  which reduces the defender's deadwood. The game works out every legal
  lay-off for the defender automatically.
* **Scoring.**
  * Knock: the knocker scores the difference in deadwood.
  * **Gin** (no deadwood at all): 25 bonus points plus all of the defender's
    deadwood, and the defender may not lay off.
  * **Undercut**: if after laying off the defender's deadwood is equal to or
    lower than the knocker's, the *defender* scores the difference plus a 25
    point bonus.
* If the stock runs down to **two cards** with nobody knocking, the hand is
  washed out: no score, and the cards are dealt again.
* First player to reach 100 points wins the match.

## Controls

| Action | Mouse | Keyboard |
|---|---|---|
| Draw from the stock | click the stock pile | **S** |
| Take the face-up card | click the discard pile | **T** |
| Pick a card in your hand | click it | **arrow keys** / **A** and **D** |
| Discard the picked card | click it again, or **Discard** | **Enter** / **Space** |
| Knock with the picked card | **Knock** | **K** |
| Next hand / new match | **Next hand** / **New Match** | **N** |

The cards you hold are grouped as you play: the game marks the melds of your
best arrangement with a coloured band, and the HUD always shows what your
deadwood is worth, so there is no bookkeeping to do by hand.

## How the code is laid out

`game.js` is one classic script — no modules — so that the rules stay reachable
from the Playwright suite as plain globals, the same way the other games in
this repository are built.

* **Cards.** A card is `{ rank: 1..13, suit: 0..3 }`. `parseCard('TD')` and
  `cardCode(card)` convert to and from a two-character code, which is what the
  tests and the deterministic fixtures speak.
* **`bestMeldSolution(cards)`** is the heart of the game. It enumerates every
  candidate meld in a hand (sets of 3 and 4, runs of 3 or more) and then
  searches disjoint combinations of them, keeping the arrangement with the
  cheapest deadwood. Eleven cards make this search tiny, so it runs on every
  render and after every candidate discard without any caching.
* **`layOff(deadwood, melds)`** repeatedly tries each odd card against each of
  the knocker's melds, extending runs at either end and completing sets, until
  no more cards fit.
* **State** lives in a handful of globals: `hands`, `stock`, `discard`, `turn`,
  `phase` (`draw` / `discard` / `handOver` / `gameOver`), `scores`, `selected`
  and `lastHand` (the breakdown of the hand just finished).
* **The computer** plays in `aiStep()`: it takes the face-up card when that
  card lowers the deadwood of its best arrangement, otherwise it draws blind;
  it discards whichever card leaves the cheapest deadwood, preferring to throw
  the dearest card when several are equal; and it knocks as soon as a discard
  leaves it with ten points or less. `aiStep()` runs the whole turn in one
  call, so the suite never has to wait on animation — the on-screen delay is
  only a `setTimeout` in front of it.
* **Geometry** is pure: `cardSlotRect(i)`, `stockRect()` and `discardRect()`
  return canvas rectangles, and the click handler maps a pointer position back
  through them. The tests use the same functions to aim their clicks, so the
  layout can move without rewriting the suite.
* **Rendering** (`render()`) draws the opponent's fan face down, the stock and
  discard piles, your hand with meld bands, and — when a hand is over — both
  hands laid out with the scoring breakdown in the overlay.

## Assumptions

These were decisions the brief left open; the simpler reading was taken each
time and recorded here.

1. **No opening pass round.** Tournament gin starts with the non-dealer
   choosing whether to take the first upcard, then the dealer, before normal
   play. That ceremony is skipped: the hand simply starts with you on a normal
   draw-and-discard turn.
2. **You always lead.** The deal does not alternate; every hand starts with
   your turn. It keeps the state machine and the status line simple and costs
   the computer nothing it can use.
3. **Lay-off is automatic.** Choosing lay-offs by hand is fiddly and almost
   always mechanical, so the defender's lay-offs are computed exhaustively and
   applied for both sides. The overlay lists which cards went where.
4. **Knocking is folded into the discard.** You pick the card you want to
   throw and press **Knock**; the card is discarded and the hand ends. There is
   no separate "announce, then discard" step.
5. **Deadwood of 10 or less knocks, always.** The computer knocks at the first
   legal opportunity rather than holding out for gin. It makes the computer a
   steady, slightly conservative opponent instead of an erratic one.
6. **Two cards left is a wash.** The common house rule — the hand is void when
   the stock is down to two cards — rather than the variant where the last
   drawer must knock.
7. **No theme.** `CLAUDE.md` asks for a Christian theme wherever a game can
   sensibly take one, and allows classic card games to stay unthemed when a
   theme would only be decoration. Gin Rummy is the classic family card game
   and is left as it is: a plain green baize table, no stakes, no casino
   dressing.
8. **Branch name.** The brief asks for a branch named after the game
   (`gin-rummy`); this session is required by its environment to push to
   `claude/compassionate-ramanujan-2p4ez8`, so the work is on that branch
   instead.
