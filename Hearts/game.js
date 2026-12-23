// ---------------------------------------------------------------------------
// Hearts — four-handed, against three computer players.
// ---------------------------------------------------------------------------
// The rules are pure functions over plain data; rendering and input sit on top
// and hold no rules of their own, so the Playwright suite can install an exact
// deal and drive it without touching pixels.
//
// card    = { rank: 2..14, suit: 'S' | 'H' | 'D' | 'C' }   (14 is the ace)
// players = 0 South (you), 1 West, 2 North, 3 East — clockwise, so "left" is +1
// ---------------------------------------------------------------------------

const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_LABEL = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SEATS = ['You', 'West', 'North', 'East'];
const TARGET_SCORE = 100;

const PLAY_DELAY = 520;
const TRICK_PAUSE = 950;

// --- The shape of the table ---
// Nothing is a fixed pixel size: one card width settles everything else, and
// fitTable() picks the biggest card width the window can hold. See layoutFor().
const CARD_RATIO = 1.42;      // card height ÷ card width
const FAN = 0.62;             // the slice of an overlapped card you can still see
const MARGIN = 10;            // table edge to anything drawn on it
const MAX_CARD_W = 78;
const MIN_CARD_W = 20;
const COMFORT_CARD_W = 52;    // under this, one row of thirteen is cramped
const MAX_TABLE_W = 820;
const MIN_TAP_SLICE = 30;     // a finger needs this much of a card to aim at

// The layout in use, filled in by fitTable() before anything is drawn.
let L = null;

// --- Levels ---
// Three levels of computer play over one set of heuristics. Gentle never aims
// points at anybody — it keeps the queen of spades rather than passing or
// throwing her; Club plays the full heuristic described in DESIGN.md; Sharp
// plays Club's game and also remembers which cards have gone, so it can lead a
// card that cannot be caught and duck when a trick is already expensive.
const LEVELS = {
    gentle: { label: 'Gentle', aimPoints: false, counts: false },
    club: { label: 'Club', aimPoints: true, counts: false },
    sharp: { label: 'Sharp', aimPoints: true, counts: true },
};
const LEVEL_KEY = 'hearts-level';

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const btnNew = document.getElementById('btn-new');
const difficultySel = document.getElementById('difficulty');
const levelNameEl = document.getElementById('level-name');
const rotateHint = document.getElementById('rotate-hint');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnPass = document.getElementById('btn-pass');
const statusEl = document.getElementById('status');
const scoreEls = [0, 1, 2, 3].map((i) => document.getElementById(`score-${i}`));
const playerEls = [0, 1, 2, 3].map((i) => document.getElementById(`player-${i}`));

// --- State ---
let hands = [[], [], [], []];
let taken = [[], [], [], []];
let scores = [0, 0, 0, 0];
let trick = []; // [{ player, card }] in the order played
let turn = 0;
let leader = 0;
let trickNumber = 0; // 1 is the first trick of the hand
let handNumber = 0; // 0-based; decides the passing direction
let heartsBroken = false;
let state = 'ready'; // ready | passing | playing | handover | over
let selectedCards = []; // card codes chosen for the pass
let lastTrickWinner = null;
let aiEnabled = true;
let timers = [];
let difficulty = 'club';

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

