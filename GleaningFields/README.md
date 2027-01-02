# Gleaning Fields

*"Let her glean even among the sheaves, and reproach her not."* Ruth 2:15

Help Ruth gather the barley in the field of Boaz, and keep clear of the little foxes
in the hedgerows. Twelve fields follow the story from the first sheaves to the wheat
harvest.

![Gleaning Fields](screenshot.png)

## How to play

Open `index.html` in a browser. There is nothing to build.

| Action | Keyboard | Phone or tablet |
|---|---|---|
| Walk | **← ↑ ↓ →** or **W A S D** | Swipe, or the arrows |
| Start, go on | **Space**, **Enter** or the button (an arrow key also starts from the menu) | The button |
| Pause | **P** (leaving the window also pauses) | ❚❚ |

Choose a turn early and she takes it at the next opening.

### In the field

| | |
|---|---|
| Barley | 10 points. Gather it all to clear the field |
| Lamp | 50 points. The foxes turn grey and run from you; touch them to send them home for 200, 400, 800 and 1600 |
| Handful of purpose | Let fall by the reapers twice in each field, for nine seconds. 100 points times the number of the field |
| Water jar | 50 points, and you are quicker for five seconds |
| Gap in the hedge | Leads to the other side |

### The foxes

| Fox | What it does |
|---|---|
| Orange | Comes straight for you |
| Dark red | Runs to where you are going |
| Sand | Comes for you, but loses heart close by |
| Brown | Wanders |

A fox costs one of your three lives. You get one more at 10,000 points, and 1000
points for each life left at the end of the harvest.

The five best scores are kept in your browser with the name you sign. See them with
**High scores** on the menu. Once you have reached a field you can start from it, with
a score of 0.

## Tests

From the repository root:

```powershell
npm install
npx playwright test GleaningFields/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
