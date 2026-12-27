// ---------------------------------------------------------------------------
// Breastplate Gems — a match-three puzzle on the twelve stones of Exodus 28.
//
// The rules are synchronous functions over `grid`: `trySwap` settles the whole
// board before it returns, with no dependence on animation or the clock, so a
// test can lay out a board, make a move and check the result. What happened is
// also written to `timeline`, which the renderer plays back afterwards.
//
// The stones and stages are in stages.js.
// ---------------------------------------------------------------------------

const SIZE = 8;             // 8×8 board
const CELL = 60;            // one cell in the board's own 480×480 drawing units
const WIDTH = SIZE * CELL;
const EMPTY = -1;           // sentinel for a momentarily-empty cell
const MAX_MOVES = 25;       // move budget of Free Play
const BASE_POINTS = 10;     // points per cleared gem, ×cascade depth
const SPARE_POINTS = 50;    // points for each move left when a stage is won

const SWAP_MS = 150;
const CLEAR_MS = 200;
const FALL_MS = 230;
const IDLE_HINT_MS = 10000; // a hint shows by itself after this long
const NEWS_MS = 2600;       // how long a message stays
const GRACE_MS = 500;       // keys are ignored this long after the menu opens
const MAX_BOARD = 720;
const MIN_BOARD = 200;

const BEST_KEY = 'gemmatch-best';                   // the game's first name; kept so old bests survive
const PROGRESS_KEY = 'breastplate-gems-progress';
const HELP_TEXT = 'Click a gem, then a neighbour, or drag. Keys: arrows, Space';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const container = $('container');
const wrapper = $('canvas-wrapper');
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlayScore = $('overlay-score');
const overlaySub = $('overlay-sub');
const picker = $('picker');
const btnStart = $('btn-start');
const btnFree = $('btn-free');
const btnResume = $('btn-resume');
const messageEl = $('message');

// --- State ---
let grid;              // grid[r][c] = index into `pool`, or EMPTY
let gold;              // gold[r][c] = lines still needed over this setting
let pool = FREE_POOL;  // names of the stones on the board
let stage = null;      // index into STAGES, or null in Free Play
let goals = { collect: {}, score: 0 }; // stones still to clear; points to reach
let score = 0, movesLeft = MAX_MOVES;
let state = 'idle';    // idle | running | paused | over
let selected = null;   // {r,c} of the currently-selected gem, or null
let cursor = { r: 0, c: 0 };
let usingKeys = false; // the keyboard cursor shows only once it is used
let rngState;          // seed for the PRNG

// --- Saved ---
let best = 0;          // Free Play
let cleared = 0;       // stages finished, in order: 0..12
let bests = [];        // best score of each stage

// --- Menu ---
let picked = 0;        // the stage Start will play
let playFree = false;  // ...unless a Free Play game has just ended

// --- View ---
let timeline = [];     // animation phases still to be shown
let phaseStart = null;
let afterTimeline = null;
let hint = null;       // the swap being pointed out
let lastInput = 0;
let newsUntil = 0;
let overlayAt = 0;

