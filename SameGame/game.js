// ---------------------------------------------------------------------------
// Harvest Heaps: state, drawing and input. The rules are in rules.js.
// Plain scripts, not modules, so the tests can reach the state as globals.
// ---------------------------------------------------------------------------
'use strict';

const SAVE_KEY = 'harvestheaps-progress';
const MIN_SIZE = 200;
const MAX_SIZE = 720;
const FIT_CHECK_MS = 150;
const SETTLE_MS = 240;   // how long the crops take to fall
const END_PAUSE_MS = 700; // so the last pick is seen before the message covers it

// Every crop has its own shape as well as its own colour.
const KINDS = [
    { name: 'wheat', tile: '#e8b430', draw: drawWheat },
    { name: 'grapes', tile: '#6d43b5', draw: drawGrapes },
    { name: 'olives', tile: '#a9cf5c', draw: drawOlives },
    { name: 'pomegranates', tile: '#f08a80', draw: drawPomegranate },
    { name: 'figs', tile: '#3f93d6', draw: drawFig },
    { name: 'honey', tile: '#f6efdc', draw: drawHoney },
];

const el = id => document.getElementById(id);
const canvas = el('canvas');
const ctx = canvas.getContext('2d');
const wrap = el('wrap');
const overlay = el('overlay');
const btnStart = el('btn-start');
const btnAgain = el('btn-again');
const btnClose = el('btn-close');

let state = 'idle';     // 'idle' | 'playing' | 'done'
let menuOpen = false;   // the list of harvests is covering whatever is underneath
let stage = 1;
let deal = null;        // { board, plan, id } as dealt
let board = null;
let score = 0;
let past = [];          // { board, score } before each pick
let hint = null;        // a cell of the heap to pick next
let hinted = false;     // a hint was used on this deal
let note = '';          // stands in for the harvest's name until the next action
let hover = null;       // { r, c } under the mouse
let cursor = { r: 0, c: 0, shown: false }; // the keyboard's marker
let endTimer = 0;
let viewSize = 400;
let progress = loadProgress();

const hintedDeals = new Set(); // so reopening the same deal does not lift the limit
const routes = new Map();      // board -> the next cell on a known way to clear it

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------
function canPlay() {
    return state === 'playing' && !menuOpen;
}

function startStage(n) {
    openDeal(n, STAGES[n - 1].seed);
}

function newDeal() {
    if (canPlay()) openDeal(stage, 1 + Math.floor(Math.random() * 0x7fffffff));
}

function openDeal(n, seed) {
    stage = n;
    deal = { ...dealHarvest(STAGES[n - 1], seed), id: `${n}:${seed}` };
    hinted = hintedDeals.has(deal.id);
    routes.clear();
    learnRoute(deal.board, deal.plan);
    restart();
    announce(`Harvest ${n}, ${STAGES[n - 1].name}.`);
}

function restart() {
    clearTimeout(endTimer);
    board = deal.board;
    score = 0;
    past = [];
    state = 'playing';
    menuOpen = false;
    cursor = { r: board.length - 1, c: 0, shown: false };
    settling = null;
    overlay.classList.remove('visible');
    changed();
}

function resetDeal() {
    if (canPlay()) restart();
}

/** Picks the heap at (r, c). Nothing happens on a gap or a lone crop. */
function gather(r, c) {
    if (!canPlay()) return;
    const next = pick(board, r, c);
    if (!next) return;
    const points = pointsFor(next.taken.length);
    past.push({ board, score });
    settling = { t: 0, from: next.from, taken: next.taken, kind: board[r][c], points, at: [r, c] };
    board = next.board;
    score += points;
    if (!hasMoves(board)) finish();
    keepCursorOnCrops();
    changed();
}

function finish() {
    state = 'done';
    const left = countLeft(board);
    if (left === 0) score += CLEAR_BONUS;
    const stars = starsFor(left, STAGES[stage - 1].spare, hinted);
    if (stars) {
        const i = stage - 1;
        progress.best[i] = Math.max(progress.best[i], score);
        progress.stars[i] = Math.max(progress.stars[i], stars);
        saveProgress();
    }
    endTimer = setTimeout(showEnd, END_PAUSE_MS);
}

