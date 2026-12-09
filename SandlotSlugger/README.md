# Sandlot Slugger

A home run contest on a sandlot ball field at the end of a church picnic. Three
pitchers, ten pitches each, and a fence 330 feet away. Read the pitch, line the bat up
and put a good swing on it.

![Sandlot Slugger](screenshot.png)

## How to play

| Input | Action |
|---|---|
| ↑ / ↓ | raise and lower the bat |
| Mouse over the field | the bat follows the pointer |
| Space | swing — and start the game from the title screen |
| Click the field | swing at that height |
| Enter | start or restart |

On a phone there is an up/down pad for the bat and a **Swing** button; you can also drag
the field to move the bat and tap it to swing where you tapped.

## The rules

- Two things decide the hit: **when** you swing and **where** the bat is. Swing on time
  with the bat level with the ball and it goes a long way; top the ball and it rolls to
  short, get under it and it is caught in the grass.
- A ball that carries past the fence at **330 ft** is a **home run**, worth 10 points
  plus one more for every 10 feet beyond it.
- Land it within 12 feet of the **hay cart** out in the long grass for **25** more.
- Back-to-back home runs build a multiplier: ×2 for the second in a row, ×3 from the
  third on. Any swing that is not a home run resets it.
- About one pitch in four is deliberately out of the strike zone. Nothing happens if you
  let it go — but it still costs you one of your ten.

## The three rounds

| Round | Pitcher | Pitches | Wind | Hay cart |
|---|---|---|---|---|
| 1 | Warm-up arm | fastballs and the odd changeup, slowest | 5 mph out | 360 ft |
| 2 | The youth team ace | fastball, changeup, curve | 4 mph in | 385 ft |
| 3 | Deacon Hale | mostly curves, quickest | 2 mph out | 400 ft |

A flag on the fence shows which way the wind is blowing. A curve drops hardest and latest; a changeup is slow and tempts you into swinging early.
The pitch type is named in the top right corner as it comes in.

Your best total is kept in the browser between visits.

## Running the tests

From the repository root:

```powershell
npx playwright test SandlotSlugger/tests/
```

The desktop tests cover contact, flight, scoring, the rounds and the controls; the
`*.touch.spec.js` tests run the same game on an emulated iPhone.

## Design

[DESIGN.md](DESIGN.md) explains how the code works: the pure contact, flight and scoring
functions, the state machine and the assumptions behind the model.
