# Dino Run

A side-scrolling run through creation, built with plain HTML5 canvas and
JavaScript — no build step, no dependencies. A little dinosaur sprints through
the twelve landscapes of Psalm 104, from *First Light* to *The Great Wide Sea*.
Jump the cacti, rocks and streams, duck under the birds, and keep running.

> "O LORD, how manifold are thy works! in wisdom hast thou made them all: the
> earth is full of thy riches." — Psalm 104:24

![Dino Run screenshot](screenshot.png)

## How to play

Open `index.html` in any modern browser, on a computer, tablet or phone.

| Keyboard / mouse | Touch | Action |
|---|---|---|
| Space / ↑ / W / click | Tap the picture, or **Jump** | Jump (Space also starts and resumes) |
| ↓ / S | Hold **Duck** | Duck; in mid-air, drop faster |
| P | **❚❚** | Pause / resume |

- You have **three lives**. A hit costs one and gives you a moment of safety.
  Clearing a stage gives one back.
- There are **twelve stages**, each faster than the last. The bar across the top
  shows how far through the stage you are.
- The furthest stage you reach is remembered, and you can start from any stage up
  to it. A run always starts with a score of 0.
- After the twelfth stage, **Keep Running** goes round again, faster.
- You can't double-jump, but a jump pressed just before landing still counts.
- Your score is the distance run. Your best is saved in the browser.

## Development

From the repository root:

```powershell
npm install
npx playwright install chromium
npx playwright test DinoRun/tests/
```

See [DESIGN.md](DESIGN.md) for how the code is structured and how the physics is
made deterministic for testing.
