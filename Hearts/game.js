// Hearts: the cards, the rules and the run of play. Nothing here draws.
//
// card    = { rank: 2..14, suit: 'S' | 'H' | 'D' | 'C' }   (14 is the ace)
// players = 0 you, 1 West, 2 North, 3 East: clockwise, so "left" is +1

const SUITS = ['S', 'H', 'D', 'C'];
const RANK_LABEL = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SEATS = ['You', 'West', 'North', 'East'];

// Milliseconds a computer player thinks, and a finished trick stays in view.
const pace = { play: 520, trick: 950 };

let hands = [[], [], [], []];
let taken = [[], [], [], []];
let scores = [0, 0, 0, 0];
let trick = [];          // [{ player, card }] in the order played
let lastTrick = null;    // { winner, plays }: the one just finished, while it is in view
let lastHand = null;     // what each player scored in the hand just finished
let turn = 0;
let trickNumber = 1;     // 1 is the first trick of the hand
let handNumber = 0;      // from 0; decides which way to pass
let heartsBroken = false;
let state = 'ready';     // ready | passing | playing | handover | over
let selectedCards = [];  // codes of the cards chosen for the pass
let cursor = -1;         // which of your cards the arrow keys are on, or -1
let table = 1;
let aiEnabled = true;    // the tests turn this off to play every seat
let timers = [];

const target = () => TABLES[table - 1].target;

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function makeCard(rank, suit) {
    return { rank, suit };
}

function cardName(card) {
    return (RANK_LABEL[card.rank] || String(card.rank)) + card.suit;
}

function parseCard(code) {
    const label = code[0];
    const rank = Number(label) || Number(Object.keys(RANK_LABEL).find((r) => RANK_LABEL[r] === label));
    return { rank, suit: code[1] };
}

function sameCard(a, b) {
    return a && b && a.rank === b.rank && a.suit === b.suit;
}

function newDeck() {
    const deck = [];
    for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) deck.push(makeCard(rank, suit));
    return deck;
}

function shuffle(cards) {
    const out = cards.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function deal(deck) {
    const out = [[], [], [], []];
    deck.forEach((card, i) => out[i % 4].push(card));
    return out;
}

function isQueenOfSpades(card) {
    return card.suit === 'S' && card.rank === 12;
}

function pointsOf(card) {
    if (card.suit === 'H') return 1;
    if (isQueenOfSpades(card)) return 13;
    return 0;
}

function handPoints(cards) {
    return cards.reduce((total, card) => total + pointsOf(card), 0);
}

// Sorted for display: suit blocks, low to high inside each.
function sortHand(cards) {
    return cards.slice().sort((a, b) => {
        if (a.suit !== b.suit) return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit);
        return a.rank - b.rank;
    });
}

// ---------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------

function passDirection(hand) {
    return ['left', 'right', 'across', 'none'][hand % 4];
}

function passOffset(direction) {
    return { left: 1, right: 3, across: 2, none: 0 }[direction];
}

function hasOnly(cards, predicate) {
    return cards.length > 0 && cards.every(predicate);
}

// Which cards may this player legally play right now?
function legalPlays(player) {
    const hand = hands[player];
    if (!hand || !hand.length || player !== turn) return [];

    const leading = trick.length === 0;
    const first = trickNumber === 1;

    if (first && leading) {
        const two = hand.find((c) => c.suit === 'C' && c.rank === 2);
        return two ? [two] : [];
    }

    if (leading) {
        if (heartsBroken || hasOnly(hand, (c) => c.suit === 'H')) return hand.slice();
        const nonHearts = hand.filter((c) => c.suit !== 'H');
        return nonHearts.length ? nonHearts : hand.slice();
    }

    const led = trick[0].card.suit;
    const following = hand.filter((c) => c.suit === led);
    if (following.length) {
        // On the first trick the queen of spades is still barred, unless it is
        // all that is left of the suit led.
        if (first) {
            const safe = following.filter((c) => pointsOf(c) === 0);
            if (safe.length) return safe;
        }
        return following;
    }

    if (first) {
        const safe = hand.filter((c) => pointsOf(c) === 0);
        if (safe.length) return safe;
    }
    return hand.slice();
}

function trickWinner(cards) {
    const led = cards[0].card.suit;
    let best = cards[0];
    for (const play of cards) {
        if (play.card.suit === led && play.card.rank > best.card.rank) best = play;
    }
    return best.player;
}

// The four hand scores, moon included.
function scoreHand(takenCards) {
    const points = takenCards.map(handPoints);
    const total = points.reduce((a, b) => a + b, 0);
    const shooter = points.findIndex((p) => p === 26);
    if (total === 26 && shooter >= 0) return points.map((_, i) => (i === shooter ? 0 : 26));
    return points;
}

function winners() {
    const best = Math.min(...scores);
    return scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
}

/**
 * A finished game as points for the top five, where more is better: one for
 * each point the others finished above you, and a bonus for winning that
 * grows down the list of tables.
 */
function gameScore(final, atTable) {
    const above = final.slice(1).reduce((sum, s) => sum + Math.max(0, s - final[0]), 0);
    return above + (final[0] === Math.min(...final) ? 50 + 10 * atTable : 0);
}

