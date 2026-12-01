# Gin Rummy

The classic two-handed card game, played against the computer on an HTML5
canvas — no build step, no server, no dependencies. Ten cards each, melds and
runs, and the nerve to knock at the right moment. First to **100 points** takes
the match.

Nothing is wagered: a hand is worth points on the scorepad and nothing more.

![Gin Rummy](screenshot.png)

## How to play

Open `index.html` in any modern browser.

A turn is **draw, then discard**. Take the top card of the stock or the face-up
card from the discard pile, then throw one card away. The computer answers, and
round you go until somebody knocks.

### Melds

| Meld | What it is | Example |
|---|---|---|
| Set | three or four cards of the same rank | 5♠ 5♥ 5♦ |
| Run | three or more cards in sequence in one suit | 7♣ 8♣ 9♣ |

Ace is low and worth 1; pip cards are worth their face value; 10, J, Q and K
are worth 10 each. A run never turns the corner from king to ace, and a card
can only belong to one meld — the game always reads your hand as the
arrangement that leaves the cheapest **deadwood**, and shows you what that is
as you play. Your melds are marked with a coloured band under the cards.

### Knocking

Once throwing a card would leave you with **ten points of deadwood or less**,
the **Knock** button lights up. Knocking ends the hand and both hands are laid
out:

- **Knock** — you score the difference between the two lots of deadwood.
- **Gin** — no deadwood at all, which pays **25** extra and lets the defender
  lay nothing off.
- **Lay-off** — unless the knocker has gin, the defender's odd cards are laid
  onto the knocker's melds first (a fourth card of a set, or a card that
  extends a run), which can change the hand completely.
- **Undercut** — if that leaves the defender level with the knocker or better,
  the *defender* scores the difference plus a **25** point bonus. Knocking on a
  thin hand is how matches are lost.

If the stock falls to two cards with nobody knocking, the hand is washed out:
no score, and the cards are dealt again.

## Controls

| Action | Mouse | Keyboard |
|---|---|---|
| Draw from the stock | click the stock pile | **S** |
| Take the face-up card | click the discard pile | **T** |
| Pick a card in your hand | click it | **←** / **→** (or **A** / **D**) |
| Throw the picked card | click it again, or **Discard** | **Enter** / **Space** |
| Knock with the picked card | **Knock** | **K** |
| Next hand | **Next hand** | **Enter** |
| New match | **New match** | **N** |

## Tests

The Playwright suite in `tests/` covers the rules and the table: card values,
meld and deadwood arithmetic (including hands where one card could go two ways),
lay-offs, the draw-and-discard cycle, knocking, gin, undercuts, washed-out
hands, the computer's play, and the mouse, keyboard and button controls.

```powershell
npx playwright test GinRummy/tests/
```

See [DESIGN.md](DESIGN.md) for how the code is put together and which
house rules were chosen.
