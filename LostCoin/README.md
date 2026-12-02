# Lost Coin

A side-scrolling platform game built on the parable of the lost coin.

> "Or what woman, having ten silver coins, if she lose one piece, doth not light
> a candle, and sweep the house, and seek diligently till she find it? And when
> she hath found it, she calleth her friends and her neighbours together, saying,
> Rejoice with me; for I have found the piece which I had lost."
> — Luke 15:8-9

You are the woman of the parable, with a lamp in one hand and a broom in the
other. Four rooms of the house have to be searched: the swept house, the
courtyard, the storeroom, and the little alcove beneath the lampstand.

## How to play

Open `index.html` in any browser. No build step and no server needed.

Gather every silver coin in the room. The moment the last one is in your hand,
the coin that was lost appears, shining, in the alcove at the far end — walk
into it and the room is finished.

| Input | Action |
|---|---|
| ← / → or A / D | walk |
| Space, ↑ or W | jump — hold the key for a higher jump |
| P | pause and resume |
| R | start the room again (costs a life) |

### What is in the rooms

- **Silver coins** — 100 points each. Every one of them has to be gathered
  before the lost coin will appear.
- **Oil jars** — 25 points, and they refill the lamp.
- **Wooden beams** — you can jump up through a beam from below and land on top
  of it.
- **Sliding scaffolds** — hanging boards that slide back and forth. Stand on one
  and it carries you along.
- **Water channels** in the floor — jump them, or cross on the boards above.
- **A rolling water jar and a mouse** — they patrol their ledge and never leave
  it. There is no way to attack them and no need to: jump over them, or wait and
  go round.

### The lamp

The lamp is the clock. Its oil burns down over about a minute and a half, and
the circle of light shrinks with it until the room closes in around you. Find an
oil jar before it gutters out — if the lamp dies, so does one of your three
lives, and the room starts again with its coins back in place.

Losing a life costs you nothing but the room: your score is yours to keep.
Finishing a room is worth 250 points plus 5 for every drop of oil still in the
lamp, so searching briskly pays.

## Running the tests

From the repository root:

```powershell
npx playwright test LostCoin/tests/
```

The suite checks the room data (every room is walled in, every coin stands
within reach, every scaffold has a clear run), the physics (gravity, running,
one-way beams, coyote time, variable jump height), the coins, the lamp, the
hazards and the lives — and it finishes with a search bot that plays each room
with the real physics engine to prove that every coin really can be gathered and
the alcove really can be reached.

`DESIGN.md` explains how the code is put together.
