// =========================================================================
// Gin Rummy
//
// Two-handed gin rummy against the computer on a single canvas. One classic
// script, like the other card games here, so the rules and the table state
// stay reachable from the Playwright suite as plain globals.
//
// Nothing is wagered: a hand is worth points on a scorepad and nothing more.
// =========================================================================

// ---------------------------------------------------------------- constants
const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_GLYPHS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];

const HAND_SIZE = 10;
const KNOCK_MAX = 10;       // deadwood you are allowed to knock with
const GIN_BONUS = 25;
const UNDERCUT_BONUS = 25;
const WASH_AT = 2;          // the hand is void once the stock is down to this
const TARGET = 100;         // points that win the match

const CARD_W = 62;
const CARD_H = 88;
const GAP = 6;
const OPP_Y = 26;
const MID_Y = 215;
const HAND_Y = 400;
const RAISE = 14;           // how far the picked card lifts out of the hand

const MELD_COLOURS = ['#f0c070', '#8fd0a0', '#9fc2f0', '#e4a0c8'];

// ------------------------------------------------------------------- state
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let hands = [[], []];       // [0] you, [1] the computer
let stock = [];             // stock[0] is the next card drawn
let discard = [];           // the last entry is the face-up card
let turn = 0;               // whose turn it is: 0 you, 1 the computer
let phase = 'draw';         // 'draw' | 'discard' | 'handOver' | 'gameOver'
let scores = [0, 0];
let selected = -1;          // index into your hand, or -1
let lastHand = null;        // the breakdown of the hand just finished
let justTaken = null;       // code of the card you took off the pile this turn
let revealed = false;       // show the computer's hand (once a hand is over)
let AI_DELAY = 700;         // thinking time before the computer plays
let aiTimer = null;

// ------------------------------------------------------------------- cards
function makeDeck() {
    const deck = [];
    for (let suit = 0; suit < 4; suit += 1) {
        for (let rank = 1; rank <= 13; rank += 1) deck.push({ rank, suit });
    }
    return deck;
}

function parseCard(code) {
    return { rank: RANKS.indexOf(code[0]) + 1, suit: SUITS.indexOf(code[1]) };
}

function cardCode(card) {
    return RANKS[card.rank - 1] + SUITS[card.suit];
}

function cardValue(card) {
    return card.rank >= 10 ? 10 : card.rank;
}

function handValue(cards) {
    return cards.reduce((sum, card) => sum + cardValue(card), 0);
}