// ---------------------------------------------------------------------------
// Deterministic PRNG (mulberry32). New gems draw from it; tests never depend
// on the values, only on structural outcomes.
// ---------------------------------------------------------------------------
function rng() {
    rngState |= 0;
    rngState = (rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randGem() {
    return Math.floor(rng() * pool.length);
}

// ---------------------------------------------------------------------------
// Pure board helpers
// ---------------------------------------------------------------------------
function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function isAdjacent(a, b) {
    const dr = Math.abs(a.r - b.r);
    const dc = Math.abs(a.c - b.c);
    return dr + dc === 1;
}

// Longest run of `type` that passes through (r,c), considered horizontally and
// vertically. Used for match-free generation/refill.
function runThrough(r, c, type) {
    let h = 1;
    for (let cc = c - 1; cc >= 0 && grid[r][cc] === type; cc--) h++;
    for (let cc = c + 1; cc < SIZE && grid[r][cc] === type; cc++) h++;
    let v = 1;
    for (let rr = r - 1; rr >= 0 && grid[rr][c] === type; rr--) v++;
    for (let rr = r + 1; rr < SIZE && grid[rr][c] === type; rr++) v++;
    return Math.max(h, v);
}

function createsMatch(r, c, type) {
    return runThrough(r, c, type) >= 3;
}

// Every gem that belongs to a horizontal or vertical run of 3+.
function findMatches() {
    const matched = new Set();

    // Horizontal runs
    for (let r = 0; r < SIZE; r++) {
        let runStart = 0;
        for (let c = 1; c <= SIZE; c++) {
            const same = c < SIZE && grid[r][c] !== EMPTY && grid[r][c] === grid[r][runStart];
            if (!same) {
                if (c - runStart >= 3) {
                    for (let k = runStart; k < c; k++) matched.add(r + ',' + k);
                }
                runStart = c;
            }
        }
    }
    // Vertical runs
    for (let c = 0; c < SIZE; c++) {
        let runStart = 0;
        for (let r = 1; r <= SIZE; r++) {
            const same = r < SIZE && grid[r][c] !== EMPTY && grid[r][c] === grid[runStart][c];
            if (!same) {
                if (r - runStart >= 3) {
                    for (let k = runStart; k < r; k++) matched.add(k + ',' + c);
                }
                runStart = r;
            }
        }
    }
    return matched;
}

// Gravity: within each column slide non-empty gems to the bottom, leaving
// EMPTY cells at the top.
function collapseColumns() {
    for (let c = 0; c < SIZE; c++) {
        let write = SIZE - 1;
        for (let r = SIZE - 1; r >= 0; r--) {
            if (grid[r][c] !== EMPTY) {
                grid[write][c] = grid[r][c];
                if (write !== r) grid[r][c] = EMPTY;
                write--;
            }
        }
        for (let r = write; r >= 0; r--) grid[r][c] = EMPTY;
    }
}

// Fill every EMPTY cell with a new gem that does not form an immediate match.
function refill() {
    for (let c = 0; c < SIZE; c++) {
        for (let r = 0; r < SIZE; r++) {
            if (grid[r][c] !== EMPTY) continue;
            const start = randGem();
            let chosen = start;
            for (let i = 0; i < pool.length; i++) {
                const type = (start + i) % pool.length;
                if (!createsMatch(r, c, type)) { chosen = type; break; }
            }
            grid[r][c] = chosen;
        }
    }
}

// The cascade loop: clear all matches, collapse, refill, repeat until stable.
// Each successive cascade step is worth progressively more. Every step is also
// added to `timeline`, which the renderer plays back afterwards.
function resolveBoard() {
    let cascade = 0;
    while (true) {
        const matches = findMatches();
        if (matches.size === 0) break;
        cascade++;
        const points = matches.size * BASE_POINTS * cascade;
        score += points;
        const before = copyGrid();
        const goldBefore = gold.map((row) => row.slice());
        for (const key of matches) {
            const [r, c] = key.split(',').map(Number);
            const name = pool[grid[r][c]];
            if (goals.collect[name] > 0) goals.collect[name]--;
            if (gold[r][c] > 0) gold[r][c]--;
            grid[r][c] = EMPTY;
        }
        const drop = fallDistances();
        collapseColumns();
        refill();
        timeline.push({ kind: 'clear', ms: CLEAR_MS, grid: before, gold: goldBefore, cells: matches, points, cascade });
        timeline.push({ kind: 'fall', ms: FALL_MS, grid: copyGrid(), gold: gold.map((row) => row.slice()), drop });
    }
    updateHud();
}

function copyGrid() {
    return grid.map((row) => row.slice());
}

// How many rows the gem that ends up in each cell will have fallen, given the
// EMPTY cells on the board now. New gems start above the top edge.
function fallDistances() {
    const drop = grid.map((row) => row.map(() => 0));
    for (let c = 0; c < SIZE; c++) {
        let gaps = 0;
        for (let r = SIZE - 1; r >= 0; r--) {
            if (grid[r][c] === EMPTY) gaps++;
            else drop[r + gaps][c] = gaps;
        }
        for (let r = 0; r < gaps; r++) drop[r][c] = gaps;
    }
    return drop;
}

// Every swap that would make a line, with the cells it would clear first.
function legalMoves() {
    const moves = [];
    const consider = (a, b) => {
        swapCells(a, b);
        const cells = findMatches();
        if (cells.size > 0) {
            let value = 0;
            for (const key of cells) {
                const [r, c] = key.split(',').map(Number);
                value += 1;
                if (goals.collect[pool[grid[r][c]]] > 0) value += 4;
                if (gold[r][c] > 0) value += 4;
                // Stones above a clear move down, so one below a stubborn
                // setting is the way to bring it something new.
                for (let up = 0; up < r; up++) if (gold[up][c] > 0) value += 0.5;
            }
            moves.push({ a, b, value });
        }
        swapCells(a, b);
    };
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (c + 1 < SIZE) consider({ r, c }, { r, c: c + 1 });
            if (r + 1 < SIZE) consider({ r, c }, { r: r + 1, c });
        }
    }
    return moves;
}

