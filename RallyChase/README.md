# Rally Chase

A scrolling maze-driving game on an HTML5 canvas. Drive a donkey cart along the
desert roads, gather the ten banners of each of Israel's twelve tribes, and lose
the raiders in your dust. A map shows every banner still standing, every raider,
and where you are between them.

> "The people of Israel shall camp each by his own standard, with the banners of
> their fathers' houses." — Numbers 2:2

![Rally Chase](screenshot.png)

The tribes, their order and their places in the camp come from Numbers 2. The
scattered banners and the chase are the game's own story.

## Playing

Open `index.html` in any modern browser, on a computer or a phone. No build step
and no server required.

## Controls

| Keyboard | Phone | Action |
|---|---|---|
| `←` `→` `↑` `↓` / `W` `A` `S` `D` | d-pad, or swipe on the road | steer |
| `Space` | **Dust** | raise a cloud of dust |
| `P` | **❚❚** | pause / resume |
| `Space` / `Enter` | the big button | start |
| `←` `→` before a game | ◀ ▶ | choose a tribe already opened |

Steering is remembered: press a direction early and the cart takes the next turn
that is open. You can turn round anywhere on a road.

## How to play

**Gather all ten banners** to clear the stage. Each is worth 100 points.

| Banner | Effect |
|---|---|
| gold, marked ×2 | doubles the value of every banner after it, so take it early |
| water drop | gives back 40 units of water |

**Watch the water.** It lasts about 45 seconds. Running out does not end the run,
but the cart slows to a crawl and the raiders do not. Every unit left at the end
of a stage is worth 10 points.

**Raise dust.** A cloud costs 6 water. Any raider that rides into it is lost for
three seconds, harmless, and worth 200 points.

**Read the raiders.** They hunt for nine seconds, then lose your trail for four.
From the fourth tribe on, those in black ride to cut you off instead of following.

**Being caught** costs a life, not the stage: banners already gathered stay
gathered. You have three lives, and the best score is saved.

## The twelve stages

Judah, Issachar and Zebulun on the east side of the camp, Reuben, Simeon and Gad on
the south, Ephraim, Manasseh and Benjamin on the west, and Dan, Asher and Naphtali
on the north. Each has its own circuit. Raiders grow from three to six and get
faster, and more of the roads are blocked. The furthest tribe you reach is saved,
and you can start from any you have opened.

## Testing

From the repository root:

```powershell
npx playwright test RallyChase/tests/
```

The suite drives the simulation through `step(dt)` rather than waiting on the
clock, and covers desktop and an emulated iPhone. See [DESIGN.md](DESIGN.md) for
how it all works.
