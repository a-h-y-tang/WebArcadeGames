// Unto the Hills: the journey over twelve hills, and its score.
//
// A climb is kept as the list of moves made, and the position is always what the
// rules make of that list. Undo, restart and loading a save all rest on that.

const PAY = { card: 10, top: 100, turn: 50, care: 100, slip: 10 };
const HINT_SEARCH = 60000; // positions looked at before a hint gives up: about a quarter of a second

let state = 'menu';    // menu, playing, cleared (between hills) or over
let won = false;       // the journey ended on the last hill
let underway = false;  // there is a journey to go on with
let level = 1;
let deal = 0;          // which of the hill's deals
let table = null;      // as laid out; see rules.js
let at = null;         // the position now
let moves = [];
let before = 0;        // the score when this hill was begun
let slips = 0;         // undos and hints on this hill
let paid = null;       // what the hill just climbed paid, once it is
let selected = null;   // a card waiting for its partner: a place on the hill, or WASTE
let advice = null;     // the hint in view: { move, text }

const cardsLeft = () => countBits(at.hill);
const takenPay = () => (table.spots.length - cardsLeft()) * PAY.card;
const score = () => before + (paid ? paid.total : takenPay());

function mostPaid(n) {
    const { shape, turns } = HILLS[n - 1];
    const cards = shape.join('').split('#').length - 1;
    return cards * PAY.card + PAY.top + (turns - 1) * PAY.turn + PAY.care;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

const randomDeal = (n) => Math.floor(Math.random() * HILLS[n - 1].deals.length);

function openHill(n, dealNumber, points = 0) {
    level = n;
    deal = dealNumber;
    before = points;
    table = layOut(HILLS[n - 1].shape, HILLS[n - 1].turns, HILLS[n - 1].deals[deal]);
    at = opening(table);
    moves = [];
    slips = 0;
    paid = null;
    selected = null;
    advice = null;
}

const saveJourney = () => save(JOURNEY_KEY, underway ? { level, deal, before, slips, moves } : null);

/** Takes up the saved journey, if there is a sound one. */
function restoreJourney() {
    const saved = load(JOURNEY_KEY);
    underway = Boolean(saved) && isLevel(saved.level) && saved.level <= loadReached()
        && isCount(saved.deal) && saved.deal < HILLS[saved.level - 1].deals.length
        && isCount(saved.before) && isCount(saved.slips) && Array.isArray(saved.moves);
    let most = 0;
    for (let n = 1; underway && n < saved.level; n++) most += mostPaid(n);
    underway = underway && saved.before <= most;
    if (!underway) return openHill(1, randomDeal(1));
    openHill(saved.level, saved.deal, saved.before);
    slips = saved.slips;
    for (const move of saved.moves) {
        const next = Array.isArray(move) && play(table, at, move);
        if (!next || !next.hill) break;
        at = next;
        moves.push(move);
    }
}

function startJourney(n = 1) {
    openHill(n, randomDeal(n));
    won = false;
    underway = true;
    saveJourney();
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    showBoard();
}

function clearHill() {
    paid = {
        cards: takenPay(),
        top: PAY.top,
        turns: (table.turns - at.turn) * PAY.turn,
        care: Math.max(0, PAY.care - slips * PAY.slip),
    };
    paid.total = paid.cards + paid.top + paid.turns + paid.care;
    addTop(level, paid.total);
    if (level === HILLS.length) {
        won = true;
        return endJourney();
    }
    // The next hill is what is saved, so leaving the page here loses nothing.
    save(JOURNEY_KEY, { level: level + 1, deal: randomDeal(level + 1), before: score(), slips: 0, moves: [] });
    state = 'cleared';
    showScreen('cleared');
}

function nextHill() {
    restoreJourney();
    resumeJourney();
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
    // The card waiting is gone, or has another on top of it.
    if (move.length || selected === WASTE) selected = null;
    at = next;
    advice = null;
    moves.push(move);
    if (at.hill) saveJourney();
    else clearHill();
    refresh();
    return true;
}

const turnCard = () => makeMove([]);

/** Picks a card up, puts it down, or takes it away with the one waiting. */
function tapCard(card) {
    if (state !== 'playing' || !canPlay(table, at, card)) return;
    if (makeMove([card]) || (selected !== null && makeMove([selected, card]))) return;
    selected = selected === card ? null : card;
    advice = null;
    refresh();
}

/** Goes back to the position after the first `count` moves. Each move taken back is a slip. */
function goBackTo(count) {
    if (state !== 'playing' || count < 0 || count >= moves.length) return;
    slips += moves.length - count;
    moves.length = count;
    at = moves.reduce((position, move) => play(table, position, move), opening(table));
    selected = null;
    advice = null;
    saveJourney();
    refresh();
}
const undo = () => goBackTo(moves.length - 1);
const restartHill = () => goBackTo(0);

/** Shows the next move of a way to the top. Asking again before moving is free. */
function giveHint() {
    if (state !== 'playing' || advice || isStuck(table, at)) return;
    const way = findWay(table, at, HINT_SEARCH);
    const move = way === null ? null : way ? way[0] : takes(table, at)[0] || [];
    let text = 'There is no way to the top from here. Undo, and go another way.';
    if (move) {
        text = !move.length ? 'Turn the pack.' : move.length === 1 ? 'Take the King.' : 'These two make 13.';
        if (!way) text += ' Whether it leads to the top is hard to see from here.';
    }
    slips++;
    selected = null;
    advice = { move, text };
    saveJourney();
    refresh();
}