// The legal swap that does most for the stage's goals, or null.
function findHint() {
    return legalMoves().reduce((best, m) => (!best || m.value > best.value ? m : best), null);
}

// Is any legal (match-making) swap available anywhere on the board?
function hasAvailableMove() {
    return legalMoves().length > 0;
}

// Build a fresh board: no pre-made matches and at least one legal move.
function newBoard() {
    do {
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) grid[r][c] = EMPTY;
        }
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const start = randGem();
                for (let i = 0; i < pool.length; i++) {
                    const type = (start + i) % pool.length;
                    if (!createsMatch(r, c, type)) { grid[r][c] = type; break; }
                }
                if (grid[r][c] === EMPTY) grid[r][c] = randGem();
            }
        }
    } while (!hasAvailableMove());
}

// ---------------------------------------------------------------------------
// A move
// ---------------------------------------------------------------------------
function swapCells(a, b) {
    const t = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = t;
}

// The single entry point for a player move. Returns true if the swap was kept
// (i.e. it made a match and gems cleared), false otherwise.
function trySwap(a, b) {
    if (state !== 'running') return false;
    if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return false;
    if (!isAdjacent(a, b)) return false;

    timeline = [];
    phaseStart = null;
    hint = null;
    const shown = { kind: 'swap', ms: SWAP_MS, grid: copyGrid(), gold: gold.map((row) => row.slice()), a, b };
    swapCells(a, b);
    if (findMatches().size === 0) {
        swapCells(a, b); // no match → revert, no move spent
        shown.back = true;
        shown.ms = SWAP_MS * 2;
        timeline.push(shown);
        playTimeline();
        return false;
    }

    // A line of four or more is made without spending the move.
    const long = [a, b].some((p) => runThrough(p.r, p.c, grid[p.r][p.c]) >= 4);
    if (long) say('A line of four or more: that move was free!');
    else movesLeft--;

    timeline.push(shown);
    resolveBoard();

    if (stage !== null && goalsMet()) {
        winStage();
    } else if (movesLeft <= 0) {
        endGame();
    } else if (!hasAvailableMove()) {
        newBoard(); // never leave the player stuck
        timeline.push({ kind: 'deal', ms: FALL_MS, grid: copyGrid(), gold: gold.map((row) => row.slice()) });
        say('No swap was left, so the stones were shuffled.');
    }
    updateHud();
    playTimeline();
    return true;
}

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------
function goldLeft() {
    return gold.flat().reduce((sum, n) => sum + n, 0);
}

function goalsMet() {
    return Object.values(goals.collect).every((n) => n <= 0) && score >= goals.score && goldLeft() === 0;
}

// ---------------------------------------------------------------------------
// Saving. Storage can be blocked or hold anything at all, so never trust it.
// ---------------------------------------------------------------------------
function load() {
    try {
        best = Math.max(0, parseInt(localStorage.getItem(BEST_KEY), 10) || 0);
        const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
        if (Number.isInteger(saved.cleared)) cleared = Math.min(STAGES.length, Math.max(0, saved.cleared));
        if (Array.isArray(saved.bests)) bests = STAGES.map((_, i) => Number(saved.bests[i]) || 0);
    } catch (e) { /* play on without a save */ }
}

