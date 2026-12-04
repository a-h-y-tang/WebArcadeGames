# Seven Letters

A delivery run down the Roman post road of Asia. You are John's courier, and the
seven letters of Revelation 2–3 have to reach Ephesus, Smyrna, Pergamum,
Thyatira, Sardis, Philadelphia and Laodicea.

> "Write on a scroll what you see and send it to the seven churches."
> — Revelation 1:11

## How to play

The road comes towards you and you move only across it. Houses and churches
line both sides; a church is the pale building with a cross on its gable and its
name over the door. Its **doorway glows** as it draws level with you — that is
the moment to throw.

A thrown scroll keeps the place on the road where it left your hand, so the
whole skill is in the timing: throw as the doorway comes alongside, not when you
first see it. Throwing at a house wastes the scroll. Run over a **basket** to
pick up more scrolls; a handcart, water jar, grain sack or market stall on the
road is a stumble, and you have three of them.

At the end of the road you are scored for the journey, with a larger blessing if
all seven letters went out. Each road after that runs faster.

| Action | Keyboard | On screen |
|---|---|---|
| Move along the road | **←** / **→** (or **A** / **D**) | ◀ / ▶ |
| Throw a scroll to the left | **Z** (or **Q**, **,**) | Throw ◀ |
| Throw a scroll to the right | **X** (or **E**, **.**) | Throw ▶ |
| Start, or carry on to the next road | **Space** / **Enter** | the button |
| Pause | **P** or **Esc** | — |

## Scoring

| | |
|---|---|
| A letter delivered | 100 |
| Finishing a road | 200 |
| All seven letters on one road | 500 |

Your best score is kept in the browser.

## Running it

Open `index.html` — there is no build step.

The Playwright suite lives in `tests/`:

```powershell
npx playwright test SevenLetters/tests/
```

`DESIGN.md` explains how the code is put together and which assumptions were
made along the way.
