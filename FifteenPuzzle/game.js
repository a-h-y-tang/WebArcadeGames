// ---------------------------------------------------------------------------
// Story Mosaic: slide the tiles until the picture is whole.
//
// `board` is a flat array, row by row: 0 is the gap, and tile n belongs at
// index n - 1. Pictures 1 to 12 come from scenes.js; scene 0 is Classic 15,
// the plain numbered puzzle. Hints come from solver.js.
//
// The names below are left global so the Playwright tests can drive the same
// code the buttons use.
// ---------------------------------------------------------------------------
const PROGRESS_KEY = 'storymosaic-progress';
const BOARD_KEY = 'storymosaic-board';
const CLASSIC_MOVES_KEY = 'fifteen-best-moves'; // from the old 15 Puzzle, kept
const CLASSIC_TIME_KEY = 'fifteen-best-time';
const CLASSIC_SIZE = 4;
const SLIDE_MS = 110;
const WIN_PAUSE_MS = 1600;  // time to see the whole picture before the overlay
const MIN_SIZE = 200;
const MAX_SIZE = 760;
const SIDE_COLUMN = 230;
const FIT_CHECK_MS = 150;

const el = id => document.getElementById(id);
const wrap = el('wrap');
const stage = el('stage');
const canvas = el('canvas');
const ctx = canvas.getContext('2d');
const overlay = el('overlay');

// --- State ------------------------------------------------------------------
let scene = 1;          // 1..12, or 0 for Classic 15
let size = 3;
let par = 0;
let board = [];
let startBoard = [];
let blankIndex = 0;
let moves = 0;          // tiles slid
let trail = [];         // where the gap was before each slide, for undo
let elapsedMs = 0;
let state = 'ready';    // 'ready' (title screen) | 'playing' | 'won'
let menuOpen = false;
let peeking = false;
let hint = null;        // index of the tile to press
let plan = null;        // the rest of the solution the hints are following
let hinted = false;     // a hint was used on this board
let resumed = false;    // the board on the title screen was left half finished
let lastStars = 0;
let winTimer = 0;
let viewSize = 400;
let progress = loadProgress();

const canPlay = () => state === 'playing' && !menuOpen;

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------
const rowOf = i => Math.floor(i / size);
const colOf = i => i % size;

function isSolved() {
    return board.every((v, i) => v === (i + 1) % board.length);
}

/** A tile can slide when it shares a row or a column with the gap. */
function canSlide(i) {
    return i >= 0 && i < board.length && i !== blankIndex
        && (rowOf(i) === rowOf(blankIndex) || colOf(i) === colOf(blankIndex));
}

/** The step along the board from the gap towards cell `i`, which must be in line. */
function stepTo(i) {
    const along = rowOf(i) === rowOf(blankIndex) ? 1 : size;
    return i > blankIndex ? along : -along;
}

/** Moves one tile, beside the gap, into it. No counting. */
function rawSlide(i) {
    board[blankIndex] = board[i];
    board[i] = 0;
    blankIndex = i;
}

/** Moves the gap to `i`, sliding every tile between. Returns the cells pressed. */
function slideLine(i) {
    const step = stepTo(i);
    const cells = [];
    while (blankIndex !== i) {
        const from = blankIndex + step;
        slides.set(blankIndex, { from, t: 0 });
        slides.delete(from);
        rawSlide(from);
        cells.push(from);
    }
    return cells;
}

/** Slides the tile at `i`, and any between it and the gap. Each counts one move. */
function slideTile(i) {
    if (!canPlay() || !canSlide(i)) return false;
    trail.push(blankIndex);
    const cells = slideLine(i);
    moves += cells.length;
    for (const c of cells) plan = plan && plan[0] === c ? plan.slice(1) : null;
    hint = null;
    peeking = false;
    if (isSolved()) win();
    else saveBoard();
    refresh();
    return true;
}

/** An arrow names the way a tile moves, so the tile comes from the other side. */
function moveByArrow(key) {
    const r = rowOf(blankIndex);
    const c = colOf(blankIndex);
    if (key === 'ArrowRight' && c > 0) return slideTile(blankIndex - 1);
    if (key === 'ArrowLeft' && c < size - 1) return slideTile(blankIndex + 1);
    if (key === 'ArrowDown' && r > 0) return slideTile(blankIndex - size);
    if (key === 'ArrowUp' && r < size - 1) return slideTile(blankIndex + size);
    return false;
}

