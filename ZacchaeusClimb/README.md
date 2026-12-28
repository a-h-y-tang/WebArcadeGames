# Zacchaeus Climb

*"He wanted to see who Jesus was, but because he was short he could not see over
the crowd. So he ran ahead and climbed a sycamore-fig tree to see him."*
Luke 19:3-4

Zacchaeus bounces from branch to branch by himself; you steer. Climb the twelve
boughs of the sycamore-fig, resting on a lookout at the end of each, until he can
see the road.

![Zacchaeus Climb](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to build.

| Action | Keyboard or mouse | Phone or tablet |
|---|---|---|
| Steer | **←** **→** or **A** **D**, or hold the mouse on a side of the tree | ◀ ▶, or hold a side of the tree |
| Start, go on | **Space**, **Enter** or the button (an arrow key also starts from the menu) | The button |
| Pause | **P** (leaving the window also pauses) | ❚❚ |

### Branches

| Branch | What it does |
|---|---|
| Green leaves | Bounces him |
| Pale leaves, with arrows | The same, but sways from side to side |
| Curled shoot under the leaves | Throws him twice as high |
| Brown and cracked | Bounces him once, then breaks. It grows back if he lands lower down |
| Bare grey twig | Snaps at once: no bounce |

Going off one side of the tree brings him back on the other. On some boughs the
wind blows in gusts, first one way and then the other.

### Lives and points

- He has three lives. After a fall the lowest branch in view catches him. Each
  lookout gives one life back.
- 1 point for each pixel climbed, 50 for a fig, and 500 for each life left at the
  top of the tree.
- The five best scores are kept in your browser, with the name you sign, even if you
  leave before the climb ends. See them
  with **High scores** on the menu.
- Once you have reached a bough you can start from it, with a score of 0.

## Tests

From the repository root:

```powershell
npm install
npx playwright test ZacchaeusClimb/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