function save() {
    try {
        if (best) localStorage.setItem(BEST_KEY, String(best));
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({ cleared, bests }));
    } catch (e) { /* play on without a save */ }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
function begin(moves) {
    rngState = (Date.now() & 0x7fffffff) || 1;
    score = 0;
    movesLeft = moves;
    selected = null;
    hint = null;
    cursor = { r: 0, c: 0 };
    timeline = [];
    afterTimeline = null;
    newBoard();
    state = 'running';
    newsUntil = 0;
    lastInput = performance.now();
    overlay.classList.remove('visible');
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
    updateHud();
    fitBoard();
}

/** Makes stage `i` the current one: its stones, goals and gold settings. */
function setStage(i) {
    const s = STAGES[i];
    stage = picked = i;
    playFree = false;
    pool = s.pool;
    goals = { collect: { ...s.collect }, score: s.score || 0 };
    gold = Array.from({ length: SIZE }, (_, r) =>
        Array.from({ length: SIZE }, (_, c) => (s.gold ? Number(s.gold[r][c]) || 0 : 0)));
}

function startStage(i) {
    setStage(i);
    begin(STAGES[i].moves);
}

function startFree() {
    stage = null;
    playFree = true;
    pool = FREE_POOL;
    goals = { collect: {}, score: 0 };
    gold = Array.from({ length: SIZE }, () => new Array(SIZE).fill(0));
    begin(MAX_MOVES);
}

function startChosen() {
    if (playFree) startFree();
    else startStage(picked);
}

function winStage() {
    state = 'over';
    selected = null;
    const spare = movesLeft;
    score += spare * SPARE_POINTS;
    const record = score > (bests[stage] || 0);
    if (record) bests[stage] = score;
    cleared = Math.max(cleared, stage + 1);
    save();
    updateHud();
    chooseCurrent();
    const last = stage === STAGES.length - 1;
    const name = title(STAGES[stage].stone);
    const extra = (spare ? `${spare} spare move${spare > 1 ? 's' : ''}: +${spare * SPARE_POINTS}. ` : '')
        + (record ? 'Your best for this stage!' : `Your best here is ${bests[stage]}.`);
    if (!last) picked++;
    whenStill(() => showMenu({
        title: last ? 'The breastplate is finished!' : `${name} is set!`,
        score: String(score),
        sub: last
            ? '“Aaron … will bear the names of the sons of Israel over his heart.” — Exodus 28:29'
            : extra,
        start: last ? 'Play Again' : 'Next Stage',
    }));
}

function endGame() {
    state = 'over';
    selected = null;
    chooseCurrent();
    let sub;
    if (stage === null) {
        const record = score > best;
        if (record) best = score;
        save();
        sub = record ? 'A new best!' : `Your best is ${best}.`;
    } else {
        sub = 'So close! Longer lines and chains go further.';
    }
    updateHud();
    whenStill(() => showMenu({
        title: stage === null ? 'Game Over' : 'Out of moves',
        score: String(score),
        sub,
        start: stage === null ? 'Play Again' : 'Try Again',
    }));
}

/** Points the menu at the game being played, whatever was browsed before. */
function chooseCurrent() {
    playFree = stage === null;
    if (!playFree) picked = stage;
}

function pause() {
    if (state !== 'running') return;
    state = 'paused';
    chooseCurrent();
    showMenu({ title: 'Paused', score: '', sub: 'Your board is waiting for you.', start: startLabel() });
}

function resume() {
    if (state !== 'paused') return;
    state = 'running';
    lastInput = performance.now();
    overlay.classList.remove('visible');
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
}

// ---------------------------------------------------------------------------
// Words on the page
// ---------------------------------------------------------------------------
const title = (name) => name.replace(/(^|\s)\w/g, (ch) => ch.toUpperCase());

