# Mini Golf

Putt the ball into the cup, past walls, rocks, sand and water, in as few strokes as you can.

*"He maketh me to lie down in green pastures: he leadeth me beside the still waters."* (Psalm 23:2)

![Mini Golf](screenshot.png)

Open `index.html` in any browser, on a computer or a phone. There is nothing to build or install.

## Controls

| | Aim | Power | Putt | Menu |
|---|---|---|---|---|
| **Mouse or touch** | Pull back anywhere on the green | Pull further | Let go | ☰ |
| **Buttons** | ◀ ▶ | − + | Putt | ☰ |
| **Keyboard** | ← → or A D | ↑ ↓ or W S | Space or Enter | Esc or P |

Aiming keys and buttons turn a little at a touch, and go on turning while held. To take a pull back,
bring it back to where it began before letting go, or press Esc.

## Rules

- The ball drops into the cup only if it is slow. A fast one runs over it.
- Walls, rocks and the edge of the green send it back. Sand slows it down.
- Water costs one stroke more, and the ball goes back to where you putted from.
- A round is twelve holes, with a par of 40. It is kept in the browser, so you can close the page
  and go on later.
- **High scores:** the five best rounds are kept in the browser with your name.
- **Practice:** choose any hole in the menu and play it as often as you like. It does not count, and
  a round in hand waits for you.

## Development

From the top folder: `npx playwright test MiniGolf/`. [DESIGN.md](DESIGN.md) explains how the code works.
