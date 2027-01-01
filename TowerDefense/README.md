# Tower Defense

> And planted it with the choicest vine, and built a tower in the midst of it.
> — Isaiah 5:2

Locusts, foxes, boars and bears are on the road to the harvest. Build watchtowers beside
the road to drive them off. There are twelve places to keep, from Bethlehem to the desert
where King Uzziah built his towers, each with its own road and its verse from the King
James Version.

Open `index.html` in any browser. There is no build step and no server.

![Tower Defense](screenshot.png)

## How to play

1. Choose a place. All twelve are open from the start, and the ones you have kept are ticked.
2. Build towers on the ground beside the road. Nothing can be built on the road itself, or
   on rock, trees or water.
3. Send the wave. The towers shoot by themselves, at the pest furthest along.
4. Spend the gold you earn on more towers, or on upgrading the ones you have, up to level 5.
5. Keep the harvest for twenty waves. Each pest that gets through takes sheaves with it, and
   when all twenty are gone the game is over.

The game saves itself between waves, so you can close it and go on another day.

| Tower | Cost | Reach | Good for |
|---|---|---|---|
| Arrow | 20g | 2.6 | quick shots at one pest |
| Stones | 45g | 2.2 | pests close together: a stone hits all of them |
| Well | 35g | 2.4 | wetting a pest, which slows it to under half speed |

| Pest | From | What to know |
|---|---|---|
| Locust | wave 1 | takes 1 sheaf |
| Fox | wave 3 | fast but weak, takes 1 |
| Boar | wave 6 | slow and strong, takes 2 |
| Bear | waves 5, 10, 15, and two on 20 | very strong, takes 5 |

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| `Space` | Start / Send Wave | start, send the next wave |
| `1` `2` `3` | the tower buttons | choose Arrow, Stones or Well |
| arrow keys, then `Enter` | click the map | build there, or upgrade the tower there |
| `F` | ▶ | double speed |
| `P` | ❚❚ | pause |
| `R` | Start again, on the pause screen | start again (it asks first) |

On a phone the first tap aims and a second tap, or the Build button, builds. It plays
upright or sideways, and on any size of window.

## Scoring

- Driving off a pest scores the gold it pays.
- Clearing a wave scores 20, and 5 more for each wave so far.
- Keeping a place scores 25 for each sheaf left, and 250 for each place down the list from
  the first.

The five best scores are kept in your browser with the names you give them. See them with
**High scores** on the menu.

## Development

[DESIGN.md](DESIGN.md) explains how the code works. To run the tests, from the repo root:

```
npx playwright test TowerDefense/tests/
```
