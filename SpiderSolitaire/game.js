// ---------------------------------------------------------------------------
// Spider Solitaire — the two-deck patience on an HTML5 canvas.
//
// 104 cards, ten tableau columns, eight King-to-Ace suit sequences to finish.
// A run of same-suit descending cards moves as one; it lands on any card one
// rank higher, or on an empty column. The stock deals a row of ten at a time,
// but never while a column stands empty. Difficulty is the number of suits the
// two decks are built from: 1, 2 or 4.
//
// A single classic (non-module) script so the game state and the rule
// functions are reachable from the Playwright tests as globals, mirroring the
// other card games in this repo.
// ---------------------------------------------------------------------------

const ALL_SUITS = ['S', 'H', 'D', 'C'];
const SUIT_SYMBOL = { C: '♣', D: '♦', H: '♥', S: '♠' };
const RED = new Set(['H', 'D']);
const SUIT_CHOICES = [2, 4, 1];          // the order the Suits button cycles in

// --- Layout ---
const CARD_W = 66;
const CARD_H = 92;
const COL_GAP = 7;
const MARGIN = 10;
const TOP_Y = 12;                         // finished pile / stock row
const TABLEAU_Y = TOP_Y + CARD_H + 18;    // first tableau card row
const FAN_UP = 26;                        // offset between fanned face-up cards
const FAN_DOWN = 12;                      // offset between face-down cards
const DONE_FAN = 26;                      // offset between finished sequences

const COL_X = Array.from({ length: 10 }, (_, i) => MARGIN + i * (CARD_W + COL_GAP));
const DONE_X = MARGIN;
const DONE_FAN_X = MARGIN + CARD_W + 12;   // finished sequences fan from here
const STOCK_X = COL_X[9];

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const movesEl = document.getElementById('moves');
const suitsEl = document.getElementById('suits');
const stockEl = document.getElementById('stock');
const bestEl = document.getElementById('best');
const gameEl = document.getElementById('game');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnNew = document.getElementById('btn-new');
const btnUndo = document.getElementById('btn-undo');
const btnDeal = document.getElementById('btn-deal');
const btnSuits = document.getElementById('btn-suits');

// --- State ---
let tableau, stock, completed, moves, selection, history, state, suitCount, gameNo, best;

// ---------------------------------------------------------------------------
// Cards & dealing
// ---------------------------------------------------------------------------

function cardColor(card) {
    return RED.has(card.suit) ? 'red' : 'black';
}

