# Chariot of Fire

> And he saw: and, behold, the mountain was full of horses and chariots of fire round
> about Elisha.
> — 2 Kings 6:17

Ride a chariot of fire over twelve cities given over to idols, and topple the idol in
each. Your fire flies level, so your **height** is your aim, and low down, where the
altars are, is where the city can hurt you.

![Chariot of Fire](screenshot.png)

## How to play

Open `index.html` in a browser, or play it from the [game browser](../game-browser/).

| | Keyboard and mouse | Phone |
|---|---|---|
| Steer, climb and dive | arrow keys, or `W` `A` `S` `D` | the pad, or drag a finger on the board |
| Throw fire | `Space`, or click | Fire, or tap the board |
| Pause | `P` | ❚❚ |

Hold `Space` or Fire to keep on. `Space` also starts the game and goes on to the next city.

- **The scale on the right** shows how high you are, and in gold how high the next gate is.
  The shadow under your chariot shows where you are over the street.
- **Oil** burns all the time. Break an oil jar to get 30 back; you have to come down low
  to hit one.
- **Altars** throw fire at where you are, so keep moving. Their flame flares up just before.
- **Enemy chariots** keep to one height. Meet them there, or stay out of their way.
- **Walls** cannot be broken. Ride through the gate, and leave room on every side.
- **The idol** at the end of each city takes six hits.

You have three chariots, and one more after every fourth city.

## Points

| | |
|---|---|
| Oil jar | 150 |
| Altar | 200 |
| Enemy chariot | 300 |
| Idol | 2000 |
| Crossing a city | 1000, and 10 for each measure of oil left |

There are twelve cities, each with a verse of its own, and each faster than the last. Once
you have reached a city you can start from it.

The top five scores are kept in your browser with your name. **High scores** on the menu
shows them.

See [DESIGN.md](DESIGN.md) for how it works.

## Tests

```
npx playwright test /ChariotOfFire/tests
```
