# 8-Ball Pool

The classic game on a six-pocket table. Play through twelve rooms, each with a better
rival, or play a friend on the same screen.

> Behold, how good and how pleasant it is for brethren to dwell together in unity!
> — Psalm 133:1

![8-Ball Pool](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to install. It works with a mouse, a
keyboard or a touch screen.

- The first ball down decides who has the **solids** (1 to 7) and who the **stripes**
  (9 to 15). Pot one of yours and you play again.
- Pot all seven, then the **8 ball**, to win. Potting the 8 too early, or with a foul,
  loses. On the break it is only put back, and with your last ball it still wins.
- It is a **foul**, and ends your turn, if the cue ball goes down, hits nothing, or hits
  the wrong ball first. Balls you may hit have a faint ring.

### Controls

| Action | Mouse | Keyboard | Phone or tablet |
|---|---|---|---|
| Aim | Move over the table | **←** **→**, faster when held | Touch the table, then ◀ ▶ |
| Power | Hold the button | **↑** **↓**, or hold **Space** | Power slider |
| Shoot | Let go | **Enter**, or let go of **Space** | Shoot |
| Change your mind | Right button while holding | **Esc** while holding | |
| Menu | Menu | **M** (**Esc** closes it) | Menu |
| Rack up again (two players) | | **R** twice | |

The dashed line shows where the cue ball will go, and the yellow line where the ball it
hits will go.

### The journey

- Win in a room to go on to the next. Pockets narrow, some cloths are faster or slower,
  and your rivals miss less. You break in the odd rooms, your rival in the even ones.
- You have three tries. Each loss uses one.
- A win pays 100 points, 20 for each room number, and 15 for each ball your rival has
  left. Win or lose, each of your balls down is worth 10, and each foul takes off 5.
- The five best scores are kept in your browser with the name you sign. See them with
  **High scores** on the menu.
- Your journey is saved at every shot. Close the page and continue later, or choose
  **End journey** on the menu to sign your score.
- Once you have reached a room you can start from it, with a score of 0.

**Two players** is saved apart from the journey and has no score.

## Tests

From the repository root:

```powershell
npm install
npx playwright test Pool/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
