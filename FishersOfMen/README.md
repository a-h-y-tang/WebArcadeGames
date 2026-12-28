# Fishers of Men

> &ldquo;Follow me, and I will make you fishers of men.&rdquo; &mdash; Matthew 4:19

Row out onto the Sea of Galilee, drop your net into the shoals and haul it back
aboard before the morning is gone. A full net is heavy and driftwood tears holes, so
every cast is a choice: one more fish, or get this catch home?

Open `index.html` in any browser &mdash; no build step and no server needed. It plays
with a keyboard, with a mouse, and with a finger on a phone.

## How to play

1. Row the boat along the surface with the arrow keys &mdash; or drag it with the
   mouse or a finger.
2. Press `Space` to cast the net. It sinks steadily, and the arrow keys now steer the
   net instead of the boat.
3. Swim the net through a shoal to scoop fish up. The net holds only so many &mdash;
   when it is full it turns for home by itself, as it does at the sea floor.
4. Press `Space` again to haul early. **Fish only score once the net reaches the
   boat**, and a loaded net rises slowly.
5. Land the morning's quota of fish before the clock runs out to sail on to the next
   morning's fishing. The clock does not wait for a net still in the water, so leave
   time for the last haul.

### Controls

| Key | Action |
|---|---|
| &larr; &rarr; (or A / D) | row the boat; steer the net once it is down |
| `Space` | cast the net; press again to haul it in |
| `P` | pause / resume |
| `R` | restart the level |
| mouse / touch | drag to row or steer, tap the water to cast and to haul |

### On a phone

Open the same page on a phone or tablet and the game lays itself out for the screen:
the whole sea fits without scrolling, and a row of buttons appears along the bottom.

| Button | Does |
|---|---|
| &#9664; &#9654; | row the boat, or steer the net once it is down |
| Cast | drop the net; press again to haul it in |
| &#10074;&#10074; | pause and resume |

You can play with your finger on the water instead: **drag** to row the boat or steer
the net, and **tap** to cast and to haul. A drag never casts by accident, so you can
reposition your finger mid-dive without losing the catch.

### The catch

| Fish | Depth | Points |
|---|---|---|
| Sardine | shallow | 10 |
| Bream | middle | 25 |
| Tilapia | deep | 50 |

Landing several fish in one haul pays a bonus of 10 points per extra fish, so a
patient net beats a hurried one &mdash; as long as you get it home.

### Watch out for

**Driftwood.** Tangled wood and weed drift through the middle depths. Touching one
tears the net and a fish darts free; the tear mends after a moment, so a single snag
can never empty a full net at a stroke. An empty net slips past unharmed.

The shoals keep moving through &mdash; every fish you land is replaced a few seconds
later by another swimming in from the edge &mdash; so you can never fish a level dry.

## The twelve mornings

Every level is one morning's fishing, named for a passage in the Gospel fishing
accounts. The reference sits under the name on the page.

| # | Morning | Reference | Quota | Net | Time |
|---|---|---|---|---|---|
| 1 | Launch Out into the Deep | Luke 5:4 | 8 | 4 | 1:30 |
| 2 | Cast on the Right Side | John 21:6 | 10 | 4 | 1:30 |
| 3 | Shoals of Galilee | Matthew 4:18 | 12 | 5 | 1:30 |
| 4 | Mending the Nets | Mark 1:19 | 13 | 5 | 1:30 |
| 5 | Toiled All the Night | Luke 5:5 | 14 | 6 | 1:30 |
| 6 | The Other Boat | Luke 5:7 | 15 | 6 | 1:30 |
| 7 | Nets Began to Break | Luke 5:6 | 16 | 6 | 1:30 |
| 8 | Bethsaida Morning | John 1:44 | 17 | 7 | 1:30 |
| 9 | A Net Cast into the Sea | Matthew 13:47 | 18 | 7 | 1:30 |
| 10 | Breakfast on the Shore | John 21:9 | 19 | 8 | 1:30 |
| 11 | They Forsook All | Luke 5:11 | 20 | 8 | 1:30 |
| 12 | A Hundred and Fifty-Three | John 21:11 | 21 | 9 | 1:30 |

Each morning gives you more net to fill but faster fish and more driftwood to thread,
so the quota stays reachable while a high score does not. Every one of the twelve has
been checked to be finishable by a careless player, so getting to the end of the
voyage is a matter of time rather than of luck.

Your best score is kept in your browser between visits.

## Tests

From the repository root:

```powershell
npx playwright test FishersOfMen/tests/
```

That runs 75 keyboard-and-mouse tests and 11 more on an emulated iPhone 13.

See [DESIGN.md](DESIGN.md) for how the code is put together.
