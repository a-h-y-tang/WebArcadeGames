# Jacob's Ladder

*"He had a dream in which he saw a stairway resting on the earth, with its top
reaching to heaven, and the angels of God were ascending and descending on it."*
— Genesis 28:12

A race-to-100 board game on an HTML5 canvas. You (the blue token) race a
computer opponent (red) up a 10×10 board. Roll the die, climb the golden
ladders, and dodge the serpents. First to land *exactly* on square 100 wins.

Twelve boards follow Jacob's life, from his dream at Bethel to his reunion with
Joseph in Goshen. Win on one to open the next.

## How to play

1. Choose a board and press **Start Game**. The first is the classic layout.
2. Press **Roll Die** on your turn. Your token walks forward that many squares.
3. Land on the foot of a golden **ladder** to climb it; land on a **serpent's**
   head and you slide down to its tail.
4. From board 4 there are **angel squares**, marked with wings. Land on one and
   you roll again. So does the computer.
5. You must land *exactly* on 100. A roll that is too high does not move you.

Your wins and the boards you have opened are saved between visits.

### Controls

| Input | Action |
|---|---|
| **Roll Die** button, `Space` or `Enter` | Roll on your turn, or start a game |
| **◀ ▶** buttons, `←` `→` | Choose a board from the menu |
| **Boards** button | Leave the game for the menu |

The board fits any screen, and plays the same by touch on a phone, upright or
sideways.

## Files

- `index.html` — page markup, HUD, and controls.
- `style.css` — board and layout styling.
- `game.js` — the twelve boards, pure move logic (`applyJump`, `computeMove`),
  turn flow, animation, and canvas rendering. See [DESIGN.md](DESIGN.md) for details.
- `tests/` — Playwright suite
  (`npx playwright test JacobsLadder/tests/`).
