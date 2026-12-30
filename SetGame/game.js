// Blue, Purple and Scarlet: the journey over twelve works, and its score.

const PAY = { trio: 100, quick: 100, run: 10, longRun: 50, order: 50, hint: 30, work: 200, thread: 50 };
const QUICK_MS = 60000; // how long the quick pay takes to run out
const FIRST_THREADS = 3;
const MOST_THREADS = 5;

let state = 'menu';    // menu, playing, finished (between works) or over
let won = false;       // the journey ended on the last work
let underway = false;  // there is a journey to go on with
let picked = [];       // the slots picked so far
let message = '';      // what just happened
let flash = null;      // slots to draw attention to once: { kind, slots }
let paid = null;       // what the work just finished paid, once it is

/**
 * The work in hand, just as it is saved:
 * level, before (the score when it was begun), earned (since then), threads, run,
 * elapsed (ms spent on this trio), hints (pieces lit) and target (the trio they
 * belong to), pin (the marked slot), order ({ feature, same }), cloth (the trios
 * taken) and table.
 */
let game = null;

const workNow = () => WORKS[game.level - 1];
const score = () => game.before + game.earned + (paid ? paid.total : 0);

const quickPay = () => (game.hints ? 0 : Math.max(0, Math.round(PAY.quick * (1 - game.elapsed / QUICK_MS))));
const runPay = (run) => Math.min(PAY.longRun, PAY.run * (run - 1));

/** The most that any trio, and any work, can pay. */
const MOST_FOR_TRIO = PAY.trio + PAY.quick + PAY.longRun + PAY.order;
const mostPaid = (level) => WORKS[level - 1].goal * MOST_FOR_TRIO + PAY.work + MOST_THREADS * PAY.thread;

// ---------------------------------------------------------------------------
// Trios that will do
// ---------------------------------------------------------------------------

/** The trios on the table that would be taken now. */
const goodTrios = () => triosIn(game.table).filter((slots) => game.pin === null || slots.includes(game.pin));

const fitsOrder = ({ feature, same }, ids) => (new Set(ids.map((id) => digit(id, feature))).size === 1) === same;

/** Whether three slots are the kind of trio asked for, if one is. */
const isAsked = (slots) => Boolean(game.order) && fitsOrder(game.order, slots.map((slot) => game.table[slot]));

/** The kind of trio that is hardest to find on the table, of those that are there. */
function chooseOrder() {
    const trios = goodTrios().map((slots) => slots.map((slot) => game.table[slot]));
    const kinds = FEATURES
        .flatMap((feature) => [{ feature, same: true }, { feature, same: false }])
        .map((order) => ({ order, there: trios.filter((ids) => fitsOrder(order, ids)).length }))
        .filter(({ there }) => there);
    const fewest = Math.min(...kinds.map(({ there }) => there));
    return pickFrom(kinds.filter(({ there }) => there === fewest)).order;
}

