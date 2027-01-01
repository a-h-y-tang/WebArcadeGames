# Boar out of the Wood

> The boar out of the wood doth waste it, and the wild beast of the field doth devour it.
> Return, we beseech thee, O God of hosts: look down from heaven, and behold, and visit
> this vine. (Psalm 80:13-14)

A vine grows at the foot of the field with a hedge round it. Boars come out of the wood,
tossing clods of earth wherever they go. Sling stones at them until the last has run back.
There are twelve vineyards to keep, from Isaiah's very fruitful hill to Jerusalem.

The verses are from the Bible; the clods are made up for the game.

![Boar out of the Wood](screenshot.png)

## How to play

Open `index.html` in any browser. There is no build step and no server.

| To | Keys | Touch |
|---|---|---|
| Walk | `←` `↑` `↓` `→` or `W` `A` `S` `D` | ◀ ▲ ▼ ▶ |
| Sling a stone | `Space` | Sling |
| Pause | `P` or `Esc` | ❚❚ |

- **One stone at a time.** You can sling again when it has hit something or left the field.
  Hold the key to sling again and again. A stone flies the way you face.
- **Hedge** breaks when a stone or a clod hits it. **Stone walls** never do.
- **Nothing must hit the vine.** A clod ends the game at once, and so does your own stone.
- **A clod that hits you costs a life.** You are back in a second, and sheltered for two
  more while the pale ring is round you.

Every boar tosses the way it faces, so come at it from the side.

## Scoring

| | Points |
|---|---|
| Each boar driven off | 100 × the number of the field |
| Each piece of hedge still standing when the field is clear | 20 |
| Each life left after the last field | 500 |

You have three lives, and gain one after the fourth and the eighth field.

The best five scores are kept in the browser with the names you give them. Find them under
**High scores** on the menu. A game left halfway can be continued from the start of its
field, and you can start from any field you have reached, with the score at zero.

## Tests

From the repository root:

```powershell
npx playwright test TankBattle/tests/
```

[DESIGN.md](DESIGN.md) explains how it works. The folder keeps the game's old name.
