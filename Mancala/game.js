// Seedtime and Harvest: a journey through the fields, and what is moving.
//
// The rules are settled the moment a furrow is chosen: `journey` always holds the
// true position, and is what gets saved. `shown` is what the player can see, and
// catches up with it as the queue of phases in `motion` is played through step().

const WIN_POINTS = 100;    // for winning a field
const FIELD_POINTS = 20;   // more for each field before it
const SEED_POINTS = 10;    // for each seed ahead
const HELP_COST = 20;      // for each hint or undo
const LEAST_WIN = 20;      // whatever the help cost
const TRY_POINTS = 200;    // for each try left at the end
const HINT_DEPTH = 7;

const THINK = 0.6;         // seconds before the neighbour sows
const RESULT_WAIT = 0.9;   // and before the result covers the board

let random = Math.random;  // the tests may replace it

let journey = null;        // { field, score, tries, helps, phase, turn, board }
let shown = newBoard(FIELDS[0].furrows);
let motion = [];           // phases still to play, the first one under way
let elapsed = 0;           // seconds into that phase, or since the last one ended
let history = [];          // the boards before each of your sowings in this field
let hinted = -1;           // the furrow a hint has named
let lastSown = -1;         // the neighbour's last furrow
let afterward = '';        // what to say when the seed comes to rest
let earned = 0;            // what the last field paid
let place = -1;            // where the finished journey came in the top five

const field = () => FIELDS[(journey ? journey.field : 1) - 1];
const isOver = () => journey.tries === 0 || (journey.phase === 'won' && journey.field === FIELDS.length);
const inPlay = () => !!journey && journey.phase === 'play';
const yourTurn = () => inPlay() && journey.turn === 1 && !motion.length && !cardOpen();
const canUndo = () => yourTurn() && history.length > 0;

function startJourney(from) {
    if (journey && !isOver()) addScore(journey.score, journey.field); // the one this replaces
    journey = { field: from, score: 0, tries: START_TRIES };
    openField();
}

/** Lays out the field the journey has come to. */
function openField() {
    Object.assign(journey, { helps: 0, phase: 'play', turn: field().first, board: newBoard(field().furrows) });
    freshBoard();
    saveJourney(journey);
    hideCard();
    say(journey.turn === 1 ? 'Your turn. Choose a furrow to sow.' : 'Your neighbour sows first.');
}

/** Shows the true position at once, with nothing moving and nothing remembered. */
function freshBoard() {
    shown = journey.board.slice();
    motion = [];
    elapsed = 0;
    history = [];
    hinted = -1;
    lastSown = -1;
    place = -1;
    refresh();
}

/** On from a finished field: the next one if it was won, or else the same again. */
function nextField() {
    if (journey.phase === 'won') journey.field++;
    openField();
}

/** You sow a furrow, 0 to 5. */
function sow(pit) {
    if (!yourTurn()) return false;
    if (!journey.board[pit]) {
        say('That furrow is empty. Choose one with seed in it.');
        return false;
    }
    history.push(journey.board);
    lastSown = -1;
    move(pit);
    return true;
}

function neighbourSows() {
    const pit = chooseMove(journey.board, 2, field(), random);
    lastSown = pit;
    move(pit);
}

function move(pit) {
    const who = journey.turn;
    const before = journey.board;
    const result = sowPit(before, pit, who);
    journey.board = result.board;
    journey.turn = result.next;
    hinted = -1;
    if (result.over) settleField();
    afterward = describe(result, who, before[pit]);
    say(who === 1 ? `Sowing ${seeds(before[pit])}…` : `Your neighbour sows ${seeds(before[pit])}…`);
    saveJourney(isOver() ? null : journey);
    animate(pit, who, result);
    refresh();
}

const seeds = (n) => (n === 1 ? '1 seed' : `${n} seeds`);

/** What came of sowing `count` seeds. */
function describe({ again, reaped, over }, who, count) {
    if (over) return 'The field is done.';
    if (who === 1) {
        if (again) return 'The last seed fell in your barn. Sow again!';
        return `${reaped ? `You reaped ${seeds(reaped)}! ` : ''}Your neighbour is thinking…`;
    }
    if (again) return 'Your neighbour’s last seed fell in their barn, so they sow again…';
    return `Your neighbour ${reaped ? `reaped ${seeds(reaped)}` : `sowed ${seeds(count)}`}. Your turn.`;
}

