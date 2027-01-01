// Handfuls of Purpose: the run under way, and everything that changes it.

const FREE = 0, PICKED = 1, KEPT = 2;
const DAY_LEFT = 200; // points for each day left over in a field

/** In milliseconds. Tests set both to 0. */
const pace = {
    settle: 700, // after an empty throw, before "Next day" answers: a double press must not skip it
    result: 900, // from the last throw or load of a field to its result
};

/** n fair dice. Tests replace it to choose the throws. */
let rollDice = (n) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));

let run = null;     // the run under way; see newRun()
let result = null;  // how the last field ended, while that is on show; see finishField()
let notice = '';    // why the last press did nothing
let paused = true;  // a menu is up
let thrownAt = 0;
let resultTimer = 0;

const placeOf = ({ mode, field }) => (mode === 'race' ? RACE : FIELDS[field - 1]);

const freshDay = () => ({ load: 0, lost: 0, dice: [], marks: [], phase: 'roll' });

/**
 * A run is plain JSON, and all there is to know about the play:
 *   mode    'fields' or 'race'
 *   field, score, tries   where it has got to (the race leaves these alone)
 *   day, home             days begun, and points carried home, in this field
 *   load    points from dice kept today; `lost` is what an empty throw took
 *   dice, marks           six faces, and FREE, PICKED or KEPT for each
 *   phase   'roll' (a day not begun), 'choose' or 'empty'
 */
function newRun(mode, field = 1) {
    result = null;
    run = { mode, field, score: 0, tries: TRIES, day: 1, home: 0, ...freshDay() };
    play();
    changed();
}

function changed() {
    notice = '';
    saveRun(run);
    render();
}

const canPlay = () => Boolean(run) && !result && !paused;

// ---------------------------------------------------------------------------
// What the dice say
// ---------------------------------------------------------------------------

const facesMarked = (r, mark) => r.dice.filter((_, i) => r.marks[i] === mark);

/** The picked dice: their score, and whether every one of them counts. */
const picked = (r) => scoreDice(facesMarked(r, PICKED));

/** Today's load with the picked dice, if they are a fair pick. */
const loadWith = (r) => r.load + (picked(r).allUsed ? picked(r).score : 0);

/** How many dice the next roll would throw. */
function diceToRoll(r) {
    if (r.phase !== 'choose') return DICE;
    return facesMarked(r, FREE).length || DICE;
}

/** For each of the six dice, whether it can be picked now. */
function pickable(r) {
    if (r.phase !== 'choose') return r.dice.map(() => false);
    const scores = scorers(r.dice.filter((_, i) => r.marks[i] !== KEPT));
    let next = 0;
    return r.marks.map((m) => m !== KEPT && scores[next++]);
}

const canRoll = (r) => r.phase !== 'choose' || picked(r).allUsed;

/**
 * A load may go home if it is the least worth carrying here, or finishes the
 * field. On the last day only finishing will do: anything else would lose.
 */
function canCarry(r) {
    const { goal, days, least } = placeOf(r);
    return r.phase === 'choose' && picked(r).allUsed
        && (r.home + loadWith(r) >= goal || (r.day < days && loadWith(r) >= least));
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

/** Picks a die, or puts it back. */
function toggle(i) {
    if (!canPlay() || run.phase !== 'choose' || !(i in run.dice) || run.marks[i] === KEPT) return;
    if (!pickable(run)[i]) {
        notice = `A ${run.dice[i]} scores only with three ${run.dice[i]}s or more, or when all six dice count.`;
        render();
        say('');
        return;
    }
    run.marks[i] = run.marks[i] === PICKED ? FREE : PICKED;
    changed();
}

/** Picks every die that can score, or puts them all back if they are picked already. */
function pickAll() {
    if (!canPlay() || run.phase !== 'choose') return;
    const can = pickable(run);
    const mark = can.every((c, i) => !c || run.marks[i] === PICKED) ? FREE : PICKED;
    run.marks = run.marks.map((m, i) => (can[i] ? mark : m));
    changed();
}

/** The main button: rolls, or goes on to the next day after an empty throw. */
function roll() {
    if (!canPlay() || !canRoll(run)) return;
    if (run.phase === 'empty') {
        if (performance.now() - thrownAt >= pace.settle) endDay();
        return;
    }
    run.load = loadWith(run);
    run.marks = run.marks.map((m) => (m === PICKED ? KEPT : m));
    if (!run.marks.includes(FREE)) run.marks = Array(DICE).fill(FREE); // a new day, or all six counted

    const thrown = rollDice(run.marks.filter((m) => m === FREE).length);
    let next = 0;
    run.dice = run.marks.map((m, i) => (m === FREE ? thrown[next++] : run.dice[i]));
    thrownAt = performance.now();
    if (hasScore(thrown)) {
        run.phase = 'choose';
    } else {
        Object.assign(run, { phase: 'empty', lost: run.load, load: 0 });
    }
    changed();
    showThrow();
    say(`You rolled ${thrown.join(', ')}.`);
}

/** Takes the day's load home. */
function carry() {
    if (!canPlay() || !canCarry(run)) return;
    run.home += loadWith(run);
    say(`${loadWith(run)} points carried home.`);
    if (run.home >= placeOf(run).goal) finishField(true);
    else endDay();
}

function endDay() {
    if (run.day >= placeOf(run).days) {
        finishField(false);
        return;
    }
    Object.assign(run, { day: run.day + 1, ...freshDay() });
    changed();
}

// ---------------------------------------------------------------------------
// The end of a field
// ---------------------------------------------------------------------------

/**
 * Moves the run on and saves it at once, so closing the page changes nothing,
 * then shows `result`. Its `shown` is the field as it ended, for the screen.
 */
function finishField(won) {
    const shown = { ...run, load: 0, marks: run.marks.map((m) => (m === PICKED ? KEPT : m)) };
    const { mode, field, day, home } = run;
    if (mode === 'race') {
        endRunWith({ kind: 'race', shown, value: day });
        return;
    }
    const points = won ? home + DAY_LEFT * (FIELDS[field - 1].days - day) : 0;
    const score = run.score + points;
    const tries = run.tries - (won ? 0 : 1);
    shown.score = score;
    shown.tries = tries;
    const outcome = { kind: won ? 'won' : 'lost', shown, points };
    if (won) reach(Math.min(field + 1, FIELDS.length));
    if (!tries || (won && field === FIELDS.length)) {
        endRunWith({ ...outcome, value: score });
        return;
    }
    run = { ...run, field: field + (won ? 1 : 0), score, tries, day: 1, home: 0, ...freshDay() };
    result = outcome;
    changed();
    resultTimer = setTimeout(showResult, pace.result);
}

/** Ends the run. Its score is listed at once, under the last name used. */
function endRunWith(outcome) {
    const { mode, field } = outcome.shown;
    result = { ...outcome, ended: true, id: addScore(mode, lastName(), outcome.value, field) };
    run = null;
    changed();
    if (outcome.kind === 'left') showResult();
    else resultTimer = setTimeout(showResult, pace.result);
}

/** "End run" on the menu. With nothing scored, or in a race, there is nothing to list. */
function endRun() {
    if (!run) return;
    if (run.mode === 'fields' && run.score > 0) {
        endRunWith({ kind: 'left', shown: run, value: run.score });
        return;
    }
    pick = Math.min(run.field, loadReached());
    run = null;
    changed();
    showScreen('menu');
}
