# Founded upon a Rock

> He is like a man which built an house, and digged deep, and laid the foundation on a
> rock.
> — Luke 6:48

A wise man is building his house, and the moles are in the ground beneath it. Dig down,
clear them out, and the house goes up a little more. There are twelve grounds, each with
a verse about the rock from the King James Version.

Open `index.html` in any browser. There is no build step and no server.

![Founded upon a Rock](screenshot.png)

## How to play

- **Dig** through the earth. Every step leaves a tunnel, and the moles use it too.
- **Puff** at a mole with the bellows. They blow straight ahead, up to three cells along
  open tunnel. Four puffs float it away. Stop too soon and it shrinks and comes on.
- **Dig under a rock** and it shakes for half a second, then falls. It bowls over every
  mole below it, and you too if you are there.
- A mole that is shut in will wait a while, then push through the earth towards you.
- You have three lives. A mole or a rock costs one. Another comes with grounds 5 and 9,
  up to five.

## Controls

| Key | Touch or mouse | Action |
|---|---|---|
| Arrows or `W` `A` `S` `D` | the arrow buttons, or drag on the ground and hold | dig |
| `Space`, held or tapped | Puff, or a tap or click on the ground | bellows |
| `Space` | Start | start, go on |
| `P` | ❚❚ | pause |

It plays on a phone, upright or sideways, and on any size of window.

## Scoring

| | Points |
|---|---|
| A mole floated away | 200 |
| A mole bowled over by a rock | 350 |
| A ground cleared | 100 times its number |
| Each life left when the house is finished | 500 |

Any ground you have reached can be started from the menu.

The best five scores are kept in the browser with the names you give them. Open them
with **High scores** on the menu.

## Tests

```powershell
npx playwright test DigDug/tests/
```

[DESIGN.md](DESIGN.md) explains how it works.