function canUndo() {
    return state !== 'idle' && !menuOpen && past.length > 0;
}

function undo() {
    if (!canUndo()) return;
    clearTimeout(endTimer);
    ({ board, score } = past.pop());
    state = 'playing';
    settling = null;
    overlay.classList.remove('visible');
    keepCursorOnCrops();
    changed();
}

/** Remembers the next pick for every board along a way that clears `b`. */
function learnRoute(b, way) {
    for (const at of way) {
        routes.set(boardKey(b), at);
        b = pick(b, at[0], at[1]).board;
    }
}

function showHint() {
    if (!canPlay()) return;
    const key = boardKey(board);
    if (!routes.has(key)) {
        const way = findRoute(board);
        if (way) learnRoute(board, way);
    }
    changed();
    hint = routes.get(key) || null;
    if (hint) {
        hinted = true;
        hintedDeals.add(deal.id);
        announce(`Hint: ${KINDS[board[hint[0]][hint[1]]].name}, row ${hint[0] + 1}, column ${hint[1] + 1}.`);
    } else {
        note = 'No way found to gather it all from here. Try Undo.';
        announce(note);
        refresh();
    }
}

// ---------------------------------------------------------------------------
// The overlay: title, result and the list of harvests
// ---------------------------------------------------------------------------
function showOverlay({ title, stars = '', main = '', sub = '', start = '', again = false, list = false }) {
    el('overlay-title').textContent = title;
    el('overlay-stars').textContent = stars;
    el('overlay-score').textContent = main;
    el('overlay-sub').textContent = sub;
    btnStart.textContent = start;
    btnStart.hidden = !start;
    btnAgain.hidden = !again;
    btnClose.hidden = !list;
    el('levels').hidden = !list;
    overlay.classList.add('visible');
    refresh();
}

function starText(n) {
    return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function showTitle() {
    const done = progress.stars.every(Boolean);
    showOverlay({
        title: 'Harvest Heaps',
        main: '“Honour the LORD with thy substance, and with the firstfruits of all thine increase.” — Proverbs\u00a03:9',
        sub: 'Pick two or more of one crop that touch, and they are gathered in. The rest fall into the gap. Bigger heaps score far more. Leave as little as you can.',
        start: done ? 'Choose a harvest' : progress.stars[0] ? 'Continue' : 'Begin',
    });
}

function showEnd() {
    const s = STAGES[stage - 1];
    const left = countLeft(board);
    const stars = starsFor(left, s.spare, hinted);
    const last = stage === STAGES.length;
    showOverlay(stars ? {
        title: left ? 'The harvest is in' : 'Every last one gathered',
        stars: starText(stars),
        main: `“${s.verse}” — ${s.ref.replaceAll(' ', '\u00a0')}`,
        sub: `${left ? `${left} left over. ` : ''}Score ${score}.${!left && hinted ? ' With a hint, two stars is the most.' : ''}`,
        start: last ? 'See all twelve' : 'Next harvest',
        again: left > 0,
    } : {
        title: 'Some is left in the field',
        main: `${left} left over. ${s.spare} or fewer will do.`,
        sub: 'Every field can be gathered to the last. Take back a pick or two, or start it again.',
        start: 'Start again',
        again: true,
    });
    announce(`${el('overlay-title').textContent}. ${left} left over, score ${score}.`);
}

function goOn() {
    if (menuOpen || !overlay.classList.contains('visible')) return;
    if (state === 'idle') {
        if (progress.stars.every(Boolean)) showStages();
        else startStage(stage);
    } else if (!starsFor(countLeft(board), STAGES[stage - 1].spare, hinted)) {
        restart();
    } else if (stage < STAGES.length) {
        startStage(stage + 1);
    } else {
        showStages();
    }
}

function showStages() {
    if (state === 'done' && !overlay.classList.contains('visible')) return; // the result comes first
    menuOpen = true;
    const open = unlocked();
    el('levels').replaceChildren(...STAGES.map((s, i) => {
        const b = document.createElement('button');
        const stars = progress.stars[i];
        const small = document.createElement('small');
        small.textContent = starText(stars);
        b.type = 'button';
        b.append(String(i + 1), small);
        b.disabled = i >= open;
        b.title = `${s.name}, ${s.ref}`;
        b.setAttribute('aria-label', `${i + 1}, ${s.name}, ${b.disabled ? 'not open yet' : `${stars} of 3 stars`}`);
        b.classList.toggle('now', i === stage - 1);
        b.addEventListener('click', () => startStage(i + 1));
        return b;
    }));
    showOverlay({ title: 'Twelve harvests', list: true });
}

function closeStages() {
    if (!menuOpen) return;
    menuOpen = false;
    if (state === 'idle') showTitle();
    else if (state === 'done') showEnd();
    else overlay.classList.remove('visible');
    refresh();
}

// ---------------------------------------------------------------------------
// Saved progress. Anything unreadable counts as not yet gathered, and the game
// plays on without saving if the browser refuses storage.
// ---------------------------------------------------------------------------
function loadProgress() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { /* start afresh */ }
    const at = (name, i) => (raw && Array.isArray(raw[name]) ? raw[name][i] : 0);
    const out = { best: [], stars: [] };
    STAGES.forEach((_, i) => {
        const best = at('best', i);
        const stars = at('stars', i);
        const ok = Number.isInteger(best) && best >= 0 && Number.isInteger(stars) && stars >= 1 && stars <= 3;
        out.best.push(ok ? best : 0);
        out.stars.push(ok ? stars : 0);
    });
    return out;
}

