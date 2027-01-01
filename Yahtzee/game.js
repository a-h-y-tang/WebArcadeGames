// Twelve Baskets: the run under way, and everything that changes it.

/** In milliseconds. Tests set both to 0. */
const pace = {
    settle: 350,  // from one press to another that counts: a double press must not use up a roll
    result: 1100, // from the last row of a place to its result
};

/** n fair dice. Tests replace it to choose the throws. */
let rollDice = (n) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));

let run = null;     // the run under way; see newRun()
let result = null;  // how the last place ended, while that is on show; see finishPlace()
let notice = '';    // why the last press did nothing
let doubted = '';   // the row about to be given a 0, until it is pressed again
let paused = true;  // a menu is up
let pressedAt = -Infinity;
let resultTimer = 0;

const placeOf = ({ mode, place }) => (mode === 'card' ? CARD : PLACES[place - 1]);

const freshTurn = () => ({ dice: [], held: Array(DICE).fill(false), rolls: ROLLS });

/**
 * A run is plain JSON, and all there is to know about the play:
 *   id      names its line in the high scores, so that it has only one
 *   mode    'places' or 'card'
 *   place, score, tries   where it has got to (the full card leaves these alone)
 *   card    { row: points } for the rows written here
 *   dice    five faces, or none before the first roll of a turn
 *   held    for each die, whether the next roll leaves it alone
 *   rolls   how many are left in this turn
 */
function newRun(mode, place = 1) {
    result = null;
    run = { id: newId(), mode, place, score: 0, tries: TRIES, card: {}, ...freshTurn() };
    play();
    changed();
}

function changed() {
    notice = '';
    doubted = '';
    saveRun(run);
    render();
}

/** Says why a press did nothing. `doubt` is the row that a second press would write. */
function refuse(why, doubt = '') {
    notice = why;
    doubted = doubt; // or a warning that has gone could still be confirmed
    render();
    say(''); // the notice is the tip, which is read out with whatever is said
}

const canPlay = () => Boolean(run) && !result && !paused;
const isOpen = (r, key) => placeOf(r).rows.includes(key) && !(key in r.card);
const openRows = (r) => placeOf(r).rows.filter((key) => isOpen(r, key));
const canRoll = (r) => r.rolls > 0 && !r.held.every(Boolean);
const canHold = (r) => r.dice.length > 0 && r.rolls > 0;

/** True, and starts the wait again, unless the last press was a moment ago. */
function settled() {
    const now = performance.now();
    if (now - pressedAt < pace.settle) return false;
    pressedAt = now;
    return true;
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

/** Rolls every die that is not held. */
function roll() {
    if (!canPlay()) return;
    if (!canRoll(run)) {
        refuse(run.rolls ? 'All five dice are held. Let one go to roll it, or choose a row.' : 'No rolls left. Choose a row.');
        return;
    }
    if (!settled()) return;
    const thrown = rollDice(run.held.filter((h) => !h).length);
    let next = 0;
    run.dice = run.held.map((h, i) => (h ? run.dice[i] : thrown[next++]));
    run.rolls--;
    const tumbling = run.held.map((h) => !h);
    if (!run.rolls) run.held.fill(false); // there is nothing left to hold them for
    changed();
    showThrow(tumbling);
    say(`You rolled ${thrown.join(', ')}.`);
}

/** Holds a die, or lets it go. */
function toggle(i) {
    if (!canPlay() || !canHold(run)) return;
    run.held[i] = !run.held[i];
    changed();
}

/** Writes the dice in a row, which ends the turn. */
function write(key) {
    if (!canPlay() || !run.dice.length || !isOpen(run, key)) return;
    const points = scoreFor(key, run.dice);
    const { label } = ROWS.find((r) => r.key === key);
    if (!points && doubted !== key && openRows(run).some((k) => scoreFor(k, run.dice))) {
        pressedAt = performance.now();
        refuse(`That would write 0 in ${label}. Choose it again if you mean it.`, key);
        return;
    }
    if (!settled()) return;
    run.card[key] = points;
    say(`${points} in ${label}.`);
    if (!openRows(run).length) {
        finishPlace();
        return;
    }
    Object.assign(run, freshTurn());
    changed();
}

// ---------------------------------------------------------------------------
// The end of a place
// ---------------------------------------------------------------------------

/**
 * Moves the run on and saves it at once, so closing the page changes nothing,
 * then shows `result`. Its `shown` is the place as it ended, for the screen.
 */
function finishPlace() {
    const { mode, place } = run;
    const points = cardTotal(run.card);
    if (mode === 'card') {
        endRunWith({ kind: 'card', shown: run, points, value: points });
        return;
    }
    const won = points >= PLACES[place - 1].goal;
    const score = run.score + (won ? points : 0);
    const tries = run.tries - (won ? 0 : 1);
    const outcome = { kind: won ? 'won' : 'lost', shown: { ...run, score, tries }, points };
    if (won) reach(Math.min(place + 1, PLACES.length));
    if (!tries || (won && place === PLACES.length)) {
        endRunWith({ ...outcome, value: score });
        return;
    }
    run = { id: run.id, mode, place: place + (won ? 1 : 0), score, tries, card: {}, ...freshTurn() };
    result = outcome;
    changed();
    resultTimer = setTimeout(showResult, pace.result);
}

/** Ends the run. Its score is listed at once, under the last name used. */
function endRunWith(outcome) {
    const { id, mode, place } = outcome.shown;
    const listed = addScore(mode, { id, name: lastName(), value: outcome.value, place });
    result = { ...outcome, ended: true, listed };
    run = null;
    changed();
    if (outcome.kind === 'left') showResult();
    else resultTimer = setTimeout(showResult, pace.result);
}

/** "End run" on the menu. With nothing scored, or a card half written, there is nothing to list. */
function endRun() {
    if (!run) return;
    if (run.mode === 'places' && run.score > 0) {
        endRunWith({ kind: 'left', shown: run, value: run.score });
        return;
    }
    pickFrom(run);
    run = null;
    changed();
    showScreen('menu');
}