function updateHud() {
    $('score').textContent = String(score);
    $('moves').textContent = String(Math.max(0, movesLeft));
    $('best').textContent = String(stage === null ? best : bests[stage] || 0);
    $('stage').textContent = stage === null ? 'Free' : `${stage + 1}/${STAGES.length}`;

    const chips = [];
    if (stage !== null) {
        const s = STAGES[stage];
        for (const name of Object.keys(s.collect || {})) chips.push([stoneIcon(name), title(name), goals.collect[name]]);
        if (s.gold) chips.push([settingIcon(), 'Gold settings', goldLeft()]);
        if (s.score) chips.push([null, 'Points', Math.max(0, s.score - score)]);
    }
    $('goals').replaceChildren(...chips.map(([icon, label, left]) => {
        const el = document.createElement('span');
        el.className = 'goal' + (left <= 0 ? ' met' : '');
        el.title = label;
        if (icon) {
            const img = new Image();
            img.src = icon;
            img.alt = label;
            el.append(img);
        }
        el.append(left <= 0 ? '✓' : icon ? String(left) : `  ${left} points to go`);
        return el;
    }));
}

function goalText(s) {
    const parts = Object.entries(s.collect || {}).map(([name, n]) => `${n} ${name}`);
    const out = [];
    if (parts.length) out.push('Clear ' + parts.join(', '));
    if (s.gold) out.push(`${out.length ? 'match' : 'Match'} over every gold setting`);
    if (s.score) out.push(`${out.length ? 'score' : 'Score'} ${s.score}`);
    return `${out.join(' and ')} in ${s.moves} moves`;
}

function startLabel() {
    return state === 'paused' && (playFree || picked === stage) ? 'Restart' : 'Start';
}

function showMenu(text) {
    overlayTitle.textContent = text.title;
    overlayScore.textContent = text.score;
    overlaySub.textContent = text.sub;
    btnStart.textContent = text.start;
    btnResume.hidden = state !== 'paused';
    drawPicker();
    overlay.classList.add('visible');
    overlayAt = performance.now();
    (btnResume.hidden ? btnStart : btnResume).focus({ preventScroll: true });
}

function drawPicker() {
    [...picker.children].forEach((btn, i) => {
        const name = title(STAGES[i].stone);
        const set = i < cleared;
        btn.disabled = i > cleared;
        btn.className = set ? 'set' : '';
        btn.setAttribute('aria-pressed', String(!playFree && i === picked));
        btn.setAttribute('aria-label', `Stage ${i + 1}, ${name}${set ? ', set' : i > cleared ? ', locked' : ''}`);
    });
    btnFree.textContent = best ? `Free Play · best ${best}` : 'Free Play';
    btnFree.hidden = playFree && state === 'over'; // Play Again already offers it
    if (playFree) {
        $('pick-name').textContent = 'Free Play';
        $('pick-goal').textContent = `The highest score you can in ${MAX_MOVES} moves`;
    } else {
        $('pick-name').textContent = `Stage ${picked + 1} · ${title(STAGES[picked].stone)}`;
        $('pick-goal').textContent = goalText(STAGES[picked]);
    }
    $('verse').textContent = ROW_TEXT[playFree ? 0 : Math.floor(picked / 3)];
}

function pickStage(i) {
    if (i < 0 || i >= STAGES.length || i > cleared) return;
    picked = i;
    playFree = false;
    btnStart.textContent = startLabel();
    drawPicker();
}

function say(text) {
    messageEl.textContent = text;
    messageEl.className = 'news';
    newsUntil = performance.now() + NEWS_MS;
}

// ---------------------------------------------------------------------------
// Rendering, in the board's own 480×480 units
// ---------------------------------------------------------------------------

/** The outline of a cut stone of radius `r` about the origin. */
function cutPath(g, cut, r) {
    const polygon = (sides, radius, turn) => {
        for (let i = 0; i < sides; i++) {
            const t = turn + (i * 2 * Math.PI) / sides;
            g[i ? 'lineTo' : 'moveTo'](radius * Math.cos(t), radius * Math.sin(t));
        }
        g.closePath();
    };
    g.beginPath();
    if (cut === 'round') g.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    else if (cut === 'octagon') polygon(8, r * 1.04, Math.PI / 8);
    else if (cut === 'hexagon') polygon(6, r * 1.04, 0);
    else if (cut === 'diamond') polygon(4, r * 1.14, 0);
    else if (cut === 'square') polygon(4, r * 1.2, Math.PI / 4);
    else {
        g.moveTo(0, -r * 1.02);
        g.lineTo(r * 1.06, r * 0.86);
        g.lineTo(-r * 1.06, r * 0.86);
        g.closePath();
    }
}

