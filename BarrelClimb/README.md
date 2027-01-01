# Barrel Climb

A watchman climbs twelve towers of the Bible to sound the trumpet at the top
(Ezekiel 33:3). The barrels of meal in the store have broken loose and come rolling
down the floors. Run, jump and climb past them.

![Barrel Climb screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer or a phone.

| Key | On a phone | Action |
|---|---|---|
| ← → or A D | ◀ ▶ | Run |
| ↑ ↓ or W S | ▲ ▼ | Climb a ladder |
| Space | Jump | Jump |
| P | ❚❚ | Pause |

- Reach the **trumpet** on the top floor to clear the tower.
- **Jump a barrel** for 100 points, paid when you land.
- The **bonus** starts at 5000 and runs down. The trumpet pays what is left. Once it
  is gone, barrels pay nothing either.
- Barrels turn round each time they come down a floor, and sometimes take a **ladder**.
  The lamp over the store flares just before one comes out.
- From the fourth tower on, some floors have **holes**. Jump them, or drop through:
  falling a floor does not hurt.
- A barrel costs one of your **3 lives** and sends you back to the foot of the tower.
- Later towers have faster barrels, closer together. Any tower you have reached can be
  chosen from the menu.

The top five scores are kept in the browser with your name. **High scores** on the menu
shows them.

## Development

From the repository root:

```
npm install
npx playwright install chromium
npx playwright test BarrelClimb/
```

See [DESIGN.md](DESIGN.md) for how it works.
