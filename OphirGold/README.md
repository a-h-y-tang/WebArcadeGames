# Ophir Gold

Gather the gold for Solomon's temple from twelve mines of the Bible, and climb out at
the top, while the rock badgers that live in the crags (Proverbs 30:26) scamper after
you.

*"And they came to Ophir, and fetched from thence gold, and brought it to king
Solomon."* (1 Kings 9:28)

![Ophir Gold screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer or a phone.

| Key | On a phone | Action |
|---|---|---|
| ← → or A D | ◀ ▶ | Run, or move along a rope |
| ↑ ↓ or W S | ▲ ▼ | Climb a ladder; down also lets go of a rope |
| Z or , | Dig ◀ | Dig down-left |
| X or . | Dig ▶ | Dig down-right |
| P | ❚❚ | Pause |

- You cannot jump or fight. You can **dig** a hole in the brick beside your feet: a
  way down, and a trap for a badger. Grey stone cannot be dug.
- A badger in a hole is stuck for three seconds, and you can **run over it**. Then
  it climbs out. If the brick closes while it is still inside, it scrambles away and comes back where it started.
- The brick closes after five seconds. If you are still in it, you lose a life.
- Take the last gold and ladders light up at the top. Reach the top row to clear the
  mine.
- A lost life starts the mine again, gold and all. You have **3 lives**.
- Some gold lies in sealed rooms or under the floor. Dig for it.
- Any mine you have reached can be chosen from the menu.

| Points | |
|---|---|
| Gold | 250 |
| Badger sent scrambling | 75, once for each badger in a mine |
| Mine cleared | 1500 |
| Quick work | 10 for each second under two minutes |

The top five scores are kept in the browser with your name. **High scores** on the menu
shows them.

## Tips

- Badgers are a little slower than you, and take the shortest way. Lead them on to a
  hole you have already dug: one that falls in at once has time to climb out.
- A rope catches you as you fall. Hold down to drop past it.
- A sealed room is a good place to rest: badgers cannot follow you in.

## Development

From the repository root:

```
npm install
npx playwright install chromium
npx playwright test OphirGold/
```

See [DESIGN.md](DESIGN.md) for how it works.