function pointsOf(card) {
    if (card.suit === 'H') return 1;
    if (card.suit === 'S' && card.rank === 12) return 13;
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

// Play a card. Returns false (and changes nothing) if the move is not legal.
function playCard(player, card) {
    if (state !== 'playing' || player !== turn || !card) return false;
    if (!legalPlays(player).some((c) => sameCard(c, card))) return false;

    hands[player] = hands[player].filter((c) => !sameCard(c, card));
    trick.push({ player, card });
    if (card.suit === 'H') heartsBroken = true;

    if (trick.length === 4) {
        // The trick is resolved at once: the rules never wait on a timer. The
        // pause that lets a human see the cards is a rendering and input hold,
        // not a state of the game.
        const winner = trickWinner(trick);
        taken[winner].push(...trick.map((t) => t.card));
        lastTrick = { winner, plays: trick.slice(), shownAt: Date.now() };
        lastTrickWinner = winner;
        trick = [];
        turn = winner;
        leader = winner;
        if (hands.flat().length === 0) {
            finishHand();
            return true;
        }
        trickNumber++;
        scheduleAi(PLAY_DELAY + TRICK_PAUSE);
    } else {
        turn = (player + 1) % 4;
        scheduleAi();
    }
    updateHud();
    return true;
}

// The last completed trick, kept on the table for a moment.
let lastTrick = null;

// True while the finished trick is still being shown.
function holdingTrick() {
    return !!lastTrick && Date.now() - lastTrick.shownAt < TRICK_PAUSE;
}

function finishHand(handScores = scoreHand(taken)) {
    const moon = handScores.filter((s) => s === 26).length === 3;
    scores = scores.map((s, i) => s + handScores[i]);
    handNumber++;
    trick = [];
    lastTrick = null;
    clearTimers();

    if (Math.max(...scores) >= TARGET_SCORE) {
        state = 'over';
        const names = winners().map((i) => SEATS[i]);
        showOverlay(
            names.length === 1 && names[0] === 'You' ? 'You win!' : `${names.join(' and ')} win`,
            `${scoreLine()}\nPress R for a new game.`
        );
    } else {
        state = 'handover';
        const summary = handScores
            .map((s, i) => `${SEATS[i]} ${s >= 0 ? '+' : ''}${s}`)
            .join('   ');
        showOverlay(moon ? 'Shot the moon!' : 'Hand over', `${summary}\n\n${scoreLine()}`, 'Next hand');
    }
    updateHud();
}

function scoreLine() {
    return scores.map((s, i) => `${SEATS[i]} ${s}`).join('   ');
}

// ---------------------------------------------------------------------------
// Dealing, passing and the run of play
// ---------------------------------------------------------------------------

function clearTimers() {
    for (const t of timers) clearTimeout(t);
    timers = [];
}

function later(fn, ms) {
    const id = setTimeout(() => {
        timers = timers.filter((t) => t !== id);
        fn();
    }, ms);
    timers.push(id);
    return id;
}

function startGame() {
    clearTimers();
    scores = [0, 0, 0, 0];
    handNumber = 0;
    state = 'ready';
    newHand();
}

function newHand(options = {}) {
    clearTimers();
    hands = deal(shuffle(newDeck())).map(sortHand);
    taken = [[], [], [], []];
    trick = [];
    lastTrick = null;
    selectedCards = [];
    heartsBroken = false;
    trickNumber = 1;
    lastTrickWinner = null;
    hideOverlay();

    if (!options.skipPass && passDirection(handNumber) !== 'none') {
        state = 'passing';
        updateHud();
        return;
    }
    beginPlay();
}

// The holder of the two of clubs leads.
function beginPlay() {
    state = 'playing';
    hands = hands.map(sortHand);
    const starter = hands.findIndex((hand) => hand.some((c) => c.suit === 'C' && c.rank === 2));
    turn = starter >= 0 ? starter : 0;
    leader = turn;
    trickNumber = 1;
    updateHud();
    scheduleAi();
}

// `chosen` is four arrays of card codes, one per player.
function completePass(chosen) {
    const direction = passDirection(handNumber);
    const offset = passOffset(direction);
    const outgoing = chosen.map((codes, player) =>
        codes.map((code) => hands[player].find((c) => cardName(c) === code)).filter(Boolean)
    );
    for (let player = 0; player < 4; player++) {
        hands[player] = hands[player].filter(
            (card) => !outgoing[player].some((c) => sameCard(c, card))
        );
    }
    for (let player = 0; player < 4; player++) {
        hands[(player + offset) % 4].push(...outgoing[player]);
    }
    hands = hands.map(sortHand);
    selectedCards = [];
    beginPlay();
}

// The player has chosen three cards; the computer players choose theirs.
function confirmPass() {
    if (state !== 'passing' || selectedCards.length !== 3) return;
    const chosen = [
        selectedCards.slice(),
        ...[1, 2, 3].map((p) => aiChoosePass(p).map(cardName)),
    ];
    completePass(chosen);
}

function scheduleAi(delay = PLAY_DELAY) {
    if (!aiEnabled || state !== 'playing' || turn === 0) return;
    later(() => {
        if (state !== 'playing' || turn === 0) return;
        const card = aiChoosePlay(turn);
        if (card) playCard(turn, card);
    }, delay);
}

// Deal exact hands — used by the tests and for debugging.
function setupHands(codes, options = {}) {
    clearTimers();
    hands = codes.map((list) => sortHand(list.map(parseCard)));
    taken = [[], [], [], []];
    trick = [];
    lastTrick = null;
    selectedCards = [];
    heartsBroken = options.heartsBroken || false;
    handNumber = options.handNumber ?? handNumber;
    trickNumber = options.trickNumber ?? 1;
    lastTrickWinner = null;
    hideOverlay();

    if (options.phase === 'passing' && passDirection(handNumber) !== 'none') {
        state = 'passing';
        updateHud();
        return;
    }

    state = 'playing';
    if (options.leader !== undefined) {
        turn = options.leader;
        leader = options.leader;
    } else {
        const starter = hands.findIndex((hand) => hand.some((c) => c.suit === 'C' && c.rank === 2));
        turn = starter >= 0 ? starter : 0;
        leader = turn;
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// The computer players
// ---------------------------------------------------------------------------

function cardsOfSuit(hand, suit) {
    return hand.filter((c) => c.suit === suit);
}

function highest(cards) {
    return cards.reduce((best, c) => (c.rank > best.rank ? c : best), cards[0]);
}

function lowest(cards) {
    return cards.reduce((best, c) => (c.rank < best.rank ? c : best), cards[0]);
}

function isQueenOfSpades(card) {
    return card.suit === 'S' && card.rank === 12;
}

function levelOf(name) {
    return LEVELS[name] || LEVELS[difficulty] || LEVELS.club;
}

// Every card already played this hand — what a counting player is allowed to
// know. Only the cards face up on the table and the tricks already taken.
function cardsSeen() {
    return [...taken.flat(), ...trick.map((t) => t.card)];
}

// Is `card` sure to lose the trick if it is led? True when every card of its
// suit that is still out there is higher than it.
function cannotBeCaught(player, card) {
    const seen = cardsSeen();
    const mine = hands[player];
    for (let rank = 2; rank < card.rank; rank++) {
        const lower = { rank, suit: card.suit };
        const gone = seen.some((c) => sameCard(c, lower)) || mine.some((c) => sameCard(c, lower));
        if (!gone) return false;
    }
    return true;
}

// Pass the queen if she is thinly guarded, then the high spades, then the
// highest cards from the shortest non-heart suit. Gentle never passes the
// queen on: it would rather carry her itself than hand her to somebody.
function aiChoosePass(player, levelName) {
    const level = levelOf(levelName);
    const hand = hands[player].slice();
    const spades = cardsOfSuit(hand, 'S');
    const chosen = [];

    const take = (card) => {
        if (!card || chosen.length >= 3 || chosen.some((c) => sameCard(c, card))) return;
        chosen.push(card);
    };

    const queen = spades.find(isQueenOfSpades);
    if (level.aimPoints && queen && spades.length < 4) take(queen);
    for (const rank of [14, 13]) {
        const big = spades.find((c) => c.rank === rank);
        if (big && chosen.length < 3) take(big);
    }

    const rest = hand
        .filter((c) => !chosen.some((x) => sameCard(x, c)))
        // Gentle keeps the queen rather than passing her to anyone.
        .filter((c) => level.aimPoints || !isQueenOfSpades(c) || hand.length <= 3)
        .sort((a, b) => {
            const suitSize = (card) => cardsOfSuit(hand, card.suit).length;
            if (b.rank !== a.rank) return b.rank - a.rank;
            return suitSize(a) - suitSize(b);
        });
    for (const card of rest) take(card);
    return chosen.slice(0, 3);
}

function aiChoosePlay(player, levelName) {
    const level = levelOf(levelName);
    const options = legalPlays(player);
    if (!options.length) return null;
    if (options.length === 1) return options[0];

    const leading = trick.length === 0;
    if (leading) {
        // Get out of the lead cheaply, and keep off spades while the queen is
        // still about and we hold something she could catch.
        const queenGone = cardsSeen().some(isQueenOfSpades);
        const risky = (card) =>
            card.suit === 'S' && !queenGone && card.rank > 12;
        const safe = options.filter((c) => !risky(c) && c.suit !== 'H');
        const pool = safe.length ? safe : options;
        const bySuitSize = (card) => cardsOfSuit(hands[player], card.suit).length;
        if (level.counts) {
            // Sharp remembers what has gone: a card every outstanding card of
            // its suit can beat is a certain way out of the lead, whatever its
            // rank, and getting rid of a high one is worth more than a low one.
            const certain = pool.filter((c) => cannotBeCaught(player, c));
            if (certain.length) {
                return certain
                    .slice()
                    .sort((a, b) => b.rank - a.rank || bySuitSize(a) - bySuitSize(b))[0];
            }
        }
        return pool
            .slice()
            .sort((a, b) => a.rank - b.rank || bySuitSize(a) - bySuitSize(b))[0];
    }

    const led = trick[0].card.suit;
    const following = options.filter((c) => c.suit === led);

    if (following.length) {
        const highestSoFar = Math.max(
            ...trick.filter((t) => t.card.suit === led).map((t) => t.card.rank)
        );
        const under = following.filter((c) => c.rank < highestSoFar);
        // Shed the biggest card that still loses the trick.
        if (under.length) return highest(under);
        // Forced to win it: do so as cheaply as possible.
        return lowest(following);
    }

    // Void in the suit led: throw the most dangerous card away.
    if (!level.aimPoints) {
        // Gentle sheds its own risk but will not put points on the table: the
        // queen and the high hearts stay in its hand while it holds anything
        // else, so nobody is handed thirteen points by a discard.
        const harmless = options.filter((c) => pointsOf(c) === 0);
        if (harmless.length) {
            const bigSpade = harmless.filter((c) => c.suit === 'S' && c.rank > 12);
            return highest(bigSpade.length ? bigSpade : harmless);
        }
        const onlyHearts = options.filter((c) => c.suit === 'H');
        if (onlyHearts.length) return lowest(onlyHearts);
        return options.find(isQueenOfSpades) || highest(options);
    }

    const queen = options.find(isQueenOfSpades);
    if (queen) return queen;
    const bigSpade = options.filter((c) => c.suit === 'S' && c.rank > 12);
    if (bigSpade.length) return highest(bigSpade);
    const hearts = options.filter((c) => c.suit === 'H');
    if (hearts.length) return highest(hearts);
    return highest(options);
}

// ---------------------------------------------------------------------------
// Fitting the table to the window
// ---------------------------------------------------------------------------
// One number — the width of a card in your hand — settles the whole table.
// layoutFor() turns that number into every other size and says how much room
// the table then needs; bestFit() finds the largest card width that fits a
// given box; fitTable() measures the window and resizes the canvas to suit.

function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

/** Every size on the table for one card width and one or two rows of hand. */
function layoutFor(cardW, rows) {
    const cardH = Math.round(cardW * CARD_RATIO);
    const spacing = Math.max(12, Math.round(cardW * FAN));
    const backW = Math.round(cardW * 0.62);
    const backH = Math.round(cardH * 0.62);
    const topSpacing = Math.max(7, Math.round(backW * 0.55));
    const sideSpacing = Math.max(7, Math.round(backH * 0.3));
    const rowGap = Math.round(cardH * 0.22);
    const trickGap = Math.round(cardW * 0.55);   // middle card to the side cards
    const vGap = Math.round(cardH * 0.3);        // middle row to the cards above and below
    const labelH = 16;
    const perRow = Math.ceil(13 / rows);

    const handW = (perRow - 1) * spacing + cardW;
    const northW = 12 * topSpacing + backW;
    // The trick sits in the middle and must clear the two side stacks.
    const trickW = 3 * cardW + 2 * trickGap + 2 * (backW + 14);
    const needW = Math.max(handW, northW, trickW) + 2 * MARGIN;

    const handH = rows * cardH + (rows - 1) * rowGap;
    const needH =
        MARGIN + backH + 14 + labelH          // North's cards and their label
        + 2 * cardH + 2 * vGap                // the trick, three cards deep
        + labelH + 10 + handH + MARGIN;       // your label and your hand

    return {
        cardW, cardH, spacing, backW, backH, topSpacing, sideSpacing,
        rows, perRow, rowGap, trickGap, vGap, labelH, needW, needH,
    };
}

/** The biggest card width that fits `availW` × `availH` with `rows` of hand. */
function bestFit(availW, availH, rows) {
    for (let cardW = MAX_CARD_W; cardW > MIN_CARD_W; cardW--) {
        const fit = layoutFor(cardW, rows);
        if (fit.needW <= availW && fit.needH <= availH) return fit;
    }
    return layoutFor(MIN_CARD_W, rows);
}

/** Height of everything on the page that is not the table itself. */
function chromeHeight() {
    const bodyStyle = getComputedStyle(document.body);
    let total = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom);
    for (const el of container.children) {
        if (el === wrapper) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        total += el.offsetHeight + px(cs.marginTop) + px(cs.marginBottom);
    }
    return total;
}

/**
 * Chooses the layout and resizes the canvas to it.
 *
 * Width comes from the window rather than from the container: the container is
 * only as wide as the table already is, so measuring it would hand back the
 * width the table has and the table could never grow again.
 */
function fitTable() {
    // Sideways a phone has almost no height to give, and the same screen
    // upright makes a much bigger table, so say so before measuring — the hint
    // is a line of the page and costs the table its own height. It is a hint
    // only: the game plays perfectly well either way round.
    if (rotateHint) {
        const touch = !!(window.TouchControls && window.TouchControls.enabled);
        rotateHint.hidden = !(touch && window.innerWidth > window.innerHeight && window.innerHeight < 560);
    }

    const bodyStyle = getComputedStyle(document.body);
    const availW = Math.max(
        280,
        Math.min(MAX_TABLE_W, window.innerWidth - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - 2)
    );
    const availH = Math.max(260, window.innerHeight - chromeHeight() - 4);

    // Thirteen cards side by side leave a narrow screen only a sliver of each
    // to aim at. Two rows of seven are worth it when they buy a bigger card.
    const one = bestFit(availW, availH, 1);
    const two = bestFit(availW, availH, 2);
    const cramped = one.cardW < COMFORT_CARD_W || one.spacing < MIN_TAP_SLICE;
    L = cramped && two.cardW > one.cardW ? two : one;

    const w = Math.max(L.needW, Math.min(availW, MAX_TABLE_W));
    const h = Math.max(L.needH, Math.min(availH, Math.round(w * 0.78)));

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    // The overlay scales its text from the table, so it never spills out.
    container.style.setProperty('--table-w', w + 'px');
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

// Where each of your cards sits on the canvas. A narrow screen fans the hand
// onto two rows so each card is big enough to aim a finger at.
function handLayout() {
    const hand = hands[0] || [];
    if (!hand.length) return [];
    const rows = [];
    for (let i = 0; i < hand.length; i += L.perRow) rows.push(hand.slice(i, i + L.perRow));
    const handH = rows.length * L.cardH + (rows.length - 1) * L.rowGap;
    const top = canvas.height - MARGIN - handH;

    const out = [];
    rows.forEach((row, r) => {
        const width = (row.length - 1) * L.spacing + L.cardW;
        const left = Math.round((canvas.width - width) / 2);
        row.forEach((card, i) => {
            out.push({
                card,
                row: r,
                last: i === row.length - 1,
                x: left + i * L.spacing,
                y: top + r * (L.cardH + L.rowGap)
                    - (selectedCards.includes(cardName(card)) ? Math.round(L.cardH * 0.18) : 0),
            });
        });
    });
    return out;
}

function handCardCentre(code) {
    const spot = handLayout().find((entry) => cardName(entry.card) === code);
    if (!spot) return null;
    // An overlapped card only shows its left slice; aim there, except at the
    // end of a row, where the whole card is on show.
    return {
        x: spot.x + (spot.last ? L.cardW / 2 : L.spacing / 2),
        y: spot.y + L.cardH / 2,
    };
}

function cardAt(x, y) {
    const layout = handLayout();
    // Later cards are drawn over earlier ones, so test them first.
    for (let i = layout.length - 1; i >= 0; i--) {
        const { card, x: cx, y: cy, last } = layout[i];
        const width = last ? L.cardW : L.spacing;
        if (x >= cx && x <= cx + width && y >= cy && y <= cy + L.cardH) return card;
    }
    return null;
}

function toggleSelected(card) {
    const code = cardName(card);
    const at = selectedCards.indexOf(code);
    if (at >= 0) selectedCards.splice(at, 1);
    else if (selectedCards.length < 3) selectedCards.push(code);
    updateHud();
}

function clickCanvas(x, y) {
    const card = cardAt(x, y);
    if (!card) return;
    if (state === 'passing') {
        toggleSelected(card);
        return;
    }
    if (state === 'playing' && turn === 0 && !holdingTrick()) playCard(0, card);
}

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    clickCanvas(x, y);
});

btnStart.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state === 'handover') newHand();
    else startGame();
});