/** Sets up the search for the next trio on a table just dealt. */
function askNext() {
    const { twist } = workNow();
    Object.assign(game, { elapsed: 0, hints: 0, target: null, pin: null, order: null });
    if (twist === 'pin') game.pin = pickFrom(pickFrom(goodTrios()));
    if (twist === 'order') game.order = chooseOrder();
    picked = [];
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function openWork(level, before = 0, threads = FIRST_THREADS, run = 0) {
    const work = WORKS[level - 1];
    game = { level, before, earned: 0, threads, run, cloth: [], table: dealTable(work, Array(work.size).fill(null), []) };
    won = false;
    paid = null;
    message = '';
    flash = null;
    askNext();
}

const saveJourney = () => save(JOURNEY_KEY, underway ? game : null);

/** Whether a table and what is asked of it could have come from this game. */
function isFairTable(saved, work) {
    const { table, pin, order, hints, target } = saved;
    const isSlot = (n) => isCount(n) && n < work.size;
    const cards = cardsOf(work);
    if (!Array.isArray(table) || table.length !== work.size || new Set(table).size !== work.size) return false;
    if (!table.every((id) => cards.includes(id))) return false;

    if (work.twist === 'pin' ? !isSlot(pin) : pin !== null) return false;
    const trios = triosIn(table).filter((slots) => pin === null || slots.includes(pin));
    if (!trios.length) return false;

    if (work.twist === 'order' ? !(order && FEATURES.includes(order.feature) && typeof order.same === 'boolean') : order !== null) return false;
    if (!isCount(hints) || hints > 3) return false;
    if (!hints) return target === null;
    return Array.isArray(target) && target.length === 3 && trios.some((slots) => slots.every((slot) => target.includes(slot)));
}

/** Whether a save is one this game could have made. */
function isSound(saved) {
    if (!saved || !isLevel(saved.level) || saved.level > loadReached()) return false;
    const work = WORKS[saved.level - 1];
    let most = 0;
    for (let n = 1; n < saved.level; n++) most += mostPaid(n);
    if (!isCount(saved.before) || saved.before > most || !isCount(saved.run)) return false;
    if (!isCount(saved.threads) || saved.threads < 1 || saved.threads > MOST_THREADS) return false;
    if (saved.table === undefined) return true; // a work not yet dealt
    const { cloth, earned, elapsed } = saved;
    if (!Array.isArray(cloth) || cloth.length >= work.goal) return false;
    const cards = cardsOf(work);
    if (!cloth.every((ids) => Array.isArray(ids) && ids.length === 3 && ids.every((id) => cards.includes(id)) && isTrio(...ids))) return false;
    if (!isCount(earned) || earned > cloth.length * MOST_FOR_TRIO) return false;
    return Number.isFinite(elapsed) && elapsed >= 0 && isFairTable(saved, work);
}

/** Takes up the saved journey, if there is a sound one. */
function restoreJourney() {
    const saved = load(JOURNEY_KEY);
    underway = isSound(saved);
    if (!underway) return openWork(1);
    openWork(saved.level, saved.before, saved.threads, saved.run);
    if (saved.table) for (const key of Object.keys(game)) game[key] = saved[key];
}

function startJourney(level = 1) {
    openWork(level);
    underway = true;
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    saveJourney();
    showBoard();
}

function finishWork() {
    const { level, threads, run } = game;
    paid = { threads: threads * PAY.thread };
    paid.total = PAY.work + paid.threads;
    addTop(level, game.earned + paid.total);
    if (level === WORKS.length) {
        won = true;
        return endJourney();
    }
    // The next work is what is saved, so leaving the page here loses nothing.
    save(JOURNEY_KEY, { level: level + 1, before: score(), threads: Math.min(MOST_THREADS, threads + 1), run });
    state = 'finished';
    showScreen('finished');
}

function nextWork() {
    restoreJourney();
    if (underway) resumeJourney();
    else goHome();
}

function endJourney() {
    underway = false;
    saveJourney();
    state = 'over';
    showScreen('over');
}

// ---------------------------------------------------------------------------
// What the player does
// ---------------------------------------------------------------------------

/** Picks a piece, or puts it back. The third is judged at once. */
function pickPiece(slot) {
    if (state !== 'playing') return;
    flash = null;
    message = '';
    if (picked.includes(slot)) picked = picked.filter((s) => s !== slot);
    else picked.push(slot);
    if (picked.length === 3) judge(picked);
    refresh();
}

function judge(slots) {
    const ids = slots.map((slot) => game.table[slot]);
    picked = [];
    if (!isTrio(...ids)) loseThread(slots, whyNot(ids));
    else if (game.pin !== null && !slots.includes(game.pin)) {
        flash = { kind: 'wrong', slots };
        message = 'That is a trio, but it must have the marked piece.';
    } else weave(slots, ids);
}

function loseThread(slots, why) {
    game.threads--;
    game.run = 0;
    flash = { kind: 'wrong', slots };
    message = `Not a trio: ${why}.`;
    if (game.threads) saveJourney();
    else endJourney();
}

function weave(slots, ids) {
    const asked = isAsked(slots);
    const quick = quickPay();
    game.run = game.hints ? 0 : game.run + 1;
    const run = game.run ? runPay(game.run) : 0;
    const pay = PAY.trio - game.hints * PAY.hint + quick + run + (asked ? PAY.order : 0);
    const extras = [quick && `${quick} for speed`, run && `${run} for a run of ${game.run}`, asked && `${PAY.order} as asked`];
    game.earned += pay;
    game.cloth.push(ids);
    message = `A trio! +${pay}${extras.some(Boolean) ? `, with ${extras.filter(Boolean).join(', ')}` : ''}`;
    if (game.cloth.length === workNow().goal) return finishWork();

    game.table = dealTable(workNow(), game.table.map((id, slot) => (slots.includes(slot) ? null : id)), ids);
    askNext();
    flash = { kind: 'fresh', slots };
    saveJourney();
}

/** Lights one more piece of a trio: the one asked for, or one with the pieces picked, if there is such. */
function giveHint() {
    if (state !== 'playing' || game.hints === 3) return;
    if (!game.hints) {
        const worth = (slots) => 2 * picked.filter((slot) => slots.includes(slot)).length
            + (isAsked(slots) ? 1 : 0);
        const best = goodTrios().sort((a, b) => worth(b) - worth(a))[0];
        // Pieces already picked need no pointing out, so they are lit last.
        game.target = [...best].sort((a, b) => picked.includes(a) - picked.includes(b));
    }
    game.hints++;
    flash = null;
    message = `This trio now pays ${PAY.trio - game.hints * PAY.hint + (isAsked(game.target) ? PAY.order : 0)}.`;
    saveJourney();
    refresh();
}

/** Lets time pass on the trio being looked for. */
function passTime(ms) {
    if (state === 'playing') game.elapsed += ms;
}
