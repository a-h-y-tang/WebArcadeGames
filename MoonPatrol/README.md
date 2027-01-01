# Wagons to Goshen

Joseph has sent wagons from Egypt to fetch his father (Genesis 45:19-28; 46:1-30). Drive
them up to Hebron with corn, and bring Jacob home to Goshen. The road runs on by itself:
leap the pits, break the rocks, and drive off the kites that dive at the bread.

![screenshot](screenshot.png)

This game used to be called Moon Patrol. The folder still is, so old links work.

## How to play

| Key | Phone | What it does |
|---|---|---|
| `Space`, `↑` or `W` | Leap | leaps |
| `F`, `↓` or `S` | Sling | throws one stone ahead and one straight up |
| `P` | ❚❚ | pauses; `R` then starts again from this road |

- A **pit** has to be leapt.
- A **rock** breaks with one stone (50 points), a **boulder** with two (150). You can leap
  them too.
- A **kite** hovers over the wagon and then dives. Sling while it is overhead (100 points).
- You have three wheels. A crash breaks one; finishing a road mends one.
- Every ten units of road are a point. A road with no crash pays 200, and each wheel left
  at Goshen pays 300.

There are twelve roads, each faster than the last. Any road you have reached can be chosen
on the menu.

The best five scores are kept in your browser. Sign yours when the journey ends, and look
at the list with **High scores** on the menu.

## Running the tests

From the repository root:

```powershell
npx playwright test MoonPatrol/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
