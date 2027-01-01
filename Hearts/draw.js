// Hearts: the layout of the table, and drawing it. Everything is in CSS
// pixels; fitTable() in ui.js backs the canvas with device pixels.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The last character asks for the plain symbol, not a phone's colour emoji.
const SUIT_GLYPH = { S: '♠\uFE0E', H: '♥\uFE0E', D: '♦\uFE0E', C: '♣\uFE0E' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const CARD_RATIO = 1.42;   // height ÷ width
const MARGIN = 8;
const LABEL_H = 18;
const MAX_CARD_W = 92;
const MIN_CARD_W = 24;
const GOOD_SLICE = 40;     // enough of an overlapped card to tap

const view = { w: 0, h: 0 };
let L = null;              // the layout in use

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/** The biggest cards that fit `w` × `h` with the hand in this many rows. */
function layoutRows(w, h, rows) {
    const perRow = Math.ceil(13 / rows);
    for (let cardW = MAX_CARD_W; ; cardW--) {
        const cardH = Math.round(cardW * CARD_RATIO);
        const spacing = Math.min(cardW + 6, Math.floor((w - 2 * MARGIN - cardW) / (perRow - 1)));
        const rowGap = Math.round(cardH * 0.1);
        const handTop = h - MARGIN - rows * cardH - (rows - 1) * rowGap;

        const backW = Math.max(18, Math.min(44, Math.round(cardW * 0.55)));
        const backH = Math.round(backW * CARD_RATIO);
        const northShown = Math.round(backH * 0.6);   // the other hands are tucked
        const sideShown = Math.round(backW * 0.6);    // under the edge of the table

        // What is left in the middle is for the trick, two cards deep.
        const top = northShown + LABEL_H + 4;
        const youLabelY = handTop - 6 - LABEL_H / 2;
        const bottom = youLabelY - LABEL_H / 2;
        const trickGap = Math.max(4, Math.round(cardW * 0.1));
        const trickH = Math.min(cardH, Math.floor((bottom - top - trickGap) / 2));
        const trickW = Math.round(trickH / CARD_RATIO);

        const fits = spacing >= cardW * (rows === 1 ? 0.5 : 0.72)
            && trickH >= cardH * 0.7
            && 3 * trickW + 2 * trickGap + 2 * sideShown <= w;
        if (fits || cardW === MIN_CARD_W) {
            return {
                rows, perRow, cardW, cardH, spacing, rowGap, handTop, backW, backH, northShown, sideShown,
                top, bottom, mid: Math.round((top + bottom) / 2), youLabelY, labelH: LABEL_H, trickW, trickH, trickGap,
            };
        }
    }
}

/** One row of cards, unless that leaves too little of each to tap and two rows leave more. */
function layoutFor(w, h) {
    const one = layoutRows(w, h, 1);
    if (one.spacing >= GOOD_SLICE) return one;
    const two = layoutRows(w, h, 2);
    return two.spacing > one.spacing ? two : one;
}

/** Where each of your cards is. */
function handLayout() {
    const rows = [];
    for (let i = 0; i < hands[0].length; i += L.perRow) rows.push(hands[0].slice(i, i + L.perRow));
    const height = rows.length * L.cardH + (rows.length - 1) * L.rowGap;
    const top = view.h - MARGIN - height;
    return rows.flatMap((row, r) => {
        const left = Math.round((view.w - (row.length - 1) * L.spacing - L.cardW) / 2);
        return row.map((card, i) => ({
            card,
            last: i === row.length - 1,
            x: left + i * L.spacing,
            y: top + r * (L.cardH + L.rowGap)
                - (selectedCards.includes(cardName(card)) ? Math.round(L.cardH * 0.18) : 0),
        }));
    });
}

/** The middle of the part of a card that the next one does not cover: where the tests click. */
function handCardCentre(code) {
    const spot = handLayout().find((s) => cardName(s.card) === code);
    if (!spot) return null;
    const shown = spot.last ? L.cardW : Math.min(L.spacing, L.cardW);
    return { x: spot.x + shown / 2, y: spot.y + L.cardH / 2 };
}

/** The card of yours at a point, or null. A later card lies over the one before. */
function cardAt(x, y) {
    const spot = handLayout().reverse()
        .find((s) => x >= s.x && x <= s.x + L.cardW && y >= s.y && y <= s.y + L.cardH);
    return spot ? spot.card : null;
}

/** Where each player's card to the trick goes. */
function trickSpots() {
    const middle = Math.round((view.w - L.trickW) / 2);
    const aside = L.trickW + L.trickGap;
    const half = Math.round(L.trickGap / 2);
    const level = Math.round(L.mid - L.trickH / 2);
    return {
        0: { x: middle, y: L.mid + half },
        1: { x: middle - aside, y: level },
        2: { x: middle, y: L.mid - half - L.trickH },
        3: { x: middle + aside, y: level },
    };
}

/** West's and East's hands: a column down each edge, squeezed to the space above yours. */
function sideStack(player) {
    const count = hands[player].length;
    const room = L.bottom - L.top - LABEL_H;
    const spacing = Math.max(2, Math.min(Math.round(L.backW * 0.45), Math.floor((room - L.backW) / 12)));
    const height = count ? (count - 1) * spacing + L.backW : 0;
    return {
        x: player === 1 ? L.sideShown - L.backH : view.w - L.sideShown,
        top: Math.round(L.top + LABEL_H + (room - height) / 2),
        spacing,
        height,
    };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function box(x, y, w, h, r) {
    ctx.beginPath();
    // Not roundRect(), which iPhones have only had since iOS 16.
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawBack(x, y, w, h) {
    box(x, y, w, h, 5);
    ctx.fillStyle = '#7d2b3a';
    ctx.fill();
    ctx.strokeStyle = '#3f121b';
    ctx.lineWidth = 1;
    ctx.stroke();
    box(x + 3, y + 3, w - 6, h - 6, 3);
    ctx.strokeStyle = '#d6a0a8';
    ctx.stroke();
}

function drawFace(card, x, y, w, h, { ring = '', dim = false } = {}) {
    box(x, y, w, h, Math.round(w * 0.1));
    ctx.fillStyle = dim ? '#c9cbc4' : '#fffdf7';
    ctx.fill();
    ctx.strokeStyle = ring || '#8d9189';
    ctx.lineWidth = ring ? 4 : 1;
    ctx.stroke();

    const red = card.suit === 'H' || card.suit === 'D';
    ctx.fillStyle = dim ? (red ? '#a06a6a' : '#70736d') : red ? '#c0202b' : '#171a1c';
    const middle = x + w * 0.24;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(w * 0.34)}px ${FONT}`;
    ctx.fillText(card.rank === 10 ? '10' : cardName(card)[0], middle, y + h * 0.16);
    ctx.font = `${Math.round(w * 0.34)}px ${FONT}`;
    ctx.fillText(SUIT_GLYPH[card.suit], middle, y + h * 0.37);
    ctx.font = `${Math.round(w * 0.6)}px ${FONT}`;
    ctx.fillText(SUIT_GLYPH[card.suit], x + w * 0.62, y + h * 0.7);
}

function drawLabel(text, x, y, { active = false, align = 'center' } = {}) {
    ctx.font = `${active ? 700 : 400} 13px ${FONT}`;
    ctx.fillStyle = active ? '#ffd479' : '#c9d8cf';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

function drawOthers() {
    const active = (p) => state === 'playing' && turn === p && !holdingTrick();
    const count = hands[2].length;
    const step = Math.round(L.backW * 0.5);
    const left = Math.round((view.w - (count - 1) * step - L.backW) / 2);
    for (let i = 0; i < count; i++) drawBack(left + i * step, L.northShown - L.backH, L.backW, L.backH);
    drawLabel('North', view.w / 2, L.northShown + 4 + LABEL_H / 2, { active: active(2) });

    for (const p of [1, 3]) {
        const { x, top, spacing } = sideStack(p);
        for (let i = 0; i < hands[p].length; i++) drawBack(x, top + i * spacing, L.backH, L.backW);
        drawLabel(SEATS[p], p === 1 ? 6 : view.w - 6, top - LABEL_H / 2 - 2, { active: active(p), align: p === 1 ? 'left' : 'right' });
    }
}

function drawTrick() {
    const shown = holdingTrick() ? lastTrick : { plays: trick };
    const spots = trickSpots();
    for (const { player, card } of shown.plays) {
        const { x, y } = spots[player];
        drawFace(card, x, y, L.trickW, L.trickH, { ring: player === shown.winner ? '#ffc94d' : '' });
    }
}

function drawHand() {
    const choosing = yourTurn();
    const legal = choosing ? legalPlays(0) : [];
    handLayout().forEach(({ card, x, y }, i) => {
        drawFace(card, x, y, L.cardW, L.cardH, {
            ring: i === cursor ? '#4aa8ff' : selectedCards.includes(cardName(card)) ? '#ffc94d' : '',
            dim: choosing && !legal.some((c) => sameCard(c, card)),
        });
    });
    if (state !== 'playing') return;
    drawLabel('You', view.w / 2, L.youLabelY, { active: choosing });
    drawLabel(heartsBroken ? 'Hearts broken' : 'Hearts not broken', view.w - 8, L.youLabelY, { align: 'right' });
}

function draw() {
    if (!L) return;
    const scale = canvas.width / view.w;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const felt = ctx.createRadialGradient(view.w / 2, view.h / 2, 30, view.w / 2, view.h / 2, Math.max(view.w, view.h) / 1.5);
    felt.addColorStop(0, '#1f5b45');
    felt.addColorStop(1, '#10301f');
    ctx.fillStyle = felt;
    ctx.fillRect(0, 0, view.w, view.h);
    if (state === 'ready') return;
    drawOthers();
    drawTrick();
    drawHand();
}