btnPass.addEventListener('click', (e) => {
    e.stopPropagation();
    confirmPass();
});

btnNew.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
});

difficultySel.addEventListener('change', () => setDifficulty(difficultySel.value));

// The level can change in the middle of a game: it only decides how the three
// computer players choose, so the deal, the scores and the trick stay put.
function setDifficulty(name) {
    if (!LEVELS[name]) return;
    difficulty = name;
    try {
        localStorage.setItem(LEVEL_KEY, name);
    } catch (err) {
        // A browser with storage switched off still plays; it just forgets.
    }
    if (difficultySel.value !== name) difficultySel.value = name;
    levelNameEl.textContent = LEVELS[name].label;
}

function loadDifficulty() {
    let saved = null;
    try {
        saved = localStorage.getItem(LEVEL_KEY);
    } catch (err) {
        saved = null;
    }
    setDifficulty(LEVELS[saved] ? saved : 'club');
}

window.addEventListener('resize', fitTable);
window.addEventListener('orientationchange', () => setTimeout(fitTable, 250));

document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'r') {
        e.preventDefault();
        startGame();
    } else if (e.key === ' ') {
        e.preventDefault();
        if (state === 'ready' || state === 'over') startGame();
        else if (state === 'handover') newHand();
        else if (state === 'passing') confirmPass();
    }
});