function drawStone(g, x, y, name, scale = 1) {
    const { color, cut } = STONES[name];
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    g.lineJoin = 'round';
    // the gold mount
    cutPath(g, cut, 21);
    g.fillStyle = g.strokeStyle = '#c8963a';
    g.lineWidth = 6;
    g.stroke();
    g.fill();
    // the stone, lit from above
    cutPath(g, cut, 19);
    g.fillStyle = color;
    g.fill();
    g.save();
    g.clip();
    const light = g.createLinearGradient(0, -20, 0, 20);
    light.addColorStop(0, 'rgba(255,255,255,0.38)');
    light.addColorStop(0.5, 'rgba(255,255,255,0)');
    light.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = light;
    g.fillRect(-25, -25, 50, 50);
    if (name === 'onyx' || name === 'agate') {  // banded stones
        g.strokeStyle = name === 'onyx' ? 'rgba(255,255,255,0.75)' : 'rgba(140,60,85,0.6)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-25, 8); g.quadraticCurveTo(0, -4, 25, 8);
        g.stroke();
    }
    if (name === 'lapis lazuli' || name === 'jasper') { // flecks of gold, or of red
        g.fillStyle = name === 'jasper' ? '#e2553f' : '#ffe08a';
        for (const [fx, fy] of [[-9, 6], [8, 10], [10, -5], [-3, 13], [-12, -4]]) g.fillRect(fx, fy, 3, 3);
    }
    g.restore();
    // the table facet
    cutPath(g, cut, 10.5);
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fill();
    g.restore();
}

function drawSetting(g, x, y, layers) {
    g.fillStyle = layers > 1 ? '#d9a441' : '#8a6a2a';
    g.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    g.strokeStyle = '#ffe09a';
    g.lineWidth = 2;
    g.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
    if (layers > 1) g.strokeRect(x + 7, y + 7, CELL - 14, CELL - 14);
}

const icons = {};
function icon(key, paint) {
    if (!icons[key]) {
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        const g = c.getContext('2d');
        g.scale(96 / CELL, 96 / CELL);
        paint(g);
        icons[key] = c.toDataURL();
    }
    return icons[key];
}
const stoneIcon = (name) => icon(name, (g) => drawStone(g, CELL / 2, CELL / 2, name, 1.1));
const settingIcon = () => icon('gold', (g) => drawSetting(g, 0, 0, 1));

function render() {
    const phase = timeline[0];
    const t = phase ? Math.min(1, (performance.now() - (phaseStart ?? performance.now())) / phase.ms) : 1;
    const stones = phase ? phase.grid : grid;
    const settings = phase ? phase.gold : gold;
    const k = canvas.width / WIDTH;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#1d1830';
    ctx.fillRect(0, 0, WIDTH, WIDTH);

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if ((r + c) % 2) {
                ctx.fillStyle = '#262040';
                ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
            }
            if (settings[r][c]) drawSetting(ctx, c * CELL, r * CELL, settings[r][c]);
        }
    }

    const now = performance.now();
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (stones[r][c] === EMPTY) continue;
            let x = (c + 0.5) * CELL, y = (r + 0.5) * CELL, scale = 1;
            if (phase) {
                if (phase.kind === 'swap') {
                    const s = phase.back ? Math.sin(t * Math.PI) * 0.6 : t * t * (3 - 2 * t);
                    const { a, b } = phase;
                    const sign = r === a.r && c === a.c ? 1 : r === b.r && c === b.c ? -1 : 0;
                    x += sign * (b.c - a.c) * s * CELL;
                    y += sign * (b.r - a.r) * s * CELL;
                } else if (phase.kind === 'clear' && phase.cells.has(r + ',' + c)) {
                    scale = t < 0.3 ? 1 + t * 0.6 : 1.18 * (1 - (t - 0.3) / 0.7);
                } else if (phase.kind === 'fall') {
                    y -= phase.drop[r][c] * CELL * (1 - t * t);
                } else if (phase.kind === 'deal') {
                    scale = t;
                }
            } else if (hint && [hint.a, hint.b].some((p) => p.r === r && p.c === c)) {
                scale = 1 + 0.12 * Math.sin(now / 130);
            }
            if (scale > 0.02) drawStone(ctx, x, y, pool[stones[r][c] % pool.length], scale);
        }
    }

    if (phase && phase.kind === 'clear') {
        const at = [...phase.cells].map((key) => key.split(',').map(Number));
        const mid = (i) => (at.reduce((sum, p) => sum + p[i], 0) / at.length + 0.5) * CELL;
        const text = `+${phase.points}${phase.cascade > 1 ? '  chain ×' + phase.cascade : ''}`;
        ctx.font = '800 30px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const half = ctx.measureText(text).width / 2 + 8;
        const x = Math.min(WIDTH - half, Math.max(half, mid(1)));
        const y = Math.max(24, mid(0) - t * 16);
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1d1830';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = '#fff';
        ctx.fillText(text, x, y);
    }

    const ring = (p, color, width, inset) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.strokeRect(p.c * CELL + inset, p.r * CELL + inset, CELL - 2 * inset, CELL - 2 * inset);
    };
    if (hint && !phase) { ring(hint.a, '#ffe09a', 3, 3); ring(hint.b, '#ffe09a', 3, 3); }
    if (selected) ring(selected, '#ffffff', 4, 3);
    if (state === 'running' && usingKeys) ring(cursor, 'rgba(255,255,255,0.6)', 2, 1);
}

