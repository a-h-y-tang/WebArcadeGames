# Hearts

Four-handed Hearts against three computer players, on an HTML5 canvas — no
build step, no dependencies, no network. Every heart costs a point, the queen
of spades costs thirteen, and the player with the **fewest** points when
somebody reaches 100 wins.

![Hearts screenshot](screenshot.png)

## How to play

1. Open `index.html` in any browser — on a computer, a tablet or a phone.
2. Press **Start Game**.
3. At the start of most hands you pass three cards. Tap three of your cards —
   they lift up — then press **Pass 3 cards**.
4. Whoever holds the two of clubs leads it. Follow the suit led if you can.
   Cards you may play stay bright; the rest are greyed out.
5. Tap a card to play it. Take as few points as you can.

### Controls

| Input | Action |
|---|---|
| Click or tap a card | Play it, or choose it for the pass |
| Click or tap a chosen card again | Take it back out of the pass |
| **Pass 3 cards** | Send the three you have chosen |
| **New game** | Start over |
| `Space` | Start, confirm a pass, or go on to the next hand |
| `R` | New game |

Nothing needs a keyboard: the keys are conveniences, and each of them also has
a button on the page.

## On a phone

The table sizes itself to the screen rather than being shrunk to fit it. On a
narrow screen your thirteen cards fan onto two rows of seven and six, so every
card stays big enough to aim a finger at, and the page keeps its normal zoom so
the text stays its usual size. Turn the phone upright for the biggest table.

## The rules used here

- The pass goes **left, right, across, then not at all**, and repeats.
- The **two of clubs** leads the first trick.
- You must **follow suit** if you can; highest card of the suit led takes the
  trick and leads the next.
- **No points on the first trick** — no heart and no queen of spades — unless a
  player holds nothing else.
- **Hearts must be broken**: hearts cannot be *led* until one has been played,
  unless the leader holds only hearts. The queen of spades may be led any time.
- Each heart scores 1 and the queen of spades 13, so a hand is worth 26.
- Take all 26 and you have **shot the moon**: the other three take 26 each.
- First player to 100 ends the game, and the **lowest** score wins.

There are no stakes of any kind — Hearts is scored on paper, and nothing is
wagered. As a classic card game whose rules are the point, it is left unthemed,
which the repository's content policy allows.

## The computer players

A documented heuristic, not a search — Hearts hides every other hand, so a deep
search would be false precision. They pass the queen of spades when she is
thinly guarded along with the high spades, lead low from short suits, play the
highest card that still *loses* a trick when following, and throw the queen or
a high heart when they are void. They see only their own cards.

Pick who you are playing with the **Computer** box under the table. The choice
is remembered, and can be changed in the middle of a hand.

| Level | Plays |
|---|---|
| **Gentle** | Never aims points at anybody: keeps the queen of spades rather than passing her on or throwing her at you |
| **Club** | The full heuristic above — the default, and the game as it has always played |
| **Sharp** | Club's game, and remembers which cards have gone, so it can lead a card nothing left out there can duck under |

## Tests

Playwright drives the real page. From the repository root:

```powershell
npx playwright test Hearts/tests/
```

The suite covers the deck and card values, the passing cycle in all four
directions, the lead, following suit, the first-trick and hearts-broken rules,
trick winners, scoring including shooting the moon, the hundred-point finish,
the three levels of computer play, clicking cards, the table fitting six
window sizes with every card still clickable, and ten whole games played out
from deal to final score.

`tests/hearts.touch.spec.js` plays the game on an emulated iPhone 13, with no
keyboard at all:

```powershell
npx playwright test Hearts/tests --project=iphone
```

## Files

| File | Contents |
|---|---|
| `index.html` | Canvas, scoreboard, overlay, buttons, level picker |
| `style.css` | Layout and theme, including the phone rules |
| `game.js` | Rules, computer players, the fitting layout, rendering, input |
| `DESIGN.md` | How the code works, and the assumptions behind it |
| `tests/hearts.spec.js` | The Playwright suite — keyboard and mouse |
| `tests/hearts.touch.spec.js` | The Playwright suite — an iPhone 13, by touch |