/** Settles a finished field at once, so that closing the page can neither lose nor repeat it. */
function settleField() {
    const { board } = journey;
    const winner = leader(board);
    journey.phase = ['tied', 'won', 'lost'][winner];
    earned = 0;
    if (winner === 1) {
        const lead = board[YOUR_BARN] - board[THEIR_BARN];
        const full = WIN_POINTS + FIELD_POINTS * (journey.field - 1) + SEED_POINTS * lead;
        earned = Math.max(LEAST_WIN, full - HELP_COST * journey.helps);
        if (journey.field === FIELDS.length) earned += TRY_POINTS * journey.tries;
        else if (journey.field >= loadReached()) store.set(REACHED_KEY, journey.field + 1);
    } else if (winner === 2) {
        journey.tries--;
    }
    journey.score += earned;
    if (isOver()) place = addScore(journey.score, journey.field);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function takeHint() {
    if (!yourTurn()) return;
    if (hinted < 0) { // asking twice is free
        hinted = bestMove(journey.board, 1, HINT_DEPTH);
        journey.helps++;
        saveJourney(journey);
    }
    say(`Try furrow ${hinted + 1}.`);
    refresh();
}

function undo() {
    if (!canUndo()) return;
    journey.board = history.pop();
    journey.helps++;
    shown = journey.board.slice();
    hinted = -1;
    lastSown = -1;
    saveJourney(journey);
    say('Your last sowing is undone. Your turn.');
    refresh();
}

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------

/**
 * Queues what the player sees of a sowing. A phase is
 *   { time, lift, flights: [{ from, to, seeds }], land: [[place, seeds]] }
 * where `lift` lists furrows emptied as it starts, and `land` adds as it ends.
 */
function animate(pit, who, result) {
    const { path, last, reaped, over, swept } = result;
    const time = Math.min(0.2, 2 / path.length);
    motion = path.map((to, n) => ({
        time,
        lift: n ? [] : [pit],
        flights: [{ from: n ? path[n - 1] : pit, to, seeds: path.length - n }],
        land: [[to, 1]],
    }));
    const barn = barnOf(who);
    if (reaped) {
        motion.push({
            time: 0.55,
            lift: [last, opposite(last)],
            flights: [{ from: last, to: barn, seeds: 1 }, { from: opposite(last), to: barn, seeds: reaped - 1 }],
            land: [[barn, reaped]],
        });
    }
    if (over && swept.some((n) => n)) {
        const flights = [];
        swept.forEach((n, i) => { if (n) flights.push({ from: i, to: barnOf(isOwn(1, i) ? 1 : 2), seeds: n }); });
        motion.push({ time: 0.8, lift: flights.map((f) => f.from), flights, land: flights.map((f) => [f.to, f.seeds]) });
    }
    elapsed = 0;
    if (stillness()) settle();
    else startPhase(motion[0]);
}

function startPhase(phase) {
    phase.started = true;
    for (const i of phase.lift) shown[i] = 0;
}

function endPhase(phase) {
    if (!phase.started) startPhase(phase);
    for (const [i, n] of phase.land) shown[i] += n;
}

/** Everything comes to rest at once. */
function settle() {
    motion = [];
    shown = journey.board.slice();
    elapsed = 0;
    if (afterward) say(afterward);
    afterward = '';
    refresh();
}

/** Moves the game on by `dt` seconds. Nothing moves behind a card. */
function step(dt) {
    if (!journey || cardOpen()) return;
    elapsed += dt;
    if (motion.length) {
        while (motion.length && elapsed >= motion[0].time) {
            elapsed -= motion[0].time;
            endPhase(motion.shift());
            if (motion.length) startPhase(motion[0]);
        }
        if (!motion.length) settle();
        repaint();
    } else if (journey.phase !== 'play') {
        if (elapsed >= RESULT_WAIT) showCard('result');
    } else if (journey.turn === 2 && elapsed >= THINK) {
        neighbourSows();
    }
}