// ---------------------------------------------------------------------------
// Playing back what a move did
// ---------------------------------------------------------------------------
function playTimeline() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finishTimeline();
    render();
}

function finishTimeline() {
    timeline = [];
    phaseStart = null;
    lastInput = performance.now();
    const next = afterTimeline;
    afterTimeline = null;
    if (next) next();
}

// Runs `fn` once the stones have stopped moving: at once, if they have. During
// trySwap the timeline is not empty yet, so the result screen always waits.
function whenStill(fn) {
    if (timeline.length) afterTimeline = fn;
    else fn();
}

// While stones are clearing, the picture is behind the real board, so a click
// would land on a gem the player cannot see. The last fall already shows the
// real board, as does a swap that sprang back; those may be cut short.
function settled() {
    if (timeline.length === 0) return true;
    if (timeline.length > 1 || (timeline[0].kind === 'swap' && !timeline[0].back)) return false;
    finishTimeline();
    return true;
}

function frame(now) {
    if (timeline.length) {
        if (phaseStart === null) phaseStart = now;
        while (timeline.length && now - phaseStart >= timeline[0].ms) {
            phaseStart += timeline[0].ms;
            timeline.shift();
            if (!timeline.length) finishTimeline();
        }
        render();
    } else if (state === 'running') {
        if (!hint && now - lastInput > IDLE_HINT_MS) hint = findHint();
        if (hint) render();
    }
    if (newsUntil !== null && now > newsUntil) {
        newsUntil = null;
        messageEl.textContent = HELP_TEXT;
        messageEl.className = '';
    }
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Fitting the window
// ---------------------------------------------------------------------------
function fitBoard() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    container.classList.toggle('wide', vw > vh * 1.25 && vh < 620);
    const css = getComputedStyle(document.body);
    const room = (a, b) => parseFloat(css[a]) + parseFloat(css[b]);
    container.style.setProperty('--board', MIN_BOARD + 'px');
    const wide = container.classList.contains('wide');
    // Beside the board nothing takes height from it; stacked, nothing takes width.
    const sideW = wide ? container.offsetWidth - MIN_BOARD : 0;
    const restH = wide ? 0 : container.offsetHeight - MIN_BOARD;
    const size = Math.floor(Math.max(MIN_BOARD, Math.min(MAX_BOARD,
        vw - room('paddingLeft', 'paddingRight') - sideW,
        vh - room('paddingTop', 'paddingBottom') - restH)));
    container.style.setProperty('--board', size + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    render();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function pickCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor(((clientX - rect.left) / rect.width) * SIZE);
    const r = Math.floor(((clientY - rect.top) / rect.height) * SIZE);
    if (!inBounds(r, c)) return null;
    return { r, c };
}

// Act on a chosen cell — the shared logic for a click, a tap or a key. First
// choice selects; a neighbour swaps; the same cell deselects.
function chooseCell(cell) {
    if (state !== 'running' || !settled()) return;
    touched();
    if (!selected) {
        selected = cell;
    } else if (selected.r === cell.r && selected.c === cell.c) {
        selected = null;
    } else if (isAdjacent(selected, cell)) {
        const from = selected;
        selected = null;
        trySwap(from, cell);
    } else {
        selected = cell; // re-select a distant gem
    }
    render();
}

function touched() {
    lastInput = performance.now();
    hint = null;
}

let press = null;      // where a finger or the mouse went down
canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const cell = pickCell(e.clientX, e.clientY);
    press = cell && { cell, x: e.clientX, y: e.clientY };
    usingKeys = false;
    if (press) canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
    if (!press || !e.isPrimary) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < (canvas.clientWidth / SIZE) * 0.45) return;
    const { r, c } = press.cell;
    press = null;      // one drag, one swap
    if (state !== 'running' || !settled()) return;
    touched();
    selected = null;
    const across = Math.abs(dx) > Math.abs(dy);
    trySwap({ r, c }, { r: r + (across ? 0 : Math.sign(dy)), c: c + (across ? Math.sign(dx) : 0) });
    render();
});
canvas.addEventListener('pointerup', (e) => {
    if (!press || !e.isPrimary) return;
    const { cell } = press;
    press = null;
    chooseCell(cell);
});
canvas.addEventListener('pointercancel', () => { press = null; });