function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (_) { /* play on */ }
}

/** The highest harvest that may be opened: the first one not yet brought in. */
function unlocked() {
    const i = progress.stars.findIndex(s => !s);
    return i < 0 ? STAGES.length : i + 1;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function announce(text) {
    el('announce').textContent = text;
}

/** After anything that changes the board: old hints and notes no longer apply. */
function changed() {
    hint = null;
    note = '';
    refresh();
}

function refresh() {
    const s = STAGES[stage - 1];
    el('level').textContent = `${stage} / ${STAGES.length}`;
    el('left').textContent = countLeft(board);
    el('goal').textContent = `≤ ${s.spare}`;
    el('score').textContent = score;
    el('best').textContent = progress.stars[stage - 1] ? progress.best[stage - 1] : '—';
    el('board-name').textContent = note || `${s.name} · ${s.ref}`;
    el('btn-undo').disabled = !canUndo();
    for (const id of ['hint', 'reset', 'new']) el(`btn-${id}`).disabled = !canPlay();
    canvas.classList.toggle('on-heap', previewPoints() > 0);
    dirty = true;
}

// ---------------------------------------------------------------------------
// Fitting the window. The canvas is a square of `viewSize` CSS pixels, as large
// as the window allows once everything around it has been measured.
// ---------------------------------------------------------------------------
let lastFitKey = '';
let lastFitCheck = -Infinity;

function fitBoard() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    wrap.classList.toggle('side', side);
    const pad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    let availW = innerWidth - 24;
    let availH = innerHeight - pad - 24;
    if (side) {
        availW -= 230 + 16; // the column beside the board
    } else {
        for (const child of wrap.children) {
            const cs = getComputedStyle(child);
            if (child === el('stage') || cs.display === 'none' || cs.position === 'absolute') continue;
            availH -= child.offsetHeight + 8;
        }
    }
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(Math.min(availW, availH))));
    const dpr = window.devicePixelRatio || 1;
    const key = `${size} ${side} ${dpr}`;
    if (key === lastFitKey) return;
    lastFitKey = key;
    viewSize = size;
    canvas.width = canvas.height = Math.round(size * dpr);
    document.documentElement.style.setProperty('--s', size + 'px');
    draw();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