function shuffle(cards) {
    for (let i = cards.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

// Cards read most easily grouped by suit and climbing in rank.
function sortCards(cards) {
    return cards.slice().sort((a, b) => (a.suit - b.suit) || (a.rank - b.rank));
}

// ------------------------------------------------------- melds and deadwood

// Every meld that could be made from these cards, as { mask, cards }.
function candidateMelds(cards) {
    const melds = [];

    // Sets: three or four of a rank. Every three-card subset of a four counts
    // too, because holding one back for a run can be the cheaper arrangement.
    for (let rank = 1; rank <= 13; rank += 1) {
        const idx = cards.map((c, i) => (c.rank === rank ? i : -1)).filter((i) => i >= 0);
        if (idx.length < 3) continue;
        melds.push(meldOf(cards, idx));
        if (idx.length === 4) {
            for (let drop = 0; drop < 4; drop += 1) {
                melds.push(meldOf(cards, idx.filter((_, k) => k !== drop)));
            }
        }
    }

    // Runs: every stretch of three or more consecutive ranks in one suit.
    for (let suit = 0; suit < 4; suit += 1) {
        const bySuit = cards
            .map((c, i) => ({ c, i }))
            .filter((e) => e.c.suit === suit)
            .sort((a, b) => a.c.rank - b.c.rank);
        for (let start = 0; start < bySuit.length; start += 1) {
            const run = [bySuit[start]];
            for (let next = start + 1; next < bySuit.length; next += 1) {
                const prev = run[run.length - 1].c.rank;
                if (bySuit[next].c.rank === prev + 1) {
                    run.push(bySuit[next]);
                    if (run.length >= 3) melds.push(meldOf(cards, run.map((e) => e.i)));
                } else if (bySuit[next].c.rank > prev + 1) {
                    break;
                }
            }
        }
    }
    return melds;
}

function meldOf(cards, indices) {
    let mask = 0;
    for (const i of indices) mask |= 1 << i;
    return { mask, cards: indices.map((i) => cards[i]) };
}

// The arrangement of a hand that leaves the least valuable deadwood.
function bestMeldSolution(cards) {
    const melds = candidateMelds(cards);
    const values = cards.map(cardValue);
    const total = values.reduce((a, b) => a + b, 0);

    let bestSaved = -1;
    let bestChoice = [];

    const saveOf = (mask) => {
        let saved = 0;
        for (let i = 0; i < cards.length; i += 1) if (mask & (1 << i)) saved += values[i];
        return saved;
    };

    (function search(from, usedMask, saved, chosen) {
        if (saved > bestSaved) {
            bestSaved = saved;
            bestChoice = chosen.slice();
        }
        for (let m = from; m < melds.length; m += 1) {
            const meld = melds[m];
            if (usedMask & meld.mask) continue;
            chosen.push(meld);
            search(m + 1, usedMask | meld.mask, saved + saveOf(meld.mask), chosen);
            chosen.pop();
        }
    })(0, 0, 0, []);

    let usedMask = 0;
    for (const meld of bestChoice) usedMask |= meld.mask;
    const deadwood = cards.filter((_, i) => !(usedMask & (1 << i)));
    return {
        melds: bestChoice.map((m) => m.cards.slice()),
        deadwood,
        deadwoodValue: total - bestSaved,
    };
}

function isSet(meld) {
    return meld.length >= 2 && meld[0].rank === meld[1].rank;
}

// Does this odd card belong on the end of one of the knocker's melds?
function fitsMeld(card, meld) {
    if (isSet(meld)) return meld.length < 4 && card.rank === meld[0].rank;
    if (card.suit !== meld[0].suit) return false;
    const ranks = meld.map((c) => c.rank);
    return card.rank === Math.min(...ranks) - 1 || card.rank === Math.max(...ranks) + 1;
}

// Lay as much of the defender's deadwood as will go onto the knocker's melds.
function layOff(deadwoodCards, melds) {
    const working = melds.map((m) => m.slice());
    const rest = deadwoodCards.slice();
    const laidOff = [];
    let placed = true;
    while (placed) {
        placed = false;
        for (let i = 0; i < rest.length && !placed; i += 1) {
            for (const meld of working) {
                if (!fitsMeld(rest[i], meld)) continue;
                meld.push(rest[i]);
                laidOff.push(rest[i]);
                rest.splice(i, 1);
                placed = true;
                break;
            }
        }
    }
    return { laidOff, deadwood: rest, deadwoodValue: handValue(rest) };
}

// ------------------------------------------------------------------- layout
function rowRect(index, count, y) {
    const total = count * CARD_W + (count - 1) * GAP;
    const x0 = Math.round((canvas.width - total) / 2);
    return { x: x0 + index * (CARD_W + GAP), y, w: CARD_W, h: CARD_H };
}

function cardSlotRect(index) {
    return rowRect(index, Math.max(hands[0].length, 1), HAND_Y);
}

function oppSlotRect(index) {
    return rowRect(index, Math.max(hands[1].length, 1), OPP_Y);
}

function stockRect() {
    return { x: canvas.width / 2 - CARD_W - 24, y: MID_Y, w: CARD_W, h: CARD_H };
}

function discardRect() {
    return { x: canvas.width / 2 + 24, y: MID_Y, w: CARD_W, h: CARD_H };
}

function inRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// --------------------------------------------------------------- the deal
function dealHand() {
    const deck = shuffle(makeDeck());
    hands = [sortCards(deck.slice(0, HAND_SIZE)), sortCards(deck.slice(HAND_SIZE, HAND_SIZE * 2))];
    discard = [deck[HAND_SIZE * 2]];
    stock = deck.slice(HAND_SIZE * 2 + 1);
    turn = 0;
    phase = 'draw';
    selected = -1;
    justTaken = null;
    revealed = false;
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
}

function newGame() {
    scores = [0, 0];
    lastHand = null;
    dealHand();
    render();
    return true;
}

function nextHand() {
    if (phase === 'gameOver') return newGame();
    lastHand = null;
    dealHand();
    render();
    return true;
}

// Deal a known position. Cards are two-character codes; stock[0] is the next
// card drawn and the last entry of discard is the face-up card. Anything left
// out keeps a sensible default, so setupHand({ phase: 'draw' }) just redeals.
function setupHand(pos = {}) {
    const explicit = pos.player || pos.ai || pos.stock || pos.discard;
    if (!explicit) {
        dealHand();
    } else {
        hands = [
            (pos.player || []).map(parseCard),
            (pos.ai || []).map(parseCard),
        ];
        const used = new Set([...hands[0], ...hands[1]].map(cardCode));
        for (const code of [...(pos.stock || []), ...(pos.discard || [])]) used.add(code);
        const spare = makeDeck().filter((c) => !used.has(cardCode(c)));
        stock = (pos.stock || spare.slice(1)).map((c) => (typeof c === 'string' ? parseCard(c) : c));
        discard = (pos.discard || [spare[0]]).map((c) => (typeof c === 'string' ? parseCard(c) : c));
        selected = -1;
        justTaken = null;
        revealed = false;
        if (aiTimer) clearTimeout(aiTimer);
        aiTimer = null;
    }
    turn = pos.turn === undefined ? 0 : pos.turn;
    phase = pos.phase || 'draw';
    if (pos.scores) scores = pos.scores.slice();
    if (phase === 'discard' && hands[0].length) selected = hands[0].length - 1;
    render();
    return true;
}

// ------------------------------------------------------------ player moves
function drawFromStock() {
    if (phase !== 'draw' || turn !== 0 || !stock.length) return false;
    hands[0].push(stock.shift());
    phase = 'discard';
    justTaken = null;
    selected = hands[0].length - 1;
    render();
    return true;
}

function takeDiscard() {
    if (phase !== 'draw' || turn !== 0 || !discard.length) return false;
    const card = discard.pop();
    hands[0].push(card);
    phase = 'discard';
    justTaken = cardCode(card);
    selected = hands[0].length - 1;
    render();
    return true;
}

function canDiscard(index) {
    const card = hands[0][index];
    if (phase !== 'discard' || turn !== 0 || !card) return false;
    return justTaken !== cardCode(card);
}

function discardAt(index) {
    if (!canDiscard(index)) return false;
    throwCard(0, index);
    selected = -1;
    justTaken = null;
    if (stock.length <= WASH_AT) {
        washHand();
    } else {
        turn = 1;
        phase = 'draw';
        scheduleAi();
    }
    render();
    return true;
}

function canKnockWith(index) {
    if (!canDiscard(index)) return false;
    const rest = hands[0].filter((_, i) => i !== index);
    return bestMeldSolution(rest).deadwoodValue <= KNOCK_MAX;
}

function knockWith(index) {
    if (!canKnockWith(index)) return false;
    throwCard(0, index);
    selected = -1;
    justTaken = null;
    endHand(0);
    render();
    return true;
}

function throwCard(player, index) {
    const [card] = hands[player].splice(index, 1);
    discard.push(card);
    return card;
}

function selectCard(index) {
    if (index < 0 || index >= hands[0].length) return false;
    selected = index;
    render();
    return true;
}

function playerDeadwood() {
    return bestMeldSolution(hands[0]).deadwoodValue;
}

// --------------------------------------------------------------- the finish
function endHand(knocker) {
    const defender = 1 - knocker;
    const kSol = bestMeldSolution(hands[knocker]);
    const dSol = bestMeldSolution(hands[defender]);
    const gin = kSol.deadwoodValue === 0;
    const laid = gin
        ? { laidOff: [], deadwood: dSol.deadwood, deadwoodValue: dSol.deadwoodValue }
        : layOff(dSol.deadwood, kSol.melds);

    let winner;
    let points;
    let undercut = false;
    if (gin) {
        winner = knocker;
        points = laid.deadwoodValue + GIN_BONUS;
    } else if (laid.deadwoodValue > kSol.deadwoodValue) {
        winner = knocker;
        points = laid.deadwoodValue - kSol.deadwoodValue;
    } else {
        undercut = true;
        winner = defender;
        points = kSol.deadwoodValue - laid.deadwoodValue + UNDERCUT_BONUS;
    }

    scores[winner] += points;
    lastHand = {
        wash: false,
        knocker,
        gin,
        undercut,
        winner,
        points,
        knockerDeadwood: kSol.deadwoodValue,
        defenderDeadwoodBefore: dSol.deadwoodValue,
        defenderDeadwood: laid.deadwoodValue,
        laidOff: laid.laidOff.map(cardCode),
    };
    revealed = true;
    phase = scores[winner] >= TARGET ? 'gameOver' : 'handOver';
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
}

function washHand() {
    lastHand = {
        wash: true,
        knocker: null,
        gin: false,
        undercut: false,
        winner: null,
        points: 0,
        knockerDeadwood: bestMeldSolution(hands[0]).deadwoodValue,
        defenderDeadwoodBefore: bestMeldSolution(hands[1]).deadwoodValue,
        defenderDeadwood: bestMeldSolution(hands[1]).deadwoodValue,
        laidOff: [],
    };
    revealed = true;
    phase = 'handOver';
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
}

// -------------------------------------------------------------- the computer

// How much of a meld a card is already part of: a partner of the same rank,
// or a neighbour one or two ranks away in the same suit. A card with no
// partners is the cheapest one to let go of.
function partnerCount(card, hand) {
    let partners = 0;
    for (const other of hand) {
        if (other === card) continue;
        if (other.rank === card.rank) partners += 2;
        else if (other.suit === card.suit && Math.abs(other.rank - card.rank) === 1) partners += 2;
        else if (other.suit === card.suit && Math.abs(other.rank - card.rank) === 2) partners += 1;
    }
    return partners;
}

// The discard that leaves the cheapest deadwood. Ties keep the cards that are
// closest to melding, and of those let the dearest card go.
function bestDiscardFor(hand, forbiddenCode) {
    let best = null;
    for (let i = 0; i < hand.length; i += 1) {
        if (forbiddenCode && cardCode(hand[i]) === forbiddenCode) continue;
        const rest = hand.filter((_, j) => j !== i);
        const sol = bestMeldSolution(rest);
        const candidate = {
            index: i,
            deadwood: sol.deadwoodValue,
            partners: partnerCount(hand[i], hand),
            value: cardValue(hand[i]),
            sol,
        };
        const better =
            !best ||
            candidate.deadwood < best.deadwood ||
            (candidate.deadwood === best.deadwood &&
                (candidate.partners < best.partners ||
                    (candidate.partners === best.partners && candidate.value > best.value)));
        if (better) best = candidate;
    }
    return best;
}

function meldsInclude(melds, card) {
    return melds.some((meld) => meld.some((c) => c.rank === card.rank && c.suit === card.suit));
}

// The whole of the computer's turn, in one call, so the suite never has to
// wait on animation: the on-screen delay is only a timeout in front of this.
function aiStep() {
    if (phase !== 'draw' || turn !== 1) return false;
    const up = discard[discard.length - 1];
    let takenCode = null;

    // Take the face-up card when it lands in a meld; otherwise draw blind.
    const wantsUp = up && meldsInclude(bestMeldSolution([...hands[1], up]).melds, up);
    if (wantsUp) {
        const card = discard.pop();
        hands[1].push(card);
        takenCode = cardCode(card);
    } else if (stock.length) {
        hands[1].push(stock.shift());
    } else {
        washHand();
        render();
        return true;
    }

    phase = 'discard';
    const choice = bestDiscardFor(hands[1], takenCode);
    const chosenCard = hands[1][choice.index];
    hands[1] = sortCards(hands[1]);
    throwCard(1, hands[1].findIndex((c) => c.rank === chosenCard.rank && c.suit === chosenCard.suit));

    if (choice.deadwood <= KNOCK_MAX) {
        endHand(1);
    } else if (stock.length <= WASH_AT) {
        washHand();
    } else {
        turn = 0;
        phase = 'draw';
        justTaken = null;
        selected = -1;
    }
    render();
    return true;
}

function scheduleAi() {
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = setTimeout(() => {
        aiTimer = null;
        aiStep();
    }, AI_DELAY);
}

// ------------------------------------------------------------------ drawing
function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawCardFace(card, rect, dim) {
    roundRect(rect.x, rect.y, rect.w, rect.h, 7);
    ctx.fillStyle = dim ? '#e6e2d8' : '#fdfbf4';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#4b4336';
    ctx.stroke();

    const red = card.suit === 1 || card.suit === 2;
    ctx.fillStyle = red ? '#b1263a' : '#23201c';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(RANKS[card.rank - 1], rect.x + 6, rect.y + 5);
    ctx.font = '17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(SUIT_GLYPHS[card.suit], rect.x + 6, rect.y + 26);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(SUIT_GLYPHS[card.suit], rect.x + rect.w / 2 + 6, rect.y + rect.h / 2 + 14);
}

function drawCardBack(rect) {
    roundRect(rect.x, rect.y, rect.w, rect.h, 7);
    const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
    grad.addColorStop(0, '#2f5d8a');
    grad.addColorStop(1, '#1d3c5c');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#13263a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    roundRect(rect.x + 7, rect.y + 7, rect.w - 14, rect.h - 14, 4);
    ctx.stroke();
}

function drawEmptySlot(rect, label) {
    roundRect(rect.x, rect.y, rect.w, rect.h, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.setLineDash([]);
    if (label) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
    }
}

function drawTable() {
    const grad = ctx.createRadialGradient(canvas.width / 2, 250, 60, canvas.width / 2, 250, 560);
    grad.addColorStop(0, '#2d6a4a');
    grad.addColorStop(1, '#17402d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    roundRect(14, 14, canvas.width - 28, canvas.height - 28, 16);
    ctx.stroke();
}

function label(text, x, y, align = 'center', colour = 'rgba(255,255,255,0.75)') {
    ctx.fillStyle = colour;
    ctx.font = '13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

function render() {
    drawTable();

    // Once a hand is over, ring the defender's cards that were laid off onto
    // the knocker's melds, so the scoring explains itself.
    const laidOff = revealed && lastHand && !lastHand.wash ? new Set(lastHand.laidOff) : null;
    const defender = lastHand && !lastHand.wash ? 1 - lastHand.knocker : -1;

    // The computer's hand: face down until the hand is over.
    label(revealed ? "Computer's hand" : 'Computer', canvas.width / 2, OPP_Y + CARD_H + 16);
    hands[1].forEach((card, i) => {
        const rect = oppSlotRect(i);
        if (!revealed) {
            drawCardBack(rect);
            return;
        }
        drawCardFace(card, rect, false);
        if (defender === 1 && laidOff && laidOff.has(cardCode(card))) ringCard(rect);
    });
    if (revealed) markMelds(hands[1], oppSlotRect, OPP_Y + CARD_H + 2);

    // Stock and discard.
    const sr = stockRect();
    if (stock.length) drawCardBack(sr);
    else drawEmptySlot(sr, 'empty');
    label(`Stock ${stock.length}`, sr.x + sr.w / 2, sr.y + sr.h + 16);

    const dr = discardRect();
    if (discard.length) drawCardFace(discard[discard.length - 1], dr, false);
    else drawEmptySlot(dr, 'discard');
    label('Discard', dr.x + dr.w / 2, dr.y + dr.h + 16);

    // Your hand, with the melds of your best arrangement banded underneath.
    hands[0].forEach((card, i) => {
        const rect = cardSlotRect(i);
        const lifted = i === selected ? { ...rect, y: rect.y - RAISE } : rect;
        drawCardFace(card, lifted, false);
        if (defender === 0 && laidOff && laidOff.has(cardCode(card))) ringCard(lifted);
        if (i === selected) {
            ctx.strokeStyle = '#ffd98a';
            ctx.lineWidth = 2.5;
            roundRect(lifted.x - 2, lifted.y - 2, lifted.w + 4, lifted.h + 4, 8);
            ctx.stroke();
        }
    });
    markMelds(hands[0], cardSlotRect, HAND_Y + CARD_H + 10);

    const sol = bestMeldSolution(hands[0]);
    label(
        sol.deadwoodValue === 0
            ? 'Your hand: gin — every card melded'
            : `Your hand: deadwood ${sol.deadwoodValue}`,
        canvas.width / 2,
        HAND_Y + CARD_H + 34,
        'center',
        '#e8f3ea'
    );

    updateHud();
    updateControls();
    updateStatus();
    updateOverlay();
}

// A gold ring: this card was laid off onto the knocker's melds.
function ringCard(rect) {
    ctx.strokeStyle = '#e0b45c';
    ctx.lineWidth = 2.5;
    roundRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, 8);
    ctx.stroke();
}

// A coloured band under each meld of a hand's best arrangement.
function markMelds(hand, rectAt, y) {
    const sol = bestMeldSolution(hand);
    sol.melds.forEach((meld, m) => {
        for (const card of meld) {
            const i = hand.findIndex((c) => c.rank === card.rank && c.suit === card.suit);
            if (i < 0) continue;
            const rect = rectAt(i);
            ctx.fillStyle = MELD_COLOURS[m % MELD_COLOURS.length];
            ctx.fillRect(rect.x + 4, y, rect.w - 8, 4);
        }
    });
}

// --------------------------------------------------------------------- HUD
function text(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
}

function updateHud() {
    text('your-score', scores[0]);
    text('opp-score', scores[1]);
    text('stock-count', stock.length);
    text('deadwood', bestMeldSolution(hands[0]).deadwoodValue);
    text('target', TARGET);
}

function updateControls() {
    const yourTurn = turn === 0 && (phase === 'draw' || phase === 'discard');
    const drawing = yourTurn && phase === 'draw';
    const discarding = yourTurn && phase === 'discard';
    document.getElementById('btn-stock').disabled = !drawing || !stock.length;
    document.getElementById('btn-take').disabled = !drawing || !discard.length;
    document.getElementById('btn-discard').disabled = !discarding || !canDiscard(selected);
    document.getElementById('btn-knock').disabled = !discarding || !canKnockWith(selected);
}

function updateStatus() {
    const up = discard.length ? describe(discard[discard.length - 1]) : 'nothing';
    let message;
    if (phase === 'gameOver') {
        message = scores[0] >= TARGET
            ? `You win the match ${scores[0]}-${scores[1]}. Press New match to play again.`
            : `The computer takes the match ${scores[1]}-${scores[0]}. Press New match to play again.`;
    } else if (phase === 'handOver') {
        message = handSummary();
    } else if (turn === 1) {
        message = 'The computer is thinking…';
    } else if (phase === 'draw') {
        message = `Your turn — draw from the stock or take the ${up}.`;
    } else {
        const knockable = canKnockWith(selected);
        message = knockable
            ? 'Throw this card away — or knock with it and end the hand.'
            : 'Now throw a card away.';
    }
    text('status', message);
}

function describe(card) {
    const names = {
        A: 'ace', T: 'ten', J: 'jack', Q: 'queen', K: 'king',
    };
    const rank = RANKS[card.rank - 1];
    const suits = ['spades', 'hearts', 'diamonds', 'clubs'];
    return `${names[rank] || rank} of ${suits[card.suit]}`;
}

function handSummary() {
    if (!lastHand) return '';
    if (lastHand.wash) return 'The stock ran out — the hand is washed out, no score.';
    const who = lastHand.knocker === 0 ? 'You' : 'The computer';
    const winner = lastHand.winner === 0 ? 'you' : 'the computer';
    if (lastHand.gin) return `${who} went gin — ${lastHand.points} points to ${winner}.`;
    if (lastHand.undercut) return `${who} knocked and was undercut — ${lastHand.points} points to ${winner}.`;
    return `${who} knocked — ${lastHand.points} points to ${winner}.`;
}

function updateOverlay() {
    const overlay = document.getElementById('overlay');
    const over = phase === 'handOver' || phase === 'gameOver';
    overlay.classList.toggle('visible', over);
    if (!over) return;

    const title = document.getElementById('overlay-title');
    const sub = document.getElementById('overlay-sub');
    const next = document.getElementById('btn-next');
    if (phase === 'gameOver') {
        title.textContent = scores[0] >= TARGET ? 'You win the match!' : 'The computer wins the match';
        next.textContent = 'New match';
    } else if (lastHand && lastHand.wash) {
        title.textContent = 'Hand washed out';
        next.textContent = 'Next hand';
    } else if (lastHand && lastHand.gin) {
        title.textContent = lastHand.knocker === 0 ? 'Gin! You knocked clean' : 'Gin to the computer';
        next.textContent = 'Next hand';
    } else if (lastHand) {
        title.textContent = lastHand.knocker === 0
            ? (lastHand.undercut ? 'You knocked — and were undercut' : 'You knocked')
            : (lastHand.undercut ? 'The computer knocked — you undercut it' : 'The computer knocked');
        next.textContent = 'Next hand';
    }
    sub.textContent = overlayDetail();
}

function overlayDetail() {
    if (!lastHand) return '';
    if (lastHand.wash) {
        return `Two cards left in the stock and nobody knocked, so nothing is scored. The match stands at ${scores[0]}-${scores[1]}.`;
    }
    const parts = [];
    parts.push(`Knocker's deadwood ${lastHand.knockerDeadwood}, defender's ${lastHand.defenderDeadwood}`);
    if (lastHand.laidOff.length) {
        parts.push(`laid off ${lastHand.laidOff.join(', ')} — ringed in gold — from ${lastHand.defenderDeadwoodBefore}`);
    }
    if (lastHand.gin) parts.push(`gin bonus ${GIN_BONUS}`);
    if (lastHand.undercut) parts.push(`undercut bonus ${UNDERCUT_BONUS}`);
    parts.push(`${lastHand.points} points to ${lastHand.winner === 0 ? 'you' : 'the computer'}`);
    return `${parts.join(' · ')}. Match: you ${scores[0]}, computer ${scores[1]}.`;
}

// ------------------------------------------------------------------- input
function canvasPoint(event) {
    const box = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - box.left) * (canvas.width / box.width),
        y: (event.clientY - box.top) * (canvas.height / box.height),
    };
}

canvas.addEventListener('click', (event) => {
    if (turn !== 0 || (phase !== 'draw' && phase !== 'discard')) return;
    const { x, y } = canvasPoint(event);

    if (inRect(x, y, stockRect())) {
        drawFromStock();
        return;
    }
    if (inRect(x, y, discardRect())) {
        takeDiscard();
        return;
    }
    for (let i = hands[0].length - 1; i >= 0; i -= 1) {
        const rect = cardSlotRect(i);
        const hit = i === selected ? { ...rect, y: rect.y - RAISE, h: rect.h + RAISE } : rect;
        if (!inRect(x, y, hit)) continue;
        if (i === selected && phase === 'discard') discardAt(i);
        else selectCard(i);
        return;
    }
});

document.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'n' || key === 'N') {
        newGame();
        return;
    }
    if (phase === 'handOver') {
        if (key === 'Enter' || key === ' ') nextHand();
        return;
    }
    if (phase === 'gameOver' || turn !== 0) return;

    if (key === 's' || key === 'S') drawFromStock();
    else if (key === 't' || key === 'T') takeDiscard();
    else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        selectCard(Math.min(hands[0].length - 1, selected < 0 ? 0 : selected + 1));
    } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        selectCard(Math.max(0, selected < 0 ? 0 : selected - 1));
    } else if (key === 'Enter' || key === ' ') {
        if (selected >= 0) discardAt(selected);
    } else if (key === 'k' || key === 'K') {
        if (selected >= 0) knockWith(selected);
    } else {
        return;
    }
    event.preventDefault();
});

document.getElementById('btn-stock').addEventListener('click', () => drawFromStock());
document.getElementById('btn-take').addEventListener('click', () => takeDiscard());
document.getElementById('btn-discard').addEventListener('click', () => discardAt(selected));
document.getElementById('btn-knock').addEventListener('click', () => knockWith(selected));
document.getElementById('btn-new').addEventListener('click', () => newGame());
document.getElementById('btn-next').addEventListener('click', () => nextHand());

// ------------------------------------------------------------------- start
newGame();