const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = e.key === ' ' || e.key === 'Enter';
    const step = STEPS[e.key];

    if (overlay.classList.contains('visible')) {
        if (act) {
            // Keys still being pressed from the game must not skip the result.
            if (e.repeat || performance.now() - overlayAt < GRACE_MS) e.preventDefault();
            else if (!overlay.contains(document.activeElement)) {
                e.preventDefault();
                if (state === 'paused') resume(); else startChosen();
            }
        } else if (step) {
            e.preventDefault();
            pickStage(picked + step[1] + step[0] * 3);
        } else if (e.key === 'Escape') {
            resume();
        }
        return;
    }
    if (state !== 'running') return;

    if (step) {
        e.preventDefault();
        usingKeys = true;
        cursor.r = Math.min(SIZE - 1, Math.max(0, cursor.r + step[0]));
        cursor.c = Math.min(SIZE - 1, Math.max(0, cursor.c + step[1]));
        touched();
        render();
    } else if (act) {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; // Menu or Hint
        e.preventDefault();
        usingKeys = true;
        if (!e.repeat) chooseCell({ r: cursor.r, c: cursor.c });
    } else if (e.key === 'Escape') {
        pause();
    } else if (e.key === 'h' || e.key === 'H') {
        showHint();
    }
});

function showHint() {
    if (state !== 'running' || !settled()) return;
    touched();
    hint = findHint();
    render();
}

btnStart.addEventListener('click', startChosen);
btnFree.addEventListener('click', startFree);
btnResume.addEventListener('click', resume);
$('btn-menu').addEventListener('click', (e) => { e.currentTarget.blur(); pause(); });
$('btn-hint').addEventListener('click', (e) => { e.currentTarget.blur(); showHint(); });
window.addEventListener('resize', fitBoard);
window.addEventListener('load', fitBoard);

// ---------------------------------------------------------------------------
// Init — a still board behind the start menu.
// ---------------------------------------------------------------------------
load();
picked = Math.min(cleared, STAGES.length - 1);
STAGES.forEach((s, i) => {
    const btn = document.createElement('button');
    const img = new Image();
    img.src = stoneIcon(s.stone);
    img.alt = '';
    btn.append(img);
    btn.addEventListener('click', () => pickStage(i));
    picker.append(btn);
});
grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(EMPTY));
setStage(picked);
movesLeft = STAGES[picked].moves;
rngState = 0x9e3779b9;
newBoard();
updateHud();
drawPicker();
fitBoard();
requestAnimationFrame(frame);