// ---------------------------------------------------------------------------
// HUD and overlays
// ---------------------------------------------------------------------------

function showOverlay(title, sub, buttonLabel = 'Start Game') {
    overlayTitle.textContent = title;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonLabel;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

function statusText() {
    if (state === 'ready') return 'Press Start';
    if (state === 'over') return `Final: ${scoreLine()}`;
    if (state === 'handover') return 'Hand over';
    if (state === 'passing') {
        const direction = passDirection(handNumber);
        const left = 3 - selectedCards.length;
        return left > 0
            ? `Pass ${direction} — choose ${left} more card${left === 1 ? '' : 's'}`
            : `Pass ${direction} — press Pass`;
    }
    if (turn !== 0) return `${SEATS[turn]} is thinking…`;
    if (trick.length === 0) return trickNumber === 1 ? 'Your lead — play the two of clubs' : 'Your lead';
    return `Your turn — follow ${SUIT_GLYPH[trick[0].card.suit]} if you can`;
}

function updateHud() {
    statusEl.textContent = statusText();
    scores.forEach((score, i) => {
        scoreEls[i].textContent = String(score);
        playerEls[i].classList.toggle('turn', state === 'playing' && turn === i);
    });
    btnPass.disabled = !(state === 'passing' && selectedCards.length === 3);
    btnPass.style.display = state === 'passing' ? '' : 'none';
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawCardBack(x, y, w = L.backW, h = L.backH) {
    const inset = Math.max(2, Math.round(w * 0.1));
    roundRect(x, y, w, h, 6);
    ctx.fillStyle = '#7d2b3a';
    ctx.fill();
    ctx.strokeStyle = '#d6a0a8';
    ctx.lineWidth = 1.5;
    roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, 4);
    ctx.stroke();
}

function drawCardFace(x, y, card, options = {}) {
    const CARD_W = L.cardW;
    const CARD_H = L.cardH;
    roundRect(x, y, CARD_W, CARD_H, 8);
    ctx.fillStyle = options.dim ? '#d8d8d2' : '#fbfbf7';
    ctx.fill();
    ctx.strokeStyle = options.highlight ? '#ffd479' : '#c8c8bf';
    ctx.lineWidth = options.highlight ? 3 : 1.5;
    ctx.stroke();

    const red = card.suit === 'H' || card.suit === 'D';
    ctx.fillStyle = options.dim ? '#8a8a84' : red ? '#c62828' : '#1a1a1a';
    const label = RANK_LABEL[card.rank] || String(card.rank);
    const glyph = SUIT_GLYPH[card.suit];

    // Every size on a card is a fraction of its width, so it reads the same
    // whether the table is on a phone or a desktop.
    const pad = Math.max(3, Math.round(CARD_W * 0.1));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `bold ${Math.round(CARD_W * 0.31)}px Arial, sans-serif`;
    ctx.fillText(label, x + pad, y + pad);
    ctx.font = `${Math.round(CARD_W * 0.26)}px serif`;
    ctx.fillText(glyph, x + pad, y + pad + Math.round(CARD_W * 0.33));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(CARD_W * 0.61)}px serif`;
    ctx.fillText(glyph, x + CARD_W / 2, y + CARD_H / 2 + Math.round(CARD_H * 0.07));
}

// The middle of the table: halfway between North's label and yours, so the
// trick never crowds either of them.
function trickCentre() {
    const zoneTop = MARGIN + L.backH + 14 + L.labelH;
    return Math.round((zoneTop + trickBottom()) / 2);
}

// The line your own seat label sits on, just above your hand: the floor of the
// middle of the table.
function trickBottom() {
    const handH = L.rows * L.cardH + (L.rows - 1) * L.rowGap;
    return canvas.height - MARGIN - handH - 10 - L.labelH;
}

// Where each player's card to the current trick is laid down.
function trickSpots() {
    const cx = canvas.width / 2;
    const mid = trickCentre();
    const half = L.cardW / 2;
    return {
        0: { x: Math.round(cx - half), y: mid + L.vGap },
        1: { x: Math.round(cx - half - L.trickGap - L.cardW), y: Math.round(mid - L.cardH / 2) },
        2: { x: Math.round(cx - half), y: mid - L.vGap - L.cardH },
        3: { x: Math.round(cx + half + L.trickGap), y: Math.round(mid - L.cardH / 2) },
    };
}

function trickLabel(player) {
    const n = taken[player].length / 4;
    return `${SEATS[player]} — ${n} trick${n === 1 ? '' : 's'}`;
}

function drawSeatLabel(text, x, y, active, align = 'center') {
    const size = Math.max(11, Math.min(15, Math.round(L.cardW * 0.21)));
    ctx.font = `${active ? 'bold ' : ''}${size}px system-ui, sans-serif`;
    ctx.fillStyle = active ? '#ffd479' : 'rgba(233, 240, 234, 0.75)';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

/**
 * West's and East's face-down cards: a column down each edge, centred on the
 * trick. The spacing is squeezed so the column always stays inside the middle
 * band of the table — it never reaches down into your hand, however many cards
 * are still to play and however short the table is.
 */
function sideStack(player, count = hands[player].length) {
    const mid = trickCentre();
    const band = 2 * Math.min(mid - MARGIN - L.labelH, trickBottom() - mid);
    const spacing = Math.max(3, Math.min(L.sideSpacing, Math.floor((band - L.backH) / 12)));
    const height = Math.max(0, (count - 1) * spacing + L.backH);
    return {
        x: player === 1 ? MARGIN + 4 : canvas.width - MARGIN - 4 - L.backW,
        top: Math.round(mid - height / 2),
        spacing,
        height,
    };
}

function drawOpponent(player) {
    const count = hands[player].length;
    const active = state === 'playing' && turn === player;
    if (player === 2) {
        const spacing = L.topSpacing;
        const width = Math.max(0, (count - 1) * spacing + L.backW);
        const left = Math.round((canvas.width - width) / 2);
        for (let i = 0; i < count; i++) drawCardBack(left + i * spacing, MARGIN);
        drawSeatLabel(trickLabel(2), canvas.width / 2, MARGIN + L.backH + 14 + L.labelH / 2, active);
    } else {
        const { x, top, spacing, height } = sideStack(player, count);
        for (let i = 0; i < count; i++) drawCardBack(x, top + i * spacing);
        // Above the stack, where nothing else is ever drawn.
        drawSeatLabel(
            trickLabel(player),
            player === 1 ? MARGIN + 4 : canvas.width - MARGIN - 4,
            Math.max(MARGIN + L.labelH / 2, top - L.labelH),
            active,
            player === 1 ? 'left' : 'right'
        );
    }
}

function render() {
    ctx.fillStyle = '#15402f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Table felt.
    ctx.save();
    const grad = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, 40,
        canvas.width / 2, canvas.height / 2, canvas.width / 1.5
    );
    grad.addColorStop(0, '#1d5540');
    grad.addColorStop(1, '#10301f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (state !== 'ready') {
        for (const player of [1, 2, 3]) drawOpponent(player);

        const spots = trickSpots();
        const onTable = trick.length === 0 && holdingTrick() ? lastTrick.plays : trick;
        for (const { player, card } of onTable) {
            const spot = spots[player];
            drawCardFace(spot.x, spot.y, card, {
                highlight: onTable === lastTrick?.plays && player === lastTrick.winner,
            });
        }

        // Your hand.
        // Cards only grey out when it is your turn and they cannot be played.
        const choosing = state === 'playing' && turn === 0 && !holdingTrick();
        const legal = choosing ? legalPlays(0) : [];
        for (const { card, x, y } of handLayout()) {
            drawCardFace(x, y, card, {
                highlight: selectedCards.includes(cardName(card)),
                dim: choosing && !legal.some((c) => sameCard(c, card)),
            });
        }

        drawSeatLabel(
            trickLabel(0),
            canvas.width / 2,
            trickBottom() + L.labelH / 2,
            state === 'playing' && turn === 0
        );

        if (!heartsBroken && state === 'playing') {
            ctx.font = `${Math.max(10, Math.round(L.cardW * 0.18))}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(233, 240, 234, 0.5)';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            // On the same line as your own label, which is centred, so the two
            // never run into each other.
            ctx.fillText('hearts not broken', canvas.width - 12, trickBottom() + L.labelH / 2);
        }
    }

    requestAnimationFrame(render);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function init() {
    hands = [[], [], [], []];
    state = 'ready';
    loadDifficulty();
    fitTable();
    updateHud();
    showOverlay(
        'Hearts',
        'Take as few hearts as you can. The queen of spades costs thirteen.'
    );
    requestAnimationFrame(render);
}

init();
