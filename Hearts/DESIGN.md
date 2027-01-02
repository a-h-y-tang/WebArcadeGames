# Hearts: design notes

## Game concept

Four-handed Hearts against three computer players, in plain JavaScript on an
HTML5 canvas, with no build step and no dependencies. Every heart costs a point
and the queen of spades costs thirteen. When somebody reaches the finish, the
player with the **fewest** points wins.

Nothing is staked or wagered. The rules are the classic ones and are not themed;
the twelve tables take their names from verses about the heart.

## Mechanics

- A 52-card deck, thirteen cards each.
- **Passing.** Three cards go left on the first hand, right on the second, across
  on the third, and the fourth is played as dealt. Then the cycle repeats.
- **The lead.** Whoever holds the two of clubs leads it to the first trick.
- **Following.** Follow the suit led if you can; otherwise play anything.
- **No points on the first trick**, unless a player holds nothing else.
- **Hearts must be broken** before one is led, unless the leader holds only
  hearts. The queen of spades may be led at any time.
- **Winning a trick.** The highest card of the suit led takes it and leads next.
- **Shooting the moon.** Take all 26 points and the other three score 26 each.
- **The finish** is 50, 75 or 100 points, as the table says. Lowest wins; equal
  lowest share the win.

## The twelve tables

A table (`tables.js`) is a name, a King James verse, a level for West, North and
East, and a finish. All are open from the start, and those you have won are
ticked. Tables 3, 7 and 12 are the three games this page has always offered: a
hundred points against three Gentle, Club or Sharp players. Somebody who had
chosen a level before finds that game already picked.

## The computer players

They use heuristics, not a search, and see only their own cards and the cards
already played. `players.js` holds all three levels.

| Level | Plays |
|---|---|
| **Gentle** | Never aims points at anybody: keeps the queen of spades rather than pass or throw her |
| **Club** | Passes a thinly guarded queen, leads low, ducks when it can, throws the queen and high hearts when void |
| **Sharp** | Counts the cards that have gone |

Sharp does these things that Club does not:

- **Passing:** sends what is dangerous from short suits, so that it can run out
  of them, and keeps small spades to guard the queen.
- **Leading:** leads the card most likely to lose, judged by how many of the
  cards still out are lower. A card whose suit has all gone would win.
- **Following:** when it must take a trick anyway, or the trick is free, it takes
  it with its highest card. It never wins with the queen if it can help it.
- **Throwing away:** drops the card most likely to win a trick later.
- **Guarding:** once one player has every point so far, and at least fourteen,
  it will take a cheap trick to spoil the moon.

## Score and the top five

Hearts is won by the lowest score, which cannot be ranked across games of
different lengths. So `gameScore()` turns a finished game into points:

- one for every point each other player finished **above** you, and
- for a win, 50 and ten for each table down the list.

The best five are kept with a name of up to twelve letters, and are reached from
the menu. A score left unsigned is kept under the last name used. If the page is
closed before signing, the result comes back on the next visit.

## What the browser remembers

`scores.js` owns all of it. If storage is refused it uses memory instead.

| Key | Value |
|---|---|
| `hearts-scores` | The top five: `{ name, score, table }` |
| `hearts-name` | The last name signed |
| `hearts-table` | The last table played |
| `hearts-won` | The tables won |
| `hearts-game` | The game under way |
| `hearts-level` | The level chosen in the old version; read, never written |

The game is saved after every card. `loadGame()` checks that a save could be a
real game (52 different cards, hand sizes that agree with the tricks taken, the
right player to move) and ignores it otherwise. The trick number and whether
hearts are broken are worked out from the cards, so they cannot disagree.

## Code shape

The scripts share one scope and load in this order.

| File | Contents |
|---|---|
| `tables.js` | The twelve tables |
| `game.js` | Cards, rules, dealing, passing, scoring, the run of play |
| `players.js` | The three levels of computer player |
| `scores.js` | Everything kept in `localStorage`, and the checks on it |
| `draw.js` | `layoutFor()` and the drawing |
| `ui.js` | Menus, input, speech, fitting the screen |

```js
card   = { rank: 2..14, suit: 'S' | 'H' | 'D' | 'C' }   // 14 is the ace
hands  = [[...], [...], [...], [...]]   // 0 = you, then clockwise: West, North, East
trick  = [{ player, card }, ...]        // in the order played
taken  = [[...], ...]                   // cards each player has won this hand
state  = 'ready' | 'passing' | 'playing' | 'handover' | 'over'
```

Tests and saves write cards as two characters: `QS`, `TH`, `2C`.

The rules never wait for a timer. `playCard()` settles a trick or a hand at once;
the pauses that let you see the cards (`pace`) hold back only the next computer
play, your next click and the score screen.

## A table that fits any screen

- `fitTable()` gives the canvas all the room the rest of the page leaves. In a
  short, wide window the scoreboard and buttons move beside it.
- `layoutFor(w, h)` takes the biggest card whose hand and trick both fit, and
  spreads the hand across the full width. If one row would leave less than 40
  pixels of each card to tap, it uses two rows when that leaves more.
- The canvas is laid out in CSS pixels and backed by device pixels, so the cards
  are sharp on a phone.
- It is redrawn when something changes, not sixty times a second.

## Controls

| Input | Action |
|---|---|
| Click or tap a card | Play it, or choose it for the pass |
| **Pass 3 cards** / `Space` | Send the three chosen |
| `←` `→` then `Enter` | Move along your hand, and play or choose a card |
| **Menu** / `M` / `Esc` | Menu; the game waits |
| `R` | Give up the game; asks first |

## Bugs found and fixed

1. **Sharp was no stronger than Club.** One Sharp player beat three Clubs in 23%
   of games, and a Club in its place won 24%. It thought a card was sure to lose
   when nobody else had any of that suit left, when in fact it was sure to win.
   With the play described above it wins more than half.
2. **The last trick of a hand was never seen.** The score screen covered it the
   moment the fourth card was played.
3. **Ctrl+R started a new game** instead of reloading the page, and one press of
   `R` or **New game** lost a long game without asking.
4. **Closing the page lost the game.**
5. **Space on a button** was taken by the game, so buttons could not be pressed
   from the keyboard, and no card could be played from it either.
6. **Sideways on a phone** the page scrolled and left 19 pixels of each card to tap.
7. **The cards were blurred** on phones, whose screens have two or three device
   pixels to each CSS pixel.
8. **Tens were marked "T".**

## Assumptions

1. **The name stays.** "Hearts" is the traditional name of a public-domain game.
2. **"More levels" means tables**: different opponents and lengths. Hearts has no
   stages of its own.
3. **The level picker under the table has gone.** The table chosen on the menu
   sets the level, so it no longer changes in the middle of a game. Otherwise
   one top five could not be fair.
4. **Making Sharp stronger is a bug fix**, not a change of rules: it is what the
   level always claimed to be. Gentle and Club play exactly as they did.
5. **A tap plays a card at once**, with no "are you sure".
6. **Hearts break when a heart is played**, not when the queen of spades is, and
   there is no jack of diamonds rule.
7. **Taken points are shown during the hand.** Everybody at a real table can see
   them, and they show when somebody may be shooting the moon.