function undo() {
    if (!canPlay() || !trail.length) return;
    moves -= slideLine(trail.pop()).length;
    hint = plan = null;
    peeking = false;
    saveBoard();
    refresh();
}

function resetBoard() {
    if (!canPlay()) return;
    dealt(startBoard);
    saveBoard();
}

function showHint() {
    if (!canPlay()) return;
    if (!plan || !plan.length) plan = Solver.quick(board, size);
    if (!plan) return;
    hint = plan[0];
    hinted = true;
    peeking = false;
    announce(`Slide tile ${board[hint]}`);
    saveBoard();
    refresh();
}

function togglePeek() {
    if (!canPlay() || !scene) return;
    peeking = !peeking;
    refresh();
}

function toggleNumbers() {
    if (menuOpen || !scene) return;
    progress.numbers = !progress.numbers;
    saveProgress();
    refresh();
}

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------
/** Lays out a board and clears everything that belonged to the last one. */
function dealt(tiles) {
    clearTimeout(winTimer);
    board = tiles.slice();
    startBoard = tiles.slice();
    size = Math.sqrt(board.length);
    blankIndex = board.indexOf(0);
    moves = 0;
    trail = [];
    elapsedMs = 0;
    hint = plan = null;
    hinted = false;
    peeking = false;
    slides.clear();
    refresh();
}

/** Deals any board, ready to play. */
function setBoard(tiles) {
    state = 'playing';
    closeOverlay();
    dealt(tiles);
}

function startScene(n) {
    scene = n;
    par = SCENES[n - 1].par;
    setBoard(SCENES[n - 1].start);
    saveBoard();
    announce(`${SCENES[n - 1].name}. ${size} by ${size}.`);
}

/** Mixes the board with legal slides, so it can always be solved. */
function shuffle(steps) {
    let last = -1;
    for (let k = 0; k < steps; k++) {
        const next = Solver.neighbours(size)[blankIndex].filter(i => i !== last);
        last = blankIndex;
        rawSlide(next[Math.floor(Math.random() * next.length)]);
    }
}

function startClassic() {
    scene = 0;
    par = 0;
    size = CLASSIC_SIZE;
    board = [...Array(size * size - 1).keys()].map(n => n + 1).concat(0);
    blankIndex = board.length - 1;
    // An odd or even count at random: each reaches only half the arrangements.
    do shuffle(400 + Math.floor(Math.random() * 2)); while (isSolved());
    setBoard(board);
    saveBoard();
}

function newGame() {
    if (!scene && !menuOpen) startClassic();
}

// ---------------------------------------------------------------------------
// Winning
// ---------------------------------------------------------------------------
/** Moves that still earn three stars: half as many again as the fewest. */
const goalFor = p => Math.ceil(p * 1.5);

function starsFor(count, p, usedHint) {
    if (count <= goalFor(p) && !usedHint) return 3;
    return count <= p * 3 ? 2 : 1;
}

function win() {
    state = 'won';
    clearBoard();
    if (scene) {
        const i = scene - 1;
        lastStars = starsFor(moves, par, hinted);
        progress.stars[i] = Math.max(progress.stars[i], lastStars);
        if (!hinted && (!progress.best[i] || moves < progress.best[i])) progress.best[i] = moves;
        saveProgress();
    } else if (!hinted) {
        keepLowest(CLASSIC_MOVES_KEY, moves);
        keepLowest(CLASSIC_TIME_KEY, Math.round(elapsedMs));
    }
    announce(scene ? `${SCENES[scene - 1].name} is whole.` : 'Solved.');
    winTimer = setTimeout(showWin, WIN_PAUSE_MS);
}

function showWin() {
    clearTimeout(winTimer);
    if (state !== 'won' || menuOpen) return;
    const count = `${moves} ${moves === 1 ? 'move' : 'moves'} · ${formatTime(elapsedMs)}`;
    if (scene) {
        const s = SCENES[scene - 1];
        const last = scene === SCENES.length;
        const all = progress.stars.every(Boolean);
        openOverlay({
            title: s.name,
            stars: '★'.repeat(lastStars) + '☆'.repeat(3 - lastStars),
            score: count + (last && all ? ' · all twelve are whole' : ''),
            sub: `${s.story} (${s.ref})`,
            button: last ? 'See the pictures' : 'Next picture',
        });
    } else {
        const time = readNumber(CLASSIC_TIME_KEY);
        openOverlay({
            title: 'Solved!',
            stars: '',
            score: count,
            sub: hinted ? 'Solved with a hint, so no record was set.' : time === null ? '' : `Fastest: ${formatTime(time)}`,
            button: 'Play again',
        });
    }
}

