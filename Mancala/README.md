# Seedtime and Harvest

> "While the earth remaineth, seedtime and harvest… shall not cease." (Genesis 8:22)

Mancala, one of the oldest games there is, in twelve fields of the Bible. Sow your
seed, reap what you can, and gather more into your barn than your neighbour does.

![Seedtime and Harvest](screenshot.png)

## How to play

Open `index.html` in any modern browser. Your barn is the red one, and your furrows
are outlined in gold when you may sow. Choose one, and its seeds fall one by one in
the places that follow: your furrows, your barn, then your neighbour's furrows. Their
barn is passed over.

- **Sow again:** if the last seed falls in your barn, you have another turn.
- **Reap:** if the last seed falls in an empty furrow of yours, and there is seed
  opposite, you gather both.
- **The end:** when either side has no seed left to sow, what still stands goes to its
  owner, and the fuller barn wins.

There are **twelve fields**, each with its own verse, sowing and neighbour. You have
three tries to lose in all; a tie costs nothing. You can start again from any field
reached, and an unfinished journey is kept for later.

**Score:** a win pays 100, with 20 more for each field before it and 10 for each seed
you are ahead. A hint or an undo costs 20 of that. Tries left after the last field pay
200 each. The top five scores are kept with names, under **High scores** on the menu.

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Sow a furrow | Click it | Tap it | `1` to `6`, or arrows and `Enter` |
| See where its last seed falls | Point at it | | Arrows |
| Hint, undo, menu | Buttons | Buttons | `H`, `U`, `M` or `Esc` |

## Development

From the repository root: `npm install`, then `npx playwright test Mancala`. See
[DESIGN.md](DESIGN.md) for how it works.