function rankLabel(rank) {
    return { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[rank] || String(rank);
}

// The 104-card pack for a difficulty: 8 copies of each rank, spread over
// `suits` suits (1 suit -> eight spade packs, 4 suits -> two full decks).
function buildDeck(suits) {
    const deck = [];
    const copies = 8 / suits;
    for (let c = 0; c < copies; c++)
        for (const suit of ALL_SUITS.slice(0, suits))
            for (let rank = 1; rank <= 13; rank++)
                deck.push({ rank, suit, faceUp: false });
    return deck;
}

// Deal a fully deterministic board with a linear-congruential shuffle keyed by
// a game number, so a game number always reproduces the same layout.
function dealGame(seed, suits) {
    gameNo = seed;
    suitCount = suits || suitCount || 2;

    let st = seed >>> 0;
    const rnd = () => {
        st = (Math.imul(st, 214013) + 2531011) >>> 0;
        return (st >>> 16) & 0x7fff;
    };

    const deck = buildDeck(suitCount);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = rnd() % (i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    tableau = Array.from({ length: 10 }, () => []);
    for (let col = 0; col < 10; col++) {
        const n = col < 4 ? 6 : 5;
        for (let i = 0; i < n; i++) tableau[col].push(deck.pop());
    }
    for (const col of tableau) col[col.length - 1].faceUp = true;
    stock = deck;                      // the remaining 50 cards, face down

    completed = [];
    history = [];
    moves = 0;
    selection = null;
    state = 'running';

    overlay.classList.remove('visible');
    updateHud();
    render();
}

function newGame() {
    dealGame(Math.floor(Math.random() * 1_000_000) + 1, suitCount);
}

function setSuits(suits) {
    suitCount = suits;
    newGame();
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

function topOf(col) {
    return col.length ? col[col.length - 1] : null;
}

// Descending cards of one suit (K Q J ... of spades). A single card counts.
function isRun(cards) {
    for (let i = 1; i < cards.length; i++) {
        if (cards[i].suit !== cards[i - 1].suit) return false;
        if (cards[i].rank !== cards[i - 1].rank - 1) return false;
    }
    return cards.length > 0;
}

// Can the cards from index `k` to the end of column `col` be picked up?
function movableRun(col, k) {
    const cards = tableau[col];
    if (k < 0 || k >= cards.length) return false;
    const run = cards.slice(k);
    return run.every(c => c.faceUp) && isRun(run);
}

// A column takes a card if it is empty, or if its face-up top card is exactly
// one rank higher. In Spider the suit does not matter when putting cards down.
function tableauAccepts(card, col) {
    const t = topOf(tableau[col]);
    if (!t) return true;
    return t.faceUp && t.rank === card.rank + 1;
}

function score() {
    return 500 - moves + 100 * completed.length;
}

function isWon() {
    return completed.length === 8;
}

function dealsLeft() {
    return Math.ceil(stock.length / 10);
}

// Standard rule: no dealing onto an empty column.
function canDeal() {
    return state === 'running' && stock.length >= 10 && tableau.every(c => c.length > 0);
}

// ---------------------------------------------------------------------------
// History (undo)
// ---------------------------------------------------------------------------

function snapshot() {
    return {
        tableau: tableau.map(col => col.map(c => ({ ...c }))),
        stock: stock.map(c => ({ ...c })),
        completed: completed.slice(),
        moves,
    };
}

function pushHistory() {
    history.push(snapshot());
    if (history.length > 400) history.shift();
}

function undo() {
    if (!history.length) return false;
    const snap = history.pop();
    tableau = snap.tableau;
    stock = snap.stock;
    completed = snap.completed;
    moves = snap.moves;
    selection = null;
    if (state === 'won') state = 'running';
    overlay.classList.remove('visible');
    updateHud();
    render();
    return true;
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

// Gather every finished King-to-Ace same-suit sequence sitting at the foot of a
// column. Returns how many were gathered.
function collectCompleted() {
    let gathered = 0;
    for (let col = 0; col < tableau.length; col++) {
        let found = true;
        while (found) {
            found = false;
            const cards = tableau[col];
            if (cards.length < 13) break;
            const tail = cards.slice(cards.length - 13);
            if (tail[0].rank === 13 && tail[12].rank === 1 && tail.every(c => c.faceUp) && isRun(tail)) {
                tableau[col] = cards.slice(0, cards.length - 13);
                completed.push(tail[0].suit);
                const t = topOf(tableau[col]);
                if (t) t.faceUp = true;
                gathered++;
                found = true;
            }
        }
    }
    return gathered;
}

function afterAction() {
    moves++;
    collectCompleted();
    updateHud();
    render();
    if (state !== 'won' && isWon()) { winGame(); return; }
    if (state === 'running' && !canDeal() && !hasMove())
        showOverlay('No Moves Left', `${score()} points`,
            'Undo to try another line, or start a new game', 'New Game');
}

// Move the run starting at card `k` of column `from` onto column `to`.
function moveRun(from, k, to) {
    if (state !== 'running') return false;
    if (from === to) return false;
    if (!movableRun(from, k)) return false;
    const run = tableau[from].slice(k);
    if (!tableauAccepts(run[0], to)) return false;

    pushHistory();
    tableau[from] = tableau[from].slice(0, k);
    for (const c of run) tableau[to].push(c);
    const t = topOf(tableau[from]);
    if (t) t.faceUp = true;
    selection = null;
    afterAction();
    return true;
}

// Deal one face-up card onto every column.
function dealRow() {
    if (!canDeal()) return false;
    pushHistory();
    const row = stock.splice(stock.length - 10, 10);
    for (let col = 0; col < 10; col++) {
        row[col].faceUp = true;
        tableau[col].push(row[col]);
    }
    selection = null;
    afterAction();
    return true;
}

// Where would the run at (col, k) best go? Same suit first, then any column
// that fits, then an empty one — but never from one empty-making move to an
// empty column, which achieves nothing.
function bestDestination(col, k) {
    if (!movableRun(col, k)) return -1;
    const card = tableau[col][k];
    const emptiesSource = k === 0;
    let sameSuit = -1, anyFit = -1, empty = -1;
    for (let to = 0; to < tableau.length; to++) {
        if (to === col || !tableauAccepts(card, to)) continue;
        const t = topOf(tableau[to]);
        if (!t) {
            if (!emptiesSource && empty === -1) empty = to;
        } else if (t.suit === card.suit) {
            if (sameSuit === -1) sameSuit = to;
        } else if (anyFit === -1) {
            anyFit = to;
        }
    }
    if (sameSuit !== -1) return sameSuit;
    if (anyFit !== -1) return anyFit;
    return empty;
}

// Is any move left? (bestDestination ignores pointless empty-to-empty moves.)
function hasMove() {
    for (let col = 0; col < tableau.length; col++) {
        const cards = tableau[col];
        for (let k = cards.length - 1; k >= 0; k--) {
            if (!movableRun(col, k)) break;
            if (bestDestination(col, k) !== -1) return true;
        }
    }
    return false;
}

function autoMove(col, k) {
    const to = bestDestination(col, k);
    if (to === -1) return false;
    return moveRun(col, k, to);
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function winGame() {
    state = 'won';
    const s = score();
    if (best === null || s > best) {
        best = s;
        localStorage.setItem('spider-best', best);
    }
    updateHud();
    showOverlay('You Win!', `${s} points in ${moves} moves`, 'Click New Game to play again', 'New Game');
}

function showOverlay(title, scoreText, sub, btn) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = btn;
    overlay.classList.add('visible');
}

function updateHud() {
    scoreEl.textContent = score();
    movesEl.textContent = moves;
    suitsEl.textContent = suitCount;
    stockEl.textContent = dealsLeft();
    bestEl.textContent = best === null ? '—' : best;
    gameEl.textContent = gameNo ? gameNo : '—';
    btnSuits.textContent = `Suits: ${suitCount}`;
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

// Vertical offsets of every card in a column, squeezed so a long column still
// fits the canvas.
function cardOffsets(col) {
    const cards = tableau[col];
    const steps = [0];
    for (let i = 1; i < cards.length; i++)
        steps.push(cards[i - 1].faceUp ? FAN_UP : FAN_DOWN);
    const total = steps.reduce((a, b) => a + b, 0);
    const room = canvas.height - TABLEAU_Y - CARD_H - 6;
    const scale = total > room && total > 0 ? room / total : 1;
    const offsets = [];
    let y = 0;
    for (const s of steps) { y += s * scale; offsets.push(y); }
    return offsets;
}

function cardY(col, k) {
    return TABLEAU_Y + (cardOffsets(col)[k] || 0);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function drawSlot(x, y, label) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, CARD_W, CARD_H, 8);
    ctx.stroke();
    if (label) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.font = '600 22px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + CARD_W / 2, y + CARD_H / 2);
    }
    ctx.restore();
}

function drawBack(x, y) {
    ctx.save();
    ctx.fillStyle = '#1f3a66';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, CARD_W - 1, CARD_H - 1, 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(165,214,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = -CARD_H; i < CARD_W; i += 9) {
        ctx.beginPath();
        ctx.moveTo(Math.max(x + 4, x + i), y + 4 + Math.max(0, -i));
        ctx.lineTo(Math.min(x + CARD_W - 4, x + i + CARD_H), y + CARD_H - 4 - Math.max(0, i + CARD_H - CARD_W));
        ctx.stroke();
    }
    ctx.restore();
}

function drawCard(x, y, card, highlighted, clipped) {
    ctx.save();
    const h = clipped || CARD_H;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, CARD_W - 1, CARD_H - 1, 8);
    ctx.fillStyle = '#f7f7f2';
    ctx.fill();
    ctx.strokeStyle = highlighted ? '#facc15' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = highlighted ? 3 : 1;
    ctx.stroke();

    const color = cardColor(card) === 'red' ? '#c81e1e' : '#1a1a1a';
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.fillText(rankLabel(card.rank), x + 6, y + 5);
    ctx.font = '15px "Segoe UI", sans-serif';
    ctx.fillText(SUIT_SYMBOL[card.suit], x + CARD_W - 20, y + 6);

    if (h > 40) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '34px "Segoe UI", sans-serif';
        ctx.fillText(SUIT_SYMBOL[card.suit], x + CARD_W / 2, y + CARD_H / 2 + 6);
    }
    ctx.restore();
}

function inSelection(col, k) {
    return !!selection && selection.col === col && k >= selection.k;
}

// While a run is held, which columns would take it?
function isDropTarget(col) {
    if (!selection || col === selection.col) return false;
    const card = tableau[selection.col][selection.k];
    return !!card && tableauAccepts(card, col);
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!tableau) return;

    // Finished sequences: a progress slot, then the gathered Kings fanned out.
    drawSlot(DONE_X, TOP_Y, `${completed.length}/8`);
    completed.forEach((suit, i) => {
        drawCard(DONE_FAN_X + i * DONE_FAN, TOP_Y, { rank: 13, suit }, false);
    });

    // The stock, on the right: one card back per deal still to come.
    if (stock.length === 0) {
        drawSlot(STOCK_X, TOP_Y);
    } else {
        for (let i = 0; i < dealsLeft(); i++) drawBack(STOCK_X - i * 5, TOP_Y - i * 2);
    }

    // The ten columns.
    for (let col = 0; col < tableau.length; col++) {
        const cards = tableau[col];
        if (cards.length === 0) {
            drawSlot(COL_X[col], TABLEAU_Y);
            continue;
        }
        const offsets = cardOffsets(col);
        for (let k = 0; k < cards.length; k++) {
            const y = TABLEAU_Y + offsets[k];
            const step = k + 1 < cards.length ? offsets[k + 1] - offsets[k] : CARD_H;
            if (cards[k].faceUp) drawCard(COL_X[col], y, cards[k], inSelection(col, k), step);
            else drawBack(COL_X[col], y);
        }
    }

    // Columns that would take the held run, marked on top of everything.
    for (let col = 0; col < tableau.length; col++) {
        if (!isDropTarget(col)) continue;
        const cards = tableau[col];
        const y = cards.length ? TABLEAU_Y + cardOffsets(col)[cards.length - 1] : TABLEAU_Y;
        ctx.save();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.setLineDash([7, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(COL_X[col] - 2, y - 2, CARD_W + 4, CARD_H + 4, 10);
        ctx.stroke();
        ctx.restore();
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function hitTest(x, y) {
    if (y >= TOP_Y - 10 && y <= TOP_Y + CARD_H && x >= STOCK_X - 20 && x <= STOCK_X + CARD_W)
        return { zone: 'stock' };

    for (let col = 0; col < tableau.length; col++) {
        if (x < COL_X[col] || x > COL_X[col] + CARD_W) continue;
        if (y < TABLEAU_Y) return null;
        const cards = tableau[col];
        if (cards.length === 0) return { zone: 't', col, k: 0 };
        const offsets = cardOffsets(col);
        for (let k = cards.length - 1; k >= 0; k--) {
            const top = TABLEAU_Y + offsets[k];
            const h = k === cards.length - 1 ? CARD_H : offsets[k + 1] - offsets[k];
            if (y >= top && y <= top + h) return { zone: 't', col, k };
        }
        // Below the pile: still that column, aimed at its last card.
        return { zone: 't', col, k: cards.length - 1 };
    }
    return null;
}

function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
    };
}

function handleClick(x, y) {
    if (state !== 'running') return;
    const hit = hitTest(x, y);
    if (!hit) { selection = null; render(); return; }

    if (hit.zone === 'stock') { selection = null; dealRow(); return; }

    if (!selection) {
        if (movableRun(hit.col, hit.k)) selection = { col: hit.col, k: hit.k };
        render();
        return;
    }

    const src = selection;
    selection = null;
    if (hit.col !== src.col) moveRun(src.col, src.k, hit.col);
    render();
}

function handleDoubleClick(x, y) {
    if (state !== 'running') return;
    const hit = hitTest(x, y);
    selection = null;
    if (hit && hit.zone === 't') autoMove(hit.col, hit.k);
    render();
}

canvas.addEventListener('click', e => {
    const { x, y } = canvasPos(e);
    handleClick(x, y);
});

canvas.addEventListener('dblclick', e => {
    const { x, y } = canvasPos(e);
    handleDoubleClick(x, y);
});

document.addEventListener('keydown', e => {
    if (state !== 'running') { newGame(); e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (k === 'u') undo();
    else if (k === 'd') dealRow();
    else if (k === 'n') newGame();
});

btnStart.addEventListener('click', newGame);
btnNew.addEventListener('click', newGame);
btnUndo.addEventListener('click', () => { if (state !== 'idle') undo(); });
btnDeal.addEventListener('click', () => dealRow());
btnSuits.addEventListener('click', () => {
    const i = SUIT_CHOICES.indexOf(suitCount);
    setSuits(SUIT_CHOICES[(i + 1) % SUIT_CHOICES.length]);
});

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

const storedBest = localStorage.getItem('spider-best');
best = storedBest === null ? null : parseInt(storedBest, 10);
tableau = Array.from({ length: 10 }, () => []);
stock = [];
completed = [];
history = [];
moves = 0;
selection = null;
suitCount = 2;
gameNo = 0;
state = 'idle';
updateHud();
render();
