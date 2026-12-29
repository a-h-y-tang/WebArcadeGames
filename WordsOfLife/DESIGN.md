# Words of Life: design

## Concept

A typing game that leaves you with a verse. The words of the verse fall in order,
and each one caught fills its gap in the text below the field.

Before this, words fell at random from one list until the player lost. The typing
rules are the same. The verses, paces, letting go of a word, bonuses, menus and
high scores are new. The `wordblaster-` storage keys keep the game's first name, so
saved best scores still count.

## Files

| File | What it holds |
|---|---|
| `verses.js` | the twelve verses, and which of their words fall |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dtMs)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, the verse, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls functions in `draw.js` and `ui.js`, but only once a game starts.

## Mechanics

**What falls.** Words of three letters or more, except *the* and *and*. They are
typed in small letters without punctuation. `at` is a word's place in the verse, so
a word that comes twice fills the right gap.

**Taking hold.** A letter takes hold of the lowest word that begins with it. After
that only this word gets letters, until it is caught, dropped or let go.

**Pace.** Each pace gives two figures for the first verse and the last, with even
steps between: the letters a second a player must type to keep up, and the seconds
a word takes to fall. The gap before the next word depends on how long the last one
is. An empty field gets its next word at once, so fast typists never wait.

**Places.** All words in a verse fall at one speed, so words that start clear of
each other stay clear. `findX` sees to the start.

**Dropped words** go back to the front of the queue. A verse can always be finished,
and no word pays twice.

**States.** `idle`, `running`, `paused`, `cleared` (the card between verses) and
`over`, with `won` after the twelfth.

**When play stops** the player is probably mid-word. Keys are ignored until half a
second passes without one, or 2.5 seconds in all.

**During a pause** the words are hidden, so that it gives no time to read ahead.

## Screen

`fitField()` gives the field the room left by the figures, the verse and the touch
keyboard. The field's size in units then follows its shape, so letters never get
smaller than 18 pixels. When the screen turns, words keep their place in proportion.

The touch keyboard is the shared keypad, laid out as three rows by `style.css`. On a
phone held sideways the figures and the verse go beside the field.

## Saves

| Key | Value |
|---|---|
| `wordblaster-best` | best score, from before the list existed |
| `wordblaster-scores` | the top five: `[{ name, score, verse }]` |
| `wordblaster-reached` | how many verses are open |
| `wordblaster-name` | the last name used |
| `wordblaster-pace` | the last pace chosen |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`words-of-life.spec.js` has the original rules, `verses.spec.js` everything new, and
`words-of-life.touch.spec.js` the phone. Tests turn `autoStep` off and call `step()`
themselves.

`typeVerse` in `helpers.js` types a verse at a set speed, with pauses and wrong
letters. Every verse must be finished at every pace with three seeds, at least two
of them within three lives.

## Bugs fixed

- A letter typed as the last life went started a new game before the result showed.
- Coming back to a hidden tab dropped every word at once.
- Words could fall on top of each other.
- Taking hold of the wrong word left no way out but to type it.
- Browser shortcuts such as Ctrl+R, and keys held down, counted as typing.
- The first word took two seconds to come.
- On a phone the keyboard took half the screen, was not in the usual order, and
  covered the hint and the verse.
- The game did not pause when the window lost focus, and did not start when the
  browser blocked storage.

## Assumptions

1. **Verses are from the King James Version,** which can be quoted freely. They were
   checked against a public domain copy. John 14:6 leaves out "Jesus saith unto
   him".
2. **They go from short to long,** not in Bible order, so that the game gets harder
   evenly.
3. **A pace is chosen for a whole game.** Typing speeds differ too much between
   people for one to suit everybody.
4. **All paces share one list of scores.** The bonuses make up for the difference.
5. **Starting from a later verse is allowed to reach the high scores.** It means
   fewer verses to score in, so it is no advantage.
6. **A game over offers the same verse again** with the score back at zero.
7. **Any letter starts a game from the menu,** as before, but nowhere else.