let dirty = true;
let settling = null; // the last pick, while its crops are still falling. Only for show.
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function geometry() {
    const rows = board.length;
    const cols = board[0].length;
    const margin = viewSize * 0.015;
    const cell = (viewSize - margin * 2) / Math.max(rows, cols);
    return { cell, x0: (viewSize - cols * cell) / 2, y0: viewSize - margin - rows * cell };
}

function cellCentre(r, c) {
    const { cell, x0, y0 } = geometry();
    return { x: x0 + (c + 0.5) * cell, y: y0 + (r + 0.5) * cell };
}

function cellAt(x, y) {
    const { cell, x0, y0 } = geometry();
    const r = Math.floor((y - y0) / cell);
    const c = Math.floor((x - x0) / cell);
    return r >= 0 && r < board.length && c >= 0 && c < board[0].length ? { r, c } : null;
}

/** What the heap under the mouse (or the keyboard's marker) is worth, or 0. */
function previewPoints() {
    const at = pointedAt();
    return at ? pointsFor(groupAt(board, at.r, at.c).length) : 0;
}

function pointedAt() {
    if (!canPlay()) return null;
    return cursor.shown ? cursor : hover;
}

// Each crop is drawn once per size and then copied.
const sprites = new Map();
let spriteSize = 0;

function sprite(kind, px) {
    if (px !== spriteSize) {
        sprites.clear();
        spriteSize = px;
    }
    if (!sprites.has(kind)) {
        const c = document.createElement('canvas');
        c.width = c.height = px;
        const g = c.getContext('2d');
        g.scale(px / 100, px / 100); // crops are drawn on a 100 × 100 square
        g.fillStyle = KINDS[kind].tile;
        g.beginPath();
        g.roundRect(4, 4, 92, 92, 18);
        g.fill();
        g.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        g.lineWidth = 3;
        g.stroke();
        g.lineCap = g.lineJoin = 'round';
        KINDS[kind].draw(g);
        sprites.set(kind, c);
    }
    return sprites.get(kind);
}

function dot(g, x, y, rx, ry, colour, turn = 0) {
    g.fillStyle = colour;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    g.fill();
}

function line(g, colour, width, points) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
}

function drawWheat(g) {
    line(g, '#7a4a0c', 5, [[50, 86], [50, 40]]);
    for (const y of [30, 45, 60]) {
        dot(g, 36, y, 7, 13, '#7a4a0c', -0.6);
        dot(g, 64, y, 7, 13, '#7a4a0c', 0.6);
    }
    dot(g, 50, 22, 7, 12, '#7a4a0c');
}

function drawGrapes(g) {
    line(g, '#d8f0a0', 5, [[50, 28], [50, 14]]);
    dot(g, 63, 19, 12, 6, '#b7dd6e', -0.3);
    for (const [x, y] of [[30, 38], [50, 38], [70, 38], [40, 55], [60, 55], [50, 72]]) {
        dot(g, x, y, 11, 11, '#dcc4ff');
        dot(g, x - 3, y - 4, 3, 3, '#ffffff');
    }
}

function drawOlives(g) {
    line(g, '#3c5a16', 5, [[18, 28], [82, 22]]);
    dot(g, 30, 17, 13, 5, '#3c5a16', -0.5);
    dot(g, 66, 34, 13, 5, '#3c5a16', 0.6);
    dot(g, 36, 60, 14, 20, '#3a4a10', 0.15);
    dot(g, 66, 66, 13, 18, '#3a4a10', -0.15);
    dot(g, 31, 52, 3, 6, '#d5e8a0', 0.2);
    dot(g, 61, 58, 3, 6, '#d5e8a0', -0.1);
}

function drawPomegranate(g) {
    g.fillStyle = '#9c1525';
    g.beginPath();
    for (const [x, y] of [[36, 12], [44, 22], [50, 12], [56, 22], [64, 12], [60, 34], [40, 34]]) g.lineTo(x, y);
    g.fill();
    dot(g, 50, 57, 30, 29, '#9c1525');
    dot(g, 50, 60, 17, 17, '#ffd9d2');
    for (const [x, y] of [[43, 54], [57, 54], [50, 66], [50, 51]]) dot(g, x, y, 5, 6, '#c81f35');
}