/** Plays a card. Returns false, and changes nothing, if the rules forbid it. */
function playCard(player, card) {
    if (state !== 'playing' || player !== turn || !card) return false;
    if (!legalPlays(player).some((c) => sameCard(c, card))) return false;

    hands[player] = hands[player].filter((c) => !sameCard(c, card));
    trick.push({ player, card });
    lastTrick = null;
    if (card.suit === 'H') heartsBroken = true;
    if (player) say(`${SEATS[player]} plays the ${spokenName(card)}.`);

    if (trick.length < 4) {
        turn = (player + 1) % 4;
        scheduleAi();
    } else {
        // The trick is settled at once: the rules never wait for a timer. Only
        // the next play and the score screen hold back while it is in view.
        const winner = trickWinner(trick);
        taken[winner].push(...trick.map((t) => t.card));
        lastTrick = { winner, plays: trick };
        say(trickText());
        trick = [];
        turn = winner;
        if (!hands.flat().length) {
            finishHand();
            return true;
        }
        trickNumber++;
        later(() => {
            lastTrick = null;
            changed();
        }, pace.trick);
        scheduleAi(pace.trick + pace.play);
    }
    changed();
    return true;
}

/** True while the finished trick is still in view. */
function holdingTrick() {
    return Boolean(lastTrick);
}

/** Adds up the hand. The scores come up once the last trick has been seen. */
function finishHand(points = scoreHand(taken)) {
    clearTimers();
    lastHand = points;
    scores = scores.map((s, i) => s + points[i]);
    handNumber++;
    trick = [];
    state = Math.max(...scores) >= target() ? 'over' : 'handover';
    if (state === 'over' && winners().includes(0)) markWon(table);
    later(settle, holdingTrick() ? pace.trick : 0);
    changed();
}

/** Brings up the scores of a hand, or the result of a game. */
function settle() {
    clearTimers();
    lastTrick = null;
    showScreen(state === 'over' ? 'result' : 'hand');
}

// ---------------------------------------------------------------------------
// Dealing, passing and the run of play
// ---------------------------------------------------------------------------

function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
}

function later(fn, ms) {
    timers.push(setTimeout(fn, ms));
}

// Saves and redraws once, when whatever is going on has finished.
let changing = false;
function changed() {
    if (changing) return;
    changing = true;
    queueMicrotask(() => {
        changing = false;
        saveGame();
        render();
    });
}

function startGame(atTable = table) {
    table = atTable;
    store.set(TABLE_KEY, table);
    scores = [0, 0, 0, 0];
    handNumber = 0;
    newHand();
}

/** An empty table, with these cards dealt. */
function clearTable(dealt) {
    clearTimers();
    hands = dealt.map(sortHand);
    taken = [[], [], [], []];
    trick = [];
    lastTrick = null;
    lastHand = null;
    selectedCards = [];
    cursor = -1;
    heartsBroken = false;
    trickNumber = 1;
    hideOverlay();
}

function newHand(options = {}) {
    clearTable(deal(shuffle(newDeck())));
    if (!options.skipPass && passDirection(handNumber) !== 'none') {
        state = 'passing';
        changed();
    } else {
        beginPlay();
    }
}

/** The holder of the two of clubs leads. */
function beginPlay() {
    state = 'playing';
    turn = Math.max(0, hands.findIndex((hand) => hand.some((c) => cardName(c) === '2C')));
    changed();
    scheduleAi();
}

/** `chosen` is four lists of card codes, one for each player. */
function completePass(chosen) {
    const offset = passOffset(passDirection(handNumber));
    const kept = hands.map((hand, p) => hand.filter((c) => !chosen[p].includes(cardName(c))));
    chosen.forEach((codes, p) => kept[(p + offset) % 4].push(...codes.map(parseCard)));
    hands = kept.map(sortHand);
    selectedCards = [];
    beginPlay();
}

/** Sends your three cards. The computer players choose theirs. */
function confirmPass() {
    if (state !== 'passing' || selectedCards.length !== 3) return;
    completePass([selectedCards, ...[1, 2, 3].map((p) => aiChoosePass(p).map(cardName))]);
}

function scheduleAi(delay = pace.play) {
    if (!aiEnabled || state !== 'playing' || turn === 0) return;
    later(() => playCard(turn, aiChoosePlay(turn)), delay);
}

/** Takes up a game that loadGame() read back. */
function restoreGame(saved) {
    ({ table, scores, handNumber, state } = saved);
    if (!saved.hands) return;
    ({ hands, taken, trick } = saved);
    if (state !== 'playing') return;
    turn = saved.turn;
    trickNumber = taken.flat().length / 4 + 1;
    heartsBroken = [...taken.flat(), ...trick.map((t) => t.card)].some((c) => c.suit === 'H');
}

/** Deals exact hands, for the tests. */
function setupHands(codes, options = {}) {
    clearTable(codes.map((list) => list.map(parseCard)));
    handNumber = options.handNumber ?? handNumber;
    if (options.phase === 'passing' && passDirection(handNumber) !== 'none') {
        state = 'passing';
        changed();
        return;
    }
    beginPlay();
    heartsBroken = options.heartsBroken ?? false;
    trickNumber = options.trickNumber ?? 1;
    turn = options.leader ?? turn;
}
