// Tents of Abraham: the journey over twelve camps, and its score.
//
// A camp is kept as the list of moves made, and the position is always what the
// rules make of that list. Undo, restart and loading a save all rest on that.

const HINT_SEARCH = 60000; // positions looked at before a hint gives up: well under a quarter of a second

let state = 'menu';    // menu, playing, cleared (between camps) or over
let won = false;       // the journey ended on the last camp
let underway = false;  // there is a journey to go on with
let level = 1;
let deal = 0;          // which of the camp's deals
let table = null;      // as laid out; see rules.js
let at = null;         // the position now
let moves = [];
let before = 0;        // the score when this camp was begun
let cost = 0;          // what undos, hints and restarts have cost here
let paid = null;       // what the camp just struck paid, once it is
let advice = null;     // the hint in view: { move, text }
let hinted = false;    // a hint for this position has been paid for
let refused = null;    // a card just tried that does not fit

const cardsLeft = () => table.spots.filter((_, i) => at.left & (1 << i)).length;
const score = () => before + (paid ? paid.total : Math.max(0, at.points - cost));

const tentPay = (t) => t.spots.filter((spot) => spot.peak).length * PAY.tent;

/** The most a camp can pay: every card taken in one run, and none turned. */
function mostPaid(n) {
    const { shape, pack } = CAMPS[n - 1];
    const t = layOut(shape, pack, 1);
    const cards = t.spots.length;
    return (cards * (cards + 1) / 2) * PAY.card + tentPay(t) + PAY.clear + pack * PAY.pack;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

const randomDeal = (n) => Math.floor(Math.random() * CAMPS[n - 1].deals.length);

function openCamp(n, dealNumber, points = 0) {
    const { shape, pack, deals } = CAMPS[n - 1];
    level = n;
    deal = dealNumber;
    before = points;
    table = layOut(shape, pack, deals[deal]);
    at = opening(table);
    moves = [];
    cost = 0;
    hinted = false;
    paid = null;
    advice = null;
    refused = null;
}

const saveJourney = () => save(JOURNEY_KEY, underway ? { level, deal, before, cost, hinted, moves } : null);

/** Whether a save is one this game could have made, leaving its moves to the rules. */
function isSound(saved) {
    if (!saved || !isLevel(saved.level) || saved.level > loadReached()) return false;
    if (!isCount(saved.deal) || saved.deal >= CAMPS[saved.level - 1].deals.length) return false;
    if (!isCount(saved.before) || !isCount(saved.cost) || !Array.isArray(saved.moves)) return false;
    let most = 0;
    for (let n = 1; n < saved.level; n++) most += mostPaid(n);
    return saved.before <= most;
}

/** Takes up the saved journey, if there is a sound one. */
function restoreJourney() {
    const saved = load(JOURNEY_KEY);
    underway = isSound(saved);
    if (!underway) return openCamp(1, randomDeal(1));
    openCamp(saved.level, saved.deal, saved.before);
    cost = saved.cost;
    for (const move of saved.moves) {
        const next = play(table, at, move);
        if (!next || !next.left) break;
        at = next;
        moves.push(move);
    }
    hinted = saved.hinted === true && moves.length === saved.moves.length;
}

function startJourney(n = 1) {
    openCamp(n, randomDeal(n));
    won = false;
    underway = true;
    saveJourney();
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    showBoard();
}

function strikeCamp() {
    const tents = tentPay(table);
    const pack = packLeft(table, at) * PAY.pack;
    paid = { cards: at.points - tents, tents, pack, cost: Math.min(cost, at.points + pack) };
    // The pay for striking camp is never lost, so a camp that is done always counts.
    paid.total = PAY.clear + at.points + pack - paid.cost;
    addTop(level, paid.total);
    if (level === CAMPS.length) {
        won = true;
        return endJourney();
    }
    // The next camp is what is saved, so leaving the page here loses nothing.
    save(JOURNEY_KEY, { level: level + 1, deal: randomDeal(level + 1), before: score(), cost: 0, moves: [] });
    state = 'cleared';
    showScreen('cleared');
}

function nextCamp() {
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

function makeMove(move) {
    const next = state === 'playing' ? play(table, at, move) : null;
    if (!next) return false;
    at = next;
    hinted = false;
    advice = null;
    refused = null;
    moves.push(move);
    if (at.left) saveJourney();
    else strikeCamp();
    refresh();
    return true;
}

const turnCard = () => makeMove(TURN);

/** Takes a card, or says why it cannot be taken. */
function tapCard(i) {
    if (state !== 'playing' || !isOpen(table, at, i) || makeMove(i)) return;
    refused = i;
    advice = null;
    refresh();
}

/** Goes back to the position after the first `count` moves, for a price. */
function goBackTo(count, price) {
    if (state !== 'playing' || count < 0 || count >= moves.length) return;
    cost += price;
    moves.length = count;
    at = moves.reduce((position, move) => play(table, position, move), opening(table));
    hinted = false;
    advice = null;
    refused = null;
    saveJourney();
    refresh();
}
const undo = () => goBackTo(moves.length - 1, PAY.undo);
const restartCamp = () => goBackTo(0, Math.min(PAY.restart, moves.length * PAY.undo));

/** Shows the next move of a way through. Asking again before moving is free. */
function giveHint() {
    if (state !== 'playing' || advice || isStuck(table, at)) return;
    const way = findWay(table, at, HINT_SEARCH);
    const [move] = way === null ? [null] : way || [...takes(table, at), TURN];
    let text = 'There is no way through from here. Undo, and go another way.';
    if (move !== null) {
        text = move === TURN ? 'Turn the pack.' : `Take the ${cardName(table.spots[move].id)}.`;
        if (!way) text += ' Whether it leads all the way through is hard to see from here.';
    }
    if (!hinted) cost += PAY.hint;
    hinted = true;
    refused = null;
    advice = { move, text };
    saveJourney();
    refresh();
}