function drawFig(g) {
    g.fillStyle = '#2b1547';
    g.beginPath();
    g.moveTo(50, 12);
    g.bezierCurveTo(56, 34, 84, 42, 80, 66);
    g.bezierCurveTo(76, 92, 24, 92, 20, 66);
    g.bezierCurveTo(16, 42, 44, 34, 50, 12);
    g.fill();
    for (const side of [-1, 1]) line(g, '#8f6fc4', 3, [[50 + side * 6, 38], [50 + side * 15, 60], [50 + side * 10, 80]]);
}

function drawHoney(g) {
    for (const [x, y] of [[50, 29], [32, 60], [68, 60]]) {
        g.fillStyle = '#e2860f';
        g.strokeStyle = '#8f4a00';
        g.lineWidth = 4;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = Math.PI / 6 + i * Math.PI / 3;
            g.lineTo(x + 20 * Math.cos(a), y + 20 * Math.sin(a));
        }
        g.closePath();
        g.fill();
        g.stroke();
    }
}

/** Outlines a whole heap, leaving out the edges between its own crops. */
function outline(heap, colour, dashed) {
    const { cell } = geometry();
    const inside = new Set(heap.map(([r, c]) => r + ',' + c));
    ctx.beginPath();
    for (const [r, c] of heap) {
        const { x, y } = cellCentre(r, c);
        const h = cell / 2;
        for (const [dr, dc, ax, ay, bx, by] of [
            [-1, 0, -h, -h, h, -h], [1, 0, -h, h, h, h], [0, -1, -h, -h, -h, h], [0, 1, h, -h, h, h],
        ]) {
            if (inside.has((r + dr) + ',' + (c + dc))) continue;
            ctx.moveTo(x + ax, y + ay);
            ctx.lineTo(x + bx, y + by);
        }
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, cell * 0.08);
    ctx.setLineDash(dashed ? [cell * 0.2, cell * 0.17] : []);
    ctx.strokeStyle = colour;
    ctx.stroke();
    ctx.setLineDash([]);
}

