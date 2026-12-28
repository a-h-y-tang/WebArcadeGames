# Nehemiah's Wall

*"Those who carried materials did their work with one hand and held a weapon in
the other."* (Nehemiah 4:17)

A siege game about rebuilding the walls of Jerusalem. Raiders come up the valley
and throw stones at your wall; between attacks you are handed stones in
wall-piece shapes and must close the gaps. Hold a tower through two watches to
finish a gate, and finish all twelve to complete the wall.

![Nehemiah's Wall](screenshot.png)

## Playing

Open `index.html` in any modern browser, on a computer, tablet or phone. There is
no build step and no server.

## Controls

| | Computer | Phone or tablet |
|---|---|---|
| Set a catapult or stones | click, or arrows / `WASD` and `Space` | tap, or drag and let go |
| Throw at a wagon | click, or `Space` | tap |
| Rotate the stones | right-click or `R` | **Rotate** |
| Move on early | `N` or **Ready** | **Ready** |
| Pause | `P` | **❚❚** |

When you drag, the piece floats just above your finger so you can see it. Slide
well off the board and let go to change your mind.

## How to play

Each gate is held for two **watches**, and each watch has three parts.

1. **Set catapults (15 s).** Put them on the bright ground inside your wall. You
   get two, one more for each tower you hold, and extra at the start of later gates.
2. **Defend (30 s, or until the raiders are gone).** Pick a wagon and every loaded
   catapult in range throws at that spot. Raiders only throw once they are close,
   so meet them early. Your own stones break your own wall too.
3. **Rebuild (25 s, shorter later on).** Place the pieces to close the wall.
   Rubble shows where it stood. Corners may touch without a gap. A tower turns
   gold as soon as it is walled in.

If no tower is walled in when the time runs out, the city falls. Any gate you have
reached can be started again from the menu, with the score back at zero.

| Points | |
|---|---|
| Wagon driven off | 200 |
| Scout (yellow flag, fast, from gate 4) | 250 |
| Heavy wagon (red flag, takes an extra hit, from gate 6) | 400 |
| Each tower held at the end of a watch | 150 |
| Gate finished | 500 |

The five best scores are kept in your browser with your name. See them from
**High scores** on the menu.

## Tips

- A small wall you can finish beats a big one you cannot.
- Once you are steady, wall in a second tower: it scores every watch and brings
  another catapult.
- A piece that does not help can be put down anywhere out of the way.

## Development

```powershell
npx playwright test NehemiahsWall/tests/
```

See [DESIGN.md](DESIGN.md) for how the code works.