// ---------------------------------------------------------------------------
// Overlay: the title, the end of a board, and the list of pictures
// ---------------------------------------------------------------------------
function openOverlay({ title, stars, score, sub, button }) {
    el('overlay-title').textContent = title;
    el('overlay-stars').textContent = stars;
    el('overlay-score').textContent = score;
    el('overlay-sub').textContent = sub;
    el('btn-start').textContent = button;
    showList(false);
    overlay.classList.add('visible');
}

function closeOverlay() {
    menuOpen = false;
    overlay.classList.remove('visible');
}

function showList(on) {
    for (const id of ['overlay-title', 'overlay-stars', 'overlay-score', 'overlay-sub', 'btn-start']) el(id).hidden = on;
    el('levels').hidden = !on;
    el('menu-row').hidden = !on;
}

function showTitle() {
    openOverlay(titleText);
}
const titleText = {
    title: el('overlay-title').textContent,
    stars: '',
    score: el('overlay-score').textContent,
    sub: el('overlay-sub').textContent,
    button: el('btn-start').textContent,
};

/** Small copies of the finished pictures, painted once. */
const thumbs = [];
function thumb(i) {
    if (!thumbs[i]) thumbs[i] = `url(${paintScene(i + 1, STONES * 2).toDataURL()})`;
    return thumbs[i];
}

function showMenu() {
    if (menuOpen) return;
    clearTimeout(winTimer);
    menuOpen = true;
    const last = unlocked();
    el('levels').replaceChildren(...SCENES.map((s, i) => {
        const n = progress.stars[i];
        const isOpen = i < last;
        const b = document.createElement('button');
        b.type = 'button';
        b.disabled = !isOpen;
        b.classList.toggle('now', i === scene - 1);
        b.classList.toggle('done', n > 0);
        if (n) b.style.backgroundImage = thumb(i);
        const small = document.createElement('small');
        small.textContent = n ? '★'.repeat(n) + '☆'.repeat(3 - n) : `${s.size}×${s.size}`;
        b.append(String(i + 1), small);
        b.title = isOpen ? s.name : 'Not open yet';
        b.setAttribute('aria-label', `Picture ${i + 1}, ${isOpen ? s.name : 'locked'}` +
            (n ? `, ${n} ${n === 1 ? 'star' : 'stars'}` : ''));
        b.addEventListener('click', () => startScene(i + 1));
        return b;
    }));
    showList(true);
    overlay.classList.add('visible');
    refresh();
}

function closeMenu() {
    if (!menuOpen) return;
    closeOverlay();
    if (state === 'ready') showTitle();
    if (state === 'won') showWin();
    refresh();
}

/** The big button, and Enter. */
function goOn() {
    if (menuOpen) return;
    if (state === 'ready') {
        if (resumed) {
            state = 'playing';
            closeOverlay();
            refresh();
        } else if (progress.stars.every(Boolean)) {
            showMenu();
        } else {
            startScene(unlocked());
        }
    } else if (state === 'won') {
        if (!overlay.classList.contains('visible')) showWin();
        else if (!scene) startClassic();
        else if (scene < SCENES.length) startScene(scene + 1);
        else showMenu();
    }
}

// ---------------------------------------------------------------------------
// Saving. Anything unreadable is ignored, and the game plays on without saving
// where the browser refuses storage.
// ---------------------------------------------------------------------------
function readText(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
}

function writeText(key, text) {
    try { localStorage.setItem(key, text); } catch (_) { /* play on */ }
}

function readJson(key) {
    try { return JSON.parse(readText(key)) || {}; } catch (_) { return {}; }
}

function readNumber(key) {
    const text = readText(key);
    return /^\d+$/.test(text || '') ? Number(text) : null;
}

function keepLowest(key, value) {
    const old = readNumber(key);
    if (old === null || value < old) writeText(key, String(value));
}