function label(text, x, y, alpha) {
    const size = Math.max(16, viewSize * 0.045);
    ctx.font = `700 ${size}px "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2 + size * 0.4;
    x = Math.max(half + 2, Math.min(viewSize - half - 2, x));
    y = Math.max(size * 0.8, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(16, 22, 9, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x - half, y - size * 0.7, half * 2, size * 1.4, size * 0.4);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(text, x, y + size * 0.05);
    ctx.globalAlpha = 1;
}

function draw() {
    const k = canvas.width / viewSize;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#10160a';
    ctx.fillRect(0, 0, viewSize, viewSize);

    const { cell } = geometry();
    const px = Math.max(1, Math.round(cell * k));
    const put = (kind, x, y, scale = 1) => {
        const s = cell * scale;
        ctx.drawImage(sprite(kind, px), x - s / 2, y - s / 2, s, s);
    };
    const t = settling ? settling.t : 1;
    const ease = 1 - (1 - t) * (1 - t);

    if (t < 1) for (const [r, c] of settling.taken) {
        const p = cellCentre(r, c);
        put(settling.kind, p.x, p.y, 1 - ease);
    }
    board.forEach((row, r) => row.forEach((v, c) => {
        if (v === null) return;
        const p = cellCentre(r, c);
        const was = t < 1 && settling.from[r][c];
        if (was) {
            const q = cellCentre(was[0], was[1]);
            p.x = q.x + (p.x - q.x) * ease;
            p.y = q.y + (p.y - q.y) * ease;
        }
        put(v, p.x, p.y);
    }));

    if (hint) outline(groupAt(board, hint[0], hint[1]), '#ffffff', true);
    const at = pointedAt();
    if (at && t >= 1) {
        const heap = groupAt(board, at.r, at.c);
        if (cursor.shown && heap.length) outline([[at.r, at.c]], '#7fd4ff', false);
        if (heap.length > 1) {
            outline(heap, cursor.shown ? '#7fd4ff' : '#fff6d8', false);
            const top = heap.reduce((a, b) => (b[0] < a[0] ? b : a));
            const p = cellCentre(top[0], top[1]);
            label('+' + pointsFor(heap.length), p.x, p.y - cell * 0.75, 1);
        }
    }
    if (t < 1) {
        const p = cellCentre(settling.at[0], settling.at[1]);
        label('+' + settling.points, p.x, p.y - cell * 0.5 * ease, 1 - t * t);
    }
}

let lastTime = 0;
function loop(now) {
    const dt = Math.min(50, now - lastTime);
    lastTime = now;
    // The touch layer and a phone's address bar change the room there is
    // without always firing a resize event, so look again now and then.
    if (now - lastFitCheck >= FIT_CHECK_MS) {
        lastFitCheck = now;
        fitBoard();
    }
    if (settling) {
        settling.t += calm.matches ? 1 : dt / SETTLE_MS;
        if (settling.t >= 1) settling = null;
        dirty = true;
    }
    if (dirty) {
        dirty = false;
        draw();
    }
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function moveCursor(dr, dc) {
    if (cursor.shown) {
        const r = cursor.r + dr;
        const c = cursor.c + dc;
        // Crops always rest on the ground and against the left, so the only
        // gaps are above and to the right.
        if (board[r] && c >= 0 && c < board[0].length) {
            cursor.r = r;
            cursor.c = c;
            keepCursorOnCrops();
        }
    }
    cursor.shown = true;
    refresh();
}

/** Drops the marker down, or brings it left, onto the nearest crop. */
function keepCursorOnCrops() {
    const ground = board[board.length - 1];
    while (cursor.c > 0 && ground[cursor.c] === null) cursor.c--;
    while (cursor.r < board.length - 1 && board[cursor.r][cursor.c] === null) cursor.r++;
}

function cellUnder(e) {
    const rect = canvas.getBoundingClientRect();
    return cellAt((e.clientX - rect.left) * viewSize / rect.width, (e.clientY - rect.top) * viewSize / rect.height);
}

canvas.addEventListener('click', e => {
    const at = cellUnder(e);
    if (!at) return;
    cursor.shown = false;
    gather(at.r, at.c);
});

// Only a mouse hovers; a finger would leave its mark behind.
canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    hover = cellUnder(e);
    cursor.shown = false;
    refresh();
});
canvas.addEventListener('pointerleave', () => {
    hover = null;
    refresh();
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const KEYS = { u: undo, h: showHint, r: resetDeal, n: newDeal };

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) {
        if (!canPlay()) return;
        e.preventDefault();
        moveCursor(arrow[0], arrow[1]);
        return;
    }
    const go = e.key === 'Enter' || e.key === ' ';
    if (go && e.target.closest && e.target.closest('button')) return; // the button's own key
    if (go) e.preventDefault();
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (go) {
        if (!canPlay()) goOn();
        else if (cursor.shown) gather(cursor.r, cursor.c);
        else moveCursor(0, 0); // show where the marker is before it can pick
    } else if (key === 'l') {
        if (menuOpen) closeStages();
        else showStages();
    } else if (key === 'escape') {
        closeStages();
    } else if (Object.hasOwn(KEYS, key)) {
        KEYS[key]();
    }
});

function onClick(button, action) {
    button.addEventListener('click', e => {
        // A mouse or finger must not leave the button holding Enter and Space.
        if (e.detail > 0) button.blur();
        action();
    });
}
onClick(btnStart, goOn);
onClick(btnAgain, undo);
onClick(btnClose, closeStages);
onClick(el('btn-undo'), undo);
onClick(el('btn-hint'), showHint);
onClick(el('btn-reset'), resetDeal);
onClick(el('btn-new'), newDeal);
onClick(el('btn-stages'), () => (menuOpen ? closeStages() : showStages()));

window.addEventListener('resize', fitBoard);

// --- Init ------------------------------------------------------------------
stage = unlocked();
board = dealHarvest(STAGES[stage - 1], STAGES[stage - 1].seed).board;
showTitle();
fitBoard();
requestAnimationFrame(loop);
