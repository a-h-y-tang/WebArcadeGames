# The Lion and the Bear

"Thy servant kept his father's sheep, and there came a lion, and a bear, and took
a lamb out of the flock: and I went out after him, and smote him, and delivered it
out of his mouth" (1 Samuel 17:34-35).

David keeps his flock through twelve nights, each named from Psalm 23. **Walk one
way and sling another**: the two are quite separate.

![The Lion and the Bear](screenshot.png)

(The folder is still called `DroidArena`, the game's earlier name, so that links
and best scores keep working.)

## How to play

Open `index.html` in any browser. There is nothing to build or install.

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Move | `W` `A` `S` `D` | Left thumb, anywhere on the left half |
| Sling | Arrow keys, or hold the mouse button and point | Right thumb, anywhere on the right half |
| Pause / resume | `P`, `Esc` or ❚❚ | ❚❚ |
| Choose a night | `←` `→` or ◀ ▶ | ◀ ▶ |
| Start | `Space`, `Enter` or Start | Start |

## Rules

- **Drive off every wolf, thief and lion** to end the night. From night 3, more
  packs follow the first.
- **Walk to a lamb** to bring it to safety: 1000 points, then 2000, up to 5000 for
  each one after it. Lambs still out when the field is clear are safe for 1000 each.
- **Stay clear of raiders and thrown stones.** You have three lives, and earn
  another every 25,000 points. The night carries on from where it was.
- **Rocks** stop everyone and every stone. **Pools** stop only those on foot.

| Raider | What it does | Points |
|---|---|---|
| **Wolf** | Runs straight at David, faster each night | 100 |
| **Thief** | Wanders and throws stones; the raised arm shows when | 200 |
| **Bear** | Too strong to drive off. Takes a lamb and makes for the edge of the field: four stones make it drop the lamb | 500 for the lamb |
| **Lion** | Nights 4, 8 and 12. Crouches, then springs along the dotted line. Takes many stones | 1500 |

Each night earns up to three stars: one for the night, one for losing no lamb and
one for losing no life. You can start from any night you have reached.
**The Long Watch** is the endless game, open from the start.

## Tests

From the repository root:

```
npx playwright test DroidArena/tests/
```

`DESIGN.md` explains how the code works.
