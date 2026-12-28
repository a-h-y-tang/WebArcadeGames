# Benaiah's Snowy Day

Benaiah, one of David's mighty men, "went down also and slew a lion in the midst
of a pit in time of snow" (2 Samuel 23:20). Here he has nothing but the snow:
**push a block and it slides until it hits something**, burying any lion in its
way. Bury them all to clear the stage.

(The folder is still called `Pengo`, the game's earlier name, so that links and
saved scores keep working.)

## How to play

Open `index.html` in any browser. There is nothing to build or install.

| Action | Keyboard | Touch |
|---|---|---|
| Move / push | Arrow keys or `W` `A` `S` `D`; hold to walk on | The arrow buttons, or slide a finger on the board and keep it down to walk on |
| Pause / resume | `P` | ❚❚ |
| Restart | `R` | Reload the page |
| Choose a stage | `←` `→` on the start screen | ◀ ▶ |
| Start | `↑`, `↓`, `Enter` or `Space` | Start |

## Rules

- **Snow blocks** slide when pushed. With no room to slide they break (10 points).
- **Shield stones** slide but never break. Line up all three, side by side, for 500
  points and four seconds in which the lions stand still.
- **Rocks** never move.
- **Lions** come round the blocks after you. The dark-maned ones also **dig through snow**.
- One lion buried is 100 points, two in one slide 300, three 600.
- Clearing a stage is worth 200 times its number.
- Touch a lion and you lose one of three lives. Lions already buried stay buried.
- When few blocks are left, more snow falls.

There are **twelve stages**, and the furthest one you reach is remembered. The
**Open Field** goes on without end. Your best score is saved.

See `DESIGN.md` for how it works, and `tests/` for the Playwright tests.