function loadProgress() {
    const raw = readJson(PROGRESS_KEY);
    const at = (name, i, max) => {
        const v = Array.isArray(raw[name]) ? raw[name][i] : 0;
        return Number.isInteger(v) && v > 0 && v <= max ? v : 0;
    };
    return {
        stars: SCENES.map((_, i) => at('stars', i, 3)),
        best: SCENES.map((_, i) => at('best', i, Infinity)),
        numbers: raw.numbers !== false,
    };
}

function saveProgress() {
    writeText(PROGRESS_KEY, JSON.stringify(progress));
}

/** The highest picture that may be opened: the first one not yet finished. */
function unlocked() {
    const i = progress.stars.findIndex(s => !s);
    return i < 0 ? SCENES.length : i + 1;
}

function saveBoard() {
    if (state !== 'playing') return;
    writeText(BOARD_KEY, JSON.stringify({ scene, board, moves, elapsed: Math.round(elapsedMs), trail, hinted }));
}

function clearBoard() {
    try { localStorage.removeItem(BOARD_KEY); } catch (_) { /* play on */ }
}

/** Puts back a half-finished board if there is one and every part of it agrees. */
function restoreBoard() {
    const s = readJson(BOARD_KEY);
    if (!Number.isInteger(s.scene) || s.scene < 0 || s.scene > unlocked()) return false;
    const side = s.scene ? SCENES[s.scene - 1].size : CLASSIC_SIZE;
    const cells = side * side;
    if (!Array.isArray(s.board) || s.board.length !== cells) return false;
    for (let v = 0; v < cells; v++) if (!s.board.includes(v)) return false;
    if (!Solver.solvable(s.board, side) || !Array.isArray(s.trail) || !(s.elapsed >= 0)) return false;

    // Walk the trail back to the deal: it must fit, and count the same moves.
    dealt(s.board);
    if (isSolved()) return false;
    let count = 0;
    for (const to of s.trail.slice().reverse()) {
        if (!Number.isInteger(to) || !canSlide(to)) return false;
        count += slideLine(to).length;
    }
    if (count !== s.moves) return false;
    if (s.scene && board.some((v, i) => v !== SCENES[s.scene - 1].start[i])) return false;

    const first = board.slice();
    dealt(s.board);
    startBoard = first;
    scene = s.scene;
    par = scene ? SCENES[scene - 1].par : 0;
    moves = count;
    trail = s.trail;
    elapsedMs = s.elapsed;
    hinted = s.hinted === true;
    return true;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function announce(text) {
    el('announce').textContent = text;
}

function formatTime(ms) {
    const total = Math.floor(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function setText(id, text) {
    const node = el(id);
    if (node.textContent !== text) node.textContent = text;
}

function refresh() {
    const s = scene ? SCENES[scene - 1] : null;
    const best = s ? progress.best[scene - 1] : readNumber(CLASSIC_MOVES_KEY);
    setText('level', s ? `${scene} / ${SCENES.length}` : 'Classic');
    setText('moves', String(moves));
    setText('goal', s ? String(goalFor(par)) : '—');
    setText('best', best ? String(best) : '—');
    setText('time', formatTime(elapsedMs));
    setText('scene-name', s ? `${s.name} · ${s.ref}` : 'Classic 15 · put the numbers in order');
    wrap.classList.toggle('classic', !s);
    el('btn-peek').hidden = el('btn-numbers').hidden = !s;
    el('btn-new').hidden = Boolean(s);
    el('btn-peek').setAttribute('aria-pressed', String(peeking));
    el('btn-numbers').setAttribute('aria-pressed', String(progress.numbers));
    el('btn-undo').disabled = !canPlay() || !trail.length;
    el('btn-reset').disabled = !canPlay() || !trail.length;
    el('btn-hint').disabled = el('btn-peek').disabled = !canPlay();
    el('btn-new').disabled = el('btn-numbers').disabled = menuOpen;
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
        availW -= SIDE_COLUMN + 16;
    } else {
        for (const child of wrap.children) {
            const cs = getComputedStyle(child);
            if (child === stage || cs.display === 'none' || cs.position === 'absolute') continue;
            availH -= child.offsetHeight + 8;
        }
    }
    const next = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(Math.min(availW, availH))));
    const dpr = window.devicePixelRatio || 1;
    const key = `${next} ${side} ${dpr}`;
    if (key === lastFitKey) return;
    lastFitKey = key;
    viewSize = next;
    canvas.width = canvas.height = Math.round(next * dpr);
    document.documentElement.style.setProperty('--s', next + 'px');
    draw();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
const slides = new Map();   // cell -> { from, t }: tiles still on their way
let whole = 0;              // 0..1, the gap filling in once the picture is done
let dirty = true;
let picture = null;         // the painted scene, at the canvas's resolution
let pictureKey = '';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function geometry() {
    const margin = viewSize * 0.02;
    return { margin, cell: (viewSize - margin * 2) / size };
}

/** The middle of cell `i`, in CSS pixels from the canvas's corner. */
function cellCenter(i) {
    const { margin, cell } = geometry();
    return { x: margin + (colOf(i) + 0.5) * cell, y: margin + (rowOf(i) + 0.5) * cell };
}

function indexAtPixel(x, y) {
    const { margin, cell } = geometry();
    const c = Math.floor((x - margin) / cell);
    const r = Math.floor((y - margin) / cell);
    return r >= 0 && r < size && c >= 0 && c < size ? r * size + c : null;
}

function scenePicture() {
    const key = `${scene} ${canvas.width}`;
    if (key !== pictureKey) {
        pictureKey = key;
        picture = paintScene(scene, canvas.width);
    }
    return picture;
}

function drawTile(v, x, y, cell) {
    const gap = Math.max(1, viewSize * 0.004);
    const s = cell - gap * 2;
    const r = cell * 0.05;
    ctx.save();
    ctx.translate(x + gap, y + gap);
    ctx.beginPath();
    ctx.roundRect(0, 0, s, s, r);
    if (scene) {
        const img = scenePicture();
        const part = img.width / size;
        ctx.clip();
        ctx.drawImage(img, ((v - 1) % size) * part, Math.floor((v - 1) / size) * part, part, part, -gap, -gap, cell, cell);
    } else {
        ctx.fillStyle = (Math.floor((v - 1) / size) + v) % 2 ? '#e3cfa2' : '#c98d5c';
        ctx.fill();
    }
    ctx.lineWidth = Math.max(2, cell * 0.025);
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.4)';
    ctx.beginPath();
    ctx.roundRect(0, 0, s, s, r);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!scene) {
        ctx.fillStyle = '#3a2219';
        ctx.font = `700 ${cell * 0.42}px Georgia, "Times New Roman", serif`;
        ctx.fillText(v, s / 2, s / 2 + cell * 0.02);
    } else if (progress.numbers) {
        const b = Math.max(11, cell * 0.13);
        ctx.fillStyle = 'rgba(30, 20, 16, 0.82)';
        ctx.beginPath();
        ctx.arc(b * 1.25, b * 1.25, b, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3cf';
        ctx.font = `700 ${b * 1.15}px "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
        ctx.fillText(v, b * 1.25, b * 1.3);
    }
    ctx.restore();
}

function draw() {
    const k = canvas.width / viewSize;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#17100d';
    ctx.fillRect(0, 0, viewSize, viewSize);
    const { margin, cell } = geometry();

    if (!peeking && whole < 1) {
        // Tiles on the move go last, so they pass over the rest.
        const order = board.map((_, i) => i).sort((a, b) => slides.has(a) - slides.has(b));
        for (const i of order) {
            if (!board[i]) continue;
            let c = colOf(i);
            let r = rowOf(i);
            const s = slides.get(i);
            if (s) {
                const left = (1 - s.t) ** 2;
                c += (colOf(s.from) - c) * left;
                r += (rowOf(s.from) - r) * left;
            }
            drawTile(board[i], margin + c * cell, margin + r * cell, cell);
        }
    }
    if (scene && (peeking || whole > 0)) {
        ctx.globalAlpha = peeking ? 1 : whole;
        ctx.drawImage(scenePicture(), margin, margin, viewSize - margin * 2, viewSize - margin * 2);
        ctx.globalAlpha = 1;
    }
    if (hint !== null && !peeking) {
        const p = cellCenter(hint);
        const s = cell * 0.88;
        ctx.strokeStyle = '#1b3b2c';
        ctx.lineWidth = Math.max(7, cell * 0.09);
        ctx.beginPath();
        ctx.roundRect(p.x - s / 2, p.y - s / 2, s, s, cell * 0.08);
        ctx.stroke();
        ctx.strokeStyle = '#7ff0c0';
        ctx.lineWidth = Math.max(4, cell * 0.055);
        ctx.stroke();
    }
}

/** Moves the drawing along. True while anything is still changing. */
function step(dt) {
    let moving = slides.size > 0;
    for (const [i, s] of slides) {
        s.t += calm.matches ? 1 : dt / SLIDE_MS;
        if (s.t >= 1) slides.delete(i);
    }
    const target = state === 'won' && scene && !slides.size ? 1 : 0;
    if (whole !== target) {
        whole = target && !calm.matches ? Math.min(1, whole + dt / 450) : target;
        moving = true;
    }
    return moving;
}

let lastTime = 0;
function loop(now) {
    const dt = Math.max(0, now - lastTime);
    lastTime = now;
    // The clock runs from the first slide. A hidden page gets no frames, and
    // the cap keeps the time away from being added on return.
    if (canPlay() && (moves || elapsedMs)) {
        elapsedMs += Math.min(dt, 1000);
        setText('time', formatTime(elapsedMs));
    }
    // The touch layer and a phone's address bar change the room there is
    // without always firing a resize event, so look again now and then.
    if (now - lastFitCheck >= FIT_CHECK_MS) {
        lastFitCheck = now;
        fitBoard();
    }
    if (step(Math.min(dt, 50)) || dirty) {
        dirty = false;
        draw();
    }
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
let press = null;   // where a finger or the mouse button went down

function pointAt(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * viewSize / rect.width, y: (e.clientY - rect.top) * viewSize / rect.height };
}

canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    press = pointAt(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* already lifted */ }
});
canvas.addEventListener('pointercancel', () => { press = null; });
canvas.addEventListener('pointerup', e => {
    if (!press || !e.isPrimary) return;
    const from = press;
    press = null;
    if (state === 'won') { goOn(); return; }
    if (peeking) { togglePeek(); return; }
    const to = pointAt(e);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const cell = indexAtPixel(from.x, from.y);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(14, geometry().cell * 0.2)) {
        if (cell !== null) slideTile(cell);
        return;
    }
    // A swipe: the tile under the finger if it can go that way, or else the
    // one beside the gap that can.
    const across = Math.abs(dx) > Math.abs(dy);
    const way = across ? Math.sign(dx) : Math.sign(dy) * size;
    if (cell !== null && canSlide(cell) && -stepTo(cell) === way) slideTile(cell);
    else moveByArrow(across ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp');
});

const KEYS = { u: undo, h: showHint, r: resetBoard, p: togglePeek, t: toggleNumbers, n: newGame };

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.startsWith('Arrow')) {
        if (!canPlay()) return;
        e.preventDefault();
        if (peeking) togglePeek();
        else moveByArrow(e.key);
        return;
    }
    const go = e.key === 'Enter' || e.key === ' ';
    if (go && e.target.closest && e.target.closest('button')) return; // the button's own key
    if (go) e.preventDefault();
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (go) goOn();
    else if (key === 'l') (menuOpen ? closeMenu : showMenu)();
    else if (key === 'escape') closeMenu();
    else if (Object.hasOwn(KEYS, key)) KEYS[key]();
});

function onClick(id, action) {
    el(id).addEventListener('click', e => {
        // A mouse or finger must not leave the button holding Enter and Space.
        if (e.detail > 0) el(id).blur();
        action();
    });
}
onClick('btn-start', goOn);
onClick('btn-close', closeMenu);
onClick('btn-classic', startClassic);
onClick('btn-undo', undo);
onClick('btn-hint', showHint);
onClick('btn-reset', resetBoard);
onClick('btn-peek', togglePeek);
onClick('btn-numbers', toggleNumbers);
onClick('btn-new', newGame);
onClick('btn-levels', () => (menuOpen ? closeMenu : showMenu)());

window.addEventListener('resize', fitBoard);
window.addEventListener('pagehide', saveBoard);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBoard(); });

// --- Init -------------------------------------------------------------------
resumed = restoreBoard();
if (!resumed) {
    scene = unlocked();
    par = SCENES[scene - 1].par;
    dealt(SCENES[scene - 1].start);
}
if (resumed) titleText.button = 'Continue';
else if (progress.stars[0]) titleText.button = progress.stars.every(Boolean) ? 'Choose a picture' : 'Continue';
showTitle();
refresh();
fitBoard();
requestAnimationFrame(loop);
