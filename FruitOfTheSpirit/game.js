// Fruit of the Spirit: a match-three in nine gardens (Galatians 5:22-23), plus
// the original twenty-move Harvest Chase. See DESIGN.md.

// --- Board dimensions (logical units; the canvas is scaled to the screen) ---
const GRID = 8;               // 8×8 board
const CELL = 60;              // logical units per cell
const WIDTH = GRID * CELL;    // 480
const HEIGHT = GRID * CELL;   // 480
const NUM_TYPES = 6;          // kinds of fruit
const MAX_MOVES = 20;         // moves in a Harvest Chase
const SPARE_MOVE_BONUS = 50;  // points for each move left when a garden is done

// The pieces are fruit; the code keeps the genre's name "gem" for them.
const FRUIT_NAMES = ['apples', 'oranges', 'lemons', 'pears', 'blueberries', 'grapes'];

const MAIN_VERSE = '“The fruit of the Spirit is love, joy, peace, forbearance, kindness, goodness, faithfulness, gentleness and self-control.” — Galatians 5:22-23';

// The nine gardens. `gather` is fruit kind -> how many; `weeds` is a map of the
// ground, each digit being how many times fruit must be gathered over that spot.
// `soil` is the two colours of the board. The verses are from the KJV.
const GARDENS = [
    {
        name: 'Love', kinds: 5, moves: 20, gather: { 0: 18 }, soil: ['#fbe9e0', '#f4dacd'],
        verse: 'Let all your things be done with charity.', ref: '1 Corinthians 16:14',
    },
    {
        name: 'Joy', kinds: 5, moves: 18, gather: { 1: 20, 2: 20 }, soil: ['#fdf1cf', '#f6e4b4'],
        verse: 'The joy of the LORD is your strength.', ref: 'Nehemiah 8:10',
    },
    {
        name: 'Peace', kinds: 5, moves: 18, gather: { 3: 24, 4: 24 }, soil: ['#e3eff3', '#d2e3ea'],
        verse: 'Blessed are the peacemakers: for they shall be called the children of God.', ref: 'Matthew 5:9',
    },
    {
        name: 'Forbearance', kinds: 5, moves: 20, gather: {}, soil: ['#efe6d6', '#e4d7c0'],
        weeds: ['........', '........', '..1111..', '..1221..', '..1221..', '..1111..', '........', '........'],
        verse: 'Behold, the husbandman waiteth for the precious fruit of the earth, and hath long patience for it.', ref: 'James 5:7',
    },
    {
        name: 'Kindness', kinds: 5, moves: 19, gather: { 0: 22, 1: 22, 3: 22 }, soil: ['#f6e6ee', '#ecd5e1'],
        verse: 'Be ye kind one to another, tenderhearted, forgiving one another.', ref: 'Ephesians 4:32',
    },
    {
        name: 'Goodness', kinds: 5, moves: 24, gather: { 2: 20 }, soil: ['#f2ecd0', '#e6dfb8'],
        weeds: ['........', '.11..11.', '.11..11.', '........', '........', '.11..11.', '.11..11.', '........'],
        verse: 'Let us not be weary in well doing: for in due season we shall reap, if we faint not.', ref: 'Galatians 6:9',
    },
    {
        name: 'Faithfulness', kinds: 6, moves: 24, gather: { 4: 20, 5: 20 }, soil: ['#e8e6f4', '#d9d6ea'],
        verse: 'He that is faithful in that which is least is faithful also in much.', ref: 'Luke 16:10',
    },
    {
        name: 'Gentleness', kinds: 6, moves: 28, gather: { 3: 16 }, soil: ['#e6f0e0', '#d6e5cd'],
        weeds: ['........', '........', '..1..1..', '..1221..', '..1221..', '..1..1..', '........', '........'],
        verse: 'A soft answer turneth away wrath.', ref: 'Proverbs 15:1',
    },
    {
        name: 'Self-Control', kinds: 6, moves: 30, gather: { 0: 18, 5: 18 }, soil: ['#f3e3d3', '#e8d2bb'],
        weeds: ['........', '..1111..', '.1....1.', '.1.22.1.', '.1.22.1.', '.1....1.', '..1111..', '........'],
        verse: 'Every man that striveth for the mastery is temperate in all things.', ref: '1 Corinthians 9:25',
    },
];

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = $('score');
const bestEl = $('best');
const movesEl = $('moves');
const placeEl = $('place');
const goalsEl = $('goals');
const verseEl = $('verse');
const messageEl = $('message');
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlayScore = $('overlay-score');
const overlaySub = $('overlay-sub');
const picker = $('picker');
const btnStart = $('btn-start');
const btnChase = $('btn-chase');
const btnHint = $('btn-hint');
const btnMenu = $('btn-menu');

// --- State ---
let board;                    // board[r][c] = gem type 0..NUM_TYPES-1, or -1 empty
let score, best, movesLeft, selected;
let state;                    // idle | running | paused | won | lost | complete | over
let mode = 'garden';          // 'garden' or 'chase'
let garden = 0;               // index into GARDENS
let kinds = NUM_TYPES;        // how many kinds of fruit are growing
let need = [];                // need[type] = fruit still to gather
let weeds = emptyWeeds();     // weeds[r][c] = layers left on that spot
let autoRefill = true;        // drop in fresh gems when resolving (test hook: off)
let cursor = { r: 3, c: 3 };  // keyboard cursor
let cursorShown = false;
let hint = null;              // [cell, cell] while a hint is showing
let progress;                 // { open: furthest garden open, best: [score per garden] }

function emptyWeeds() {
    return Array.from({ length: GRID }, () => Array(GRID).fill(0));
}

// -----------------------------------------------------------------------
// Storage. It may be blocked or hold anything, and the game must still run.
// -----------------------------------------------------------------------
function readStore(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
}
function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* play on without saving */ }
}
const wholeNumber = (v) => (Number.isInteger(v) && v > 0 ? v : 0);

function loadProgress() {
    let saved = null;
    try { saved = JSON.parse(readStore('fruit-gardens')); } catch (_) { /* damaged: start afresh */ }
    const bests = saved && Array.isArray(saved.best) ? saved.best : [];
    return {
        open: Math.min(wholeNumber(saved && saved.open), GARDENS.length - 1),
        best: GARDENS.map((_, i) => wholeNumber(bests[i])),
    };
}

// -----------------------------------------------------------------------
// Seeded PRNG (mulberry32) — reproducible gem generation for tests.
// -----------------------------------------------------------------------
let rngState = 0;
function setSeed(n) {
    rngState = n >>> 0;
}
function rng() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(n) {
    return Math.floor(rng() * n);
}

// -----------------------------------------------------------------------
// Board construction
// -----------------------------------------------------------------------
// Fill the grid so that no run of three already exists and at least one legal
// move is available. Retries are rare in practice.
function newBoard() {
    do {
        board = [];
        for (let r = 0; r < GRID; r++) {
            const row = [];
            for (let c = 0; c < GRID; c++) {
                let t;
                do {
                    t = randInt(kinds);
                } while (
                    (c >= 2 && row[c - 1] === t && row[c - 2] === t) ||
                    (r >= 2 && board[r - 1][c] === t && board[r - 2][c] === t)
                );
                row.push(t);
            }
            board.push(row);
        }
    } while (!hasPossibleMove());
}

// Test hook: load an exact board from an array of GRID strings. Digits are gem
// types; '.' is an empty cell.
function loadBoard(rows) {
    board = rows.map((s) => s.split('').map((ch) => (ch === '.' ? -1 : parseInt(ch, 10))));
    finishAnimation();
    updateHud();
    draw();
}

// -----------------------------------------------------------------------
// Match logic
// -----------------------------------------------------------------------
function inBounds(r, c) {
    return r >= 0 && r < GRID && c >= 0 && c < GRID;
}

// Every horizontal or vertical run of three or more equal, non-empty gems, each
// as a list of {r,c}.
function findRuns() {
    const runs = [];
    const scan = (at) => {
        for (let line = 0; line < GRID; line++) {
            let from = 0;
            for (let i = 1; i <= GRID; i++) {
                const here = i < GRID ? at(line, i) : null;
                const prev = at(line, i - 1);
                if (here && board[here.r][here.c] === board[prev.r][prev.c]) continue;
                if (i - from >= 3 && board[prev.r][prev.c] >= 0) {
                    const run = [];
                    for (let k = from; k < i; k++) run.push(at(line, k));
                    runs.push(run);
                }
                from = i;
            }
        }
    };
    scan((r, c) => ({ r, c }));
    scan((c, r) => ({ r, c }));
    return runs;
}

// Every cell that is part of a run, once each.
function findMatches() {
    const hit = new Set();
    for (const run of findRuns()) for (const { r, c } of run) hit.add(r * GRID + c);
    return [...hit].map((v) => ({ r: Math.floor(v / GRID), c: v % GRID }));
}

function clearMatches(matches) {
    for (const { r, c } of matches) board[r][c] = -1;
    return matches.length;
}

// Collapse each column so gems rest at the bottom, empties bubble to the top.
function applyGravity() {
    for (let c = 0; c < GRID; c++) {
        const gems = [];
        for (let r = GRID - 1; r >= 0; r--) {
            if (board[r][c] >= 0) gems.push(board[r][c]);
        }
        for (let r = GRID - 1; r >= 0; r--) {
            board[r][c] = gems.length ? gems.shift() : -1;
        }
    }
}

function refill() {
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            if (board[r][c] < 0) board[r][c] = randInt(kinds);
        }
    }
}

// How many rows each fruit is about to drop, worked out before gravity runs.
// Fresh fruit starts above the board.
function fallDistances() {
    const dist = emptyWeeds();
    for (let c = 0; c < GRID; c++) {
        let to = GRID - 1;
        for (let r = GRID - 1; r >= 0; r--) {
            if (board[r][c] >= 0) { dist[to][c] = to - r; to--; }
        }
        for (let r = to; r >= 0; r--) dist[r][c] = to + 1;
    }
    return dist;
}

// Clear all matches, letting cascades chain. Each cascade step scores
// (cleared gems × 10 × step). Returns the total points gained.
function resolveBoard() {
    let gained = 0;
    let step = 1;
    while (true) {
        const runs = findRuns();
        if (runs.length === 0) break;
        const matches = findMatches();
        const points = matches.length * 10 * step;
        const before = snapshot();
        gained += points;
        score += points;
        const long = mode === 'garden' ? runs.filter((run) => run.length >= 4).length : 0;
        movesLeft += long;
        for (const { r, c } of matches) {
            const t = board[r][c];
            if (need[t] > 0) need[t]--;
            if (weeds[r][c] > 0) weeds[r][c]--;
        }
        clearMatches(matches);
        const text = long ? `${long === 1 ? 'Four in a row: a spare move' : long + ' spare moves'}!`
            : step > 1 ? `Chain ×${step}!` : '';
        animate({ kind: 'clear', ms: 200, board: before.board, weeds: before.weeds, matches, points, step, text, hud: hudNow() });
        const dist = fallDistances();
        applyGravity();
        if (autoRefill) refill();
        animate({ kind: 'fall', ms: 110 + 32 * Math.max(...dist.flat()), ...snapshot(), dist });
        step++;
    }
    if (autoRefill && !hasPossibleMove()) {
        reshuffle();
        animate({ kind: 'grow', ms: 260, ...snapshot(), text: 'No swaps left, so the fruit was shuffled' });
    }
    updateHud();
    draw();
    return gained;
}

// -----------------------------------------------------------------------
// Moves & swapping
// -----------------------------------------------------------------------
function areAdjacent(a, b) {
    const dr = Math.abs(a.r - b.r);
    const dc = Math.abs(a.c - b.c);
    return dr + dc === 1;
}

function swapCells(a, b) {
    const tmp = board[a.r][a.c];
    board[a.r][a.c] = board[b.r][b.c];
    board[b.r][b.c] = tmp;
}

// The player's move: swap two adjacent gems only if it creates a match.
// Returns true when the swap was accepted (and a move spent).
function trySwap(a, b) {
    if (state !== 'running') return false;
    if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return false;
    if (!areAdjacent(a, b)) return false;

    finishAnimation();
    hint = null;
    const before = snapshot();
    swapCells(a, b);
    if (findMatches().length === 0) {
        swapCells(a, b); // revert — not a legal match
        animate({ kind: 'refuse', ms: 260, ...before, a, b });
        say('No line of three there');
        return false;
    }

    say('');
    movesLeft--;
    animate({ kind: 'swap', ms: 130, ...before, a, b, hud: hudNow() });
    resolveBoard();
    if (mode === 'garden' && goalsMet()) winGarden();
    else if (movesLeft <= 0) endGame();
    draw();
    return true;
}

function goalsMet() {
    return need.every((n) => n <= 0) && weedsLeft() === 0;
}
function weedsLeft() {
    return weeds.flat().reduce((a, b) => a + b, 0);
}

// Calls visit(a, b, matches) for every swap that would create a match.
// Stops early when visit returns true.
function eachMove(visit) {
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            for (const b of [{ r, c: c + 1 }, { r: r + 1, c }]) {
                if (!inBounds(b.r, b.c)) continue;
                const a = { r, c };
                if (board[a.r][a.c] === board[b.r][b.c]) continue;
                swapCells(a, b);
                const matches = findMatches();
                const stop = matches.length > 0 && visit(a, b, matches);
                swapCells(a, b);
                if (stop) return true;
            }
        }
    }
    return false;
}

// Is there any single adjacent swap that would create a match?
function hasPossibleMove() {
    return eachMove(() => true);
}

// The swap that helps most towards the goals straight away (cascades are left
// for the player to spot).
function bestMove() {
    let top = null;
    let topWorth = -1;
    eachMove((a, b, matches) => {
        let worth = matches.length;
        for (const { r, c } of matches) {
            if (need[board[r][c]] > 0) worth += 3;
            if (weeds[r][c] > 0) worth += 4;
        }
        if (worth > topWorth) { topWorth = worth; top = [a, b]; }
    });
    return top;
}

// Shuffle gems until the board has a legal move and no free matches. A mix of
// fruit that cannot be saved is replanted instead of being shuffled for ever.
function reshuffle() {
    const flat = board.flat().filter((v) => v >= 0);
    if (flat.length < GRID * GRID) { newBoard(); return; }
    for (let tries = 0; tries < 200; tries++) {
        for (let i = flat.length - 1; i > 0; i--) {
            const j = randInt(i + 1);
            [flat[i], flat[j]] = [flat[j], flat[i]];
        }
        for (let k = 0; k < flat.length; k++) board[Math.floor(k / GRID)][k % GRID] = flat[k];
        if (findMatches().length === 0 && hasPossibleMove()) return;
    }
    newBoard();
}

// -----------------------------------------------------------------------
// Animation. The rules above run at once; what they did is queued here as
// phases and played back, so the logic never waits on the drawing.
// -----------------------------------------------------------------------
let phases = [];
let phaseTime = 0;
let lastFrame = 0;
let frameId = 0;
let whenSettled = null;       // run once when the queue empties
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

function snapshot() {
    return { board: board.map((row) => row.slice()), weeds: weeds.map((row) => row.slice()) };
}

function animate(phase) {
    if (stillness.matches) {
        if (phase.text) say(phase.text);
        return;
    }
    phases.push(phase);
    if (phases.length === 1) {
        phaseTime = 0;
        beginPhase();
    }
    if (!frameId) {
        lastFrame = performance.now();
        frameId = requestAnimationFrame(tick);
    }
}

function beginPhase() {
    const p = phases[0];
    if (p.hud) showHud(p.hud);
    if (p.text) say(p.text);
}

function tick(now) {
    frameId = 0;
    if (!phases.length) return;
    phaseTime += Math.min(50, Math.max(0, now - lastFrame));
    lastFrame = now;
    while (phases.length && phaseTime >= phases[0].ms) {
        phaseTime -= phases[0].ms;
        phases.shift();
        if (phases.length) beginPhase();
    }
    if (phases.length) {
        draw();
        frameId = requestAnimationFrame(tick);
    } else {
        settle();
    }
}

function settle() {
    phases = [];
    const then = whenSettled;
    whenSettled = null;
    updateHud();
    draw();
    if (then) then();
}

function finishAnimation() {
    if (phases.length) settle();
}

function isAnimating() {
    return phases.length > 0;
}

function afterAnimation(fn) {
    if (isAnimating()) whenSettled = fn;
    else fn();
}

// -----------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------
function clickCell(r, c) {
    if (state !== 'running' || isAnimating()) return;
    if (!inBounds(r, c)) return;
    hint = null;

    if (!selected) {
        selected = { r, c };
    } else if (selected.r === r && selected.c === c) {
        selected = null;
    } else if (areAdjacent(selected, { r, c })) {
        const from = selected;
        selected = null;
        trySwap(from, { r, c });
    } else {
        selected = { r, c };
    }
    draw();
}

function showHint() {
    if (state !== 'running' || isAnimating()) return;
    selected = null;
    hint = bestMove();
    say(hint ? 'Try swapping these two' : '');
    draw();
}

// -----------------------------------------------------------------------
// Game lifecycle
// -----------------------------------------------------------------------
function beginRound() {
    phases = [];
    whenSettled = null;
    setSeed((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    score = 0;
    selected = null;
    hint = null;
    state = 'running';
    autoRefill = true;
    newBoard();
    say('');
    overlay.classList.remove('visible');
    renderPlace();
    updateHud();
    draw();
}

// Harvest Chase: the original game, twenty moves for the best score.
function startGame() {
    mode = 'chase';
    kinds = NUM_TYPES;
    movesLeft = MAX_MOVES;
    need = Array(NUM_TYPES).fill(0);
    weeds = emptyWeeds();
    beginRound();
}

function setGarden(i) {
    const g = GARDENS[i];
    mode = 'garden';
    garden = i;
    kinds = g.kinds;
    movesLeft = g.moves;
    need = Array.from({ length: NUM_TYPES }, (_, t) => g.gather[t] || 0);
    weeds = g.weeds ? g.weeds.map((s) => [...s].map((ch) => (ch === '.' ? 0 : +ch))) : emptyWeeds();
}

function startGarden(i) {
    setGarden(i);
    beginRound();
}

function winGarden() {
    const spare = movesLeft;
    const g = GARDENS[garden];
    const last = garden === GARDENS.length - 1;
    score += spare * SPARE_MOVE_BONUS;
    state = last ? 'complete' : 'won';
    selected = null;
    progress.best[garden] = Math.max(progress.best[garden], score);
    if (!last) progress.open = Math.max(progress.open, garden + 1);
    writeStore('fruit-gardens', JSON.stringify(progress));
    afterAnimation(() => showCard({
        title: last ? 'All nine gardens tended' : `${g.name}: garden tended`,
        points: `${score} pts`,
        sub: `“${g.verse}” — ${g.ref}`,
        note: spare ? `${spare} ${spare === 1 ? 'move' : 'moves'} to spare: +${spare * SPARE_MOVE_BONUS}` : '',
        button: last ? 'Back to the Gardens' : `Next: ${GARDENS[garden + 1].name}`,
    }));
}

// Out of moves: the end of a Harvest Chase, or another try at a garden.
function endGame() {
    selected = null;
    if (mode === 'chase') {
        state = 'over';
        if (score > best) {
            best = score;
            writeStore('match3-best', String(best));
        }
        afterAnimation(() => showCard({
            title: 'Game Over', points: `${score} pts`,
            sub: 'Press Space to play again', button: 'Play Again',
        }));
    } else {
        state = 'lost';
        const left = goalList().filter((g) => g.left > 0).map((g) => `${g.left} ${g.label}`);
        afterAnimation(() => showCard({
            title: 'Out of moves', points: '',
            sub: `Still to go: ${left.join(', ')}`, button: 'Try Again',
        }));
    }
}

// The garden the title card offers: the first one not yet tended.
function nextGarden() {
    const i = progress.best.findIndex((b, k) => !b && k <= progress.open);
    return i < 0 ? 0 : i;
}

function showTitle() {
    phases = [];
    whenSettled = null;
    state = 'idle';
    selected = null;
    hint = null;
    score = 0;
    setGarden(nextGarden());
    newBoard();
    say('');
    renderPlace();
    updateHud();
    showCard({
        title: 'Fruit of the Spirit', points: '', picker: true,
        sub: 'Press Space or Start to play',
        note: 'Galatians 5:22-23',
        button: garden ? `Start: ${GARDENS[garden].name}` : 'Start Game',
    });
    draw();
}

function pauseOrMenu() {
    if (state === 'running') {
        finishAnimation();
        state = 'paused';
        selected = null;
        hint = null;
        showCard({
            title: 'Paused', points: '', picker: true,
            sub: 'Your fruit will keep, or choose a garden', button: 'Resume',
        });
        draw();
    } else if (state === 'paused') {
        resume();
    } else if (state !== 'idle') {
        showTitle();
    }
}

function resume() {
    state = 'running';
    overlay.classList.remove('visible');
    renderTools();
    draw();
}

// The big button on the card, whatever the card is.
function mainAction() {
    finishAnimation();
    if (state === 'paused') resume();
    else if (state === 'over') startGame();
    else if (state === 'won') startGarden(garden + 1);
    else if (state === 'complete') showTitle();
    else if (state !== 'running') startGarden(garden);
}

// -----------------------------------------------------------------------
// Page furniture: the readouts, the goals and the card over the board
// -----------------------------------------------------------------------
let cardShownAt = 0;

function showCard({ title, points, sub, note = '', button, picker: withPicker = false }) {
    overlayTitle.textContent = title;
    overlayScore.textContent = points;
    overlaySub.textContent = sub;
    $('overlay-note').textContent = note;
    btnStart.textContent = button;
    overlay.classList.toggle('with-picker', withPicker);
    if (withPicker) renderPicker();
    overlay.classList.add('visible');
    cardShownAt = performance.now();
    renderTools();
}

function renderPicker() {
    picker.replaceChildren(...GARDENS.map((g, i) => {
        const b = document.createElement('button');
        const done = progress.best[i] > 0;
        const locked = i > progress.open;
        b.type = 'button';
        b.textContent = (done ? '✓ ' : '') + g.name;
        b.disabled = locked;
        b.className = done ? 'done' : '';
        b.setAttribute('aria-label', `Garden ${i + 1}, ${g.name}${locked ? ', not open yet' : done ? ', tended' : ''}`);
        b.addEventListener('click', () => startGarden(i));
        return b;
    }));
}

function renderTools() {
    btnHint.disabled = state !== 'running';
    btnMenu.disabled = state === 'idle';
}

function goalList(n = need, w = weedsLeft()) {
    if (mode === 'chase') return [];
    const g = GARDENS[garden];
    const list = Object.keys(g.gather).map((t) => ({ kind: +t, label: FRUIT_NAMES[t], left: n[t] }));
    if (g.weeds) list.push({ kind: 'weeds', label: 'weeds', left: w });
    return list;
}

// Things that change only when a round starts.
function renderPlace() {
    const g = GARDENS[garden];
    placeEl.textContent = mode === 'chase'
        ? 'Harvest Chase: the best score in 20 moves'
        : `Garden ${garden + 1} of ${GARDENS.length}: ${g.name}`;
    verseEl.textContent = mode === 'chase' || state === 'idle' ? MAIN_VERSE : `“${g.verse}” — ${g.ref}`;
    goalsEl.replaceChildren(...goalList().map((goal) => {
        const chip = document.createElement('span');
        chip.className = 'goal';
        chip.dataset.kind = goal.kind;
        const icon = document.createElement('canvas');
        icon.width = icon.height = 56;
        const g2 = icon.getContext('2d');
        if (goal.kind === 'weeds') drawWeeds(g2, 0, 0, 56, 2);
        else g2.drawImage(fruitSprite(goal.kind, 56), 0, 0);
        chip.append(icon, document.createElement('strong'));
        return chip;
    }));
    renderTools();
}

function hudNow() {
    return { score, movesLeft, need: need.slice(), weeds: weedsLeft() };
}

function showHud(h) {
    scoreEl.textContent = h.score;
    bestEl.textContent = mode === 'chase' ? best : progress.best[garden];
    movesEl.textContent = Math.max(0, h.movesLeft);
    movesEl.classList.toggle('low', state === 'running' && h.movesLeft <= 3);
    for (const goal of goalList(h.need, h.weeds)) {
        const chip = goalsEl.querySelector(`[data-kind="${goal.kind}"]`);
        if (!chip) continue;
        const done = goal.left <= 0;
        chip.classList.toggle('done', done);
        chip.lastChild.textContent = done ? '✓' : goal.left;
        chip.setAttribute('aria-label', done ? `${goal.label} done` : `${goal.left} ${goal.label} to go`);
    }
}

// While fruit is still falling the readouts follow the animation instead.
function updateHud() {
    if (!isAnimating()) showHud(hudNow());
}

let sayTimer = 0;
function say(text) {
    clearTimeout(sayTimer);
    messageEl.textContent = text;
    if (text) sayTimer = setTimeout(() => { messageEl.textContent = ''; }, 2600);
}

// -----------------------------------------------------------------------
// Drawing the fruit. They are drawn as shapes, not emoji, so that they look the
// same on every device and can be told apart by outline as well as colour.
// -----------------------------------------------------------------------
function ball(g, x, y, r, light, dark) {
    const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    grad.addColorStop(0, light);
    grad.addColorStop(1, dark);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
}

function leaf(g, x, y, size, angle) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = '#4d9a3a';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(size * 0.5, -size * 0.55, size, 0);
    g.quadraticCurveTo(size * 0.5, size * 0.4, 0, 0);
    g.fill();
    g.restore();
}

function stem(g, x1, y1, x2, y2) {
    g.strokeStyle = '#6b4423';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
}

function shape(g, light, dark, trace) {
    const grad = g.createRadialGradient(-14, -8, 4, 0, 4, 46);
    grad.addColorStop(0, light);
    grad.addColorStop(1, dark);
    g.fillStyle = grad;
    g.beginPath();
    trace();
    g.closePath();
    g.fill();
}

// Each draws in a box from -50 to 50.
const PAINT = [
    function apple(g) {
        shape(g, '#ff8a80', '#c1121f', () => {
            g.moveTo(0, -18);
            g.bezierCurveTo(14, -34, 42, -26, 38, 6);
            g.bezierCurveTo(35, 30, 16, 44, 0, 36);
            g.bezierCurveTo(-16, 44, -35, 30, -38, 6);
            g.bezierCurveTo(-42, -26, -14, -34, 0, -18);
        });
        stem(g, 0, -18, 4, -36);
        leaf(g, 4, -28, 24, -0.4);
    },
    function orange(g) {
        ball(g, 0, 3, 36, '#ffc168', '#ee7a08');
        g.fillStyle = 'rgba(150,70,0,0.4)';
        for (const [x, y] of [[-14, 14], [4, 22], [16, 6], [-20, -4], [14, -14], [-2, 2]]) {
            g.beginPath();
            g.arc(x, y, 1.8, 0, Math.PI * 2);
            g.fill();
        }
        leaf(g, 0, -30, 24, -0.25);
        leaf(g, 0, -30, 24, Math.PI + 0.25);
    },
    function lemon(g) {
        g.save();
        g.rotate(-0.55);
        shape(g, '#fff59d', '#e8b70a', () => {
            g.moveTo(-46, 0);
            g.bezierCurveTo(-36, -4, -32, -28, 0, -28);
            g.bezierCurveTo(32, -28, 36, -4, 46, 0);
            g.bezierCurveTo(36, 4, 32, 28, 0, 28);
            g.bezierCurveTo(-32, 28, -36, 4, -46, 0);
        });
        g.restore();
    },
    function pear(g) {
        shape(g, '#d9f08a', '#6d9f1f', () => {
            g.moveTo(0, -32);
            g.bezierCurveTo(18, -32, 14, -10, 24, 4);
            g.bezierCurveTo(40, 26, 22, 43, 0, 42);
            g.bezierCurveTo(-22, 43, -40, 26, -24, 4);
            g.bezierCurveTo(-14, -10, -18, -32, 0, -32);
        });
        stem(g, 0, -31, 5, -44);
    },
    function blueberry(g) {
        ball(g, 0, 2, 36, '#8fb8ff', '#264a9c');
        g.fillStyle = '#17306b';
        g.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            const r = i % 2 ? 6 : 15;
            g.lineTo(Math.cos(a) * r, -8 + Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
    },
    function grapes(g) {
        stem(g, 0, -24, 0, -44);
        leaf(g, 0, -36, 24, -0.1);
        for (const [x, y] of [[-24, -16], [0, -18], [24, -16], [-12, 3], [12, 3], [0, 23]]) {
            ball(g, x, y, 14, '#d9a6f5', '#7424a3');
        }
        ball(g, 0, 37, 9, '#d9a6f5', '#7424a3');
    },
];

const sprites = new Map();
function fruitSprite(t, px) {
    const key = `${t}@${px}`;
    if (!sprites.has(key)) {
        const s = document.createElement('canvas');
        s.width = s.height = px;
        const g = s.getContext('2d');
        g.translate(px / 2, px / 2);
        g.scale(px / 100, px / 100);
        PAINT[t](g);
        sprites.set(key, s);
    }
    return sprites.get(key);
}

// Weeds grow at the edges of a spot so the fruit on it can still be read.
function drawWeeds(g, x, y, size, layers) {
    g.save();
    g.translate(x, y);
    g.scale(size / 60, size / 60);
    g.fillStyle = layers > 1 ? 'rgba(52,104,38,0.72)' : 'rgba(104,150,72,0.5)';
    g.beginPath();
    g.roundRect(2, 2, 56, 56, 9);
    g.fill();
    g.strokeStyle = layers > 1 ? '#1f4417' : '#4b7a34';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    for (const [bx, by] of layers > 1 ? [[11, 57], [49, 57], [11, 17], [49, 17]] : [[11, 57], [49, 57]]) {
        for (const lean of [-6, 0, 6]) {
            g.moveTo(bx, by - 2);
            g.quadraticCurveTo(bx, by - 9, bx + lean, by - 14);
        }
    }
    g.stroke();
    g.restore();
}

// -----------------------------------------------------------------------
// Rendering
// -----------------------------------------------------------------------
let scale = 1;                // canvas pixels per logical unit

// Match the canvas to the size it is shown at, so it stays sharp everywhere.
function resizeCanvas() {
    const px = Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
    if (canvas.width !== px) {
        canvas.width = canvas.height = px;
        sprites.clear();
    }
    scale = px / WIDTH;
    draw();
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

function draw() {
    const p = phases[0];
    const t = p ? Math.min(1, phaseTime / p.ms) : 1;
    const gems = p ? p.board : board;
    const ground = p ? p.weeds : weeds;
    const soil = mode === 'chase' ? ['#f5ead2', '#eadbbb'] : GARDENS[garden].soil;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            ctx.fillStyle = soil[(r + c) % 2];
            ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
            if (ground[r][c]) drawWeeds(ctx, c * CELL, r * CELL, CELL, ground[r][c]);
        }
    }

    if (selected) ring(selected, '#7c3aed', 'rgba(124,58,237,0.18)');

    const going = new Set(p && p.kind === 'clear' ? p.matches.map((m) => m.r * GRID + m.c) : []);
    for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
            if (gems[r][c] < 0) continue;
            let dx = 0;
            let dy = 0;
            let size = 1;
            if (p) {
                if (p.kind === 'fall') {
                    dy = -p.dist[r][c] * (1 - ease(t));
                } else if (p.kind === 'swap' || p.kind === 'refuse') {
                    // A refused swap leans over and comes back.
                    const k = p.kind === 'swap' ? ease(t) : 0.35 * Math.sin(Math.PI * t);
                    const [to, from] = r === p.a.r && c === p.a.c ? [p.b, p.a]
                        : r === p.b.r && c === p.b.c ? [p.a, p.b] : [null, null];
                    if (to) { dx = (to.c - from.c) * k; dy = (to.r - from.r) * k; }
                } else if (p.kind === 'clear' && going.has(r * GRID + c)) {
                    size = t < 0.35 ? 1 + 0.5 * t : 1.175 * (1 - (t - 0.35) / 0.65);
                } else if (p.kind === 'grow') {
                    size = ease(t);
                }
            }
            drawGem(r + dy, c + dx, gems[r][c], size);
        }
    }

    if (p && p.kind === 'clear') drawPoints(p, t);
    if (hint) for (const cell of hint) ring(cell, '#0f766e', 'rgba(45,212,191,0.28)');
    if (cursorShown && state === 'running') {
        ctx.setLineDash([9, 6]);
        ring(cursor, '#1f2937', 'transparent');
        ctx.setLineDash([]);
    }
}

function ring({ r, c }, stroke, fill) {
    ctx.beginPath();
    ctx.roundRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6, 10);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
}

function drawGem(r, c, t, size) {
    const box = CELL * 0.94 * size;
    if (box <= 0) return;
    ctx.drawImage(fruitSprite(t, Math.max(1, Math.round(CELL * 0.94 * scale))),
        (c + 0.5) * CELL - box / 2, (r + 0.5) * CELL - box / 2, box, box);
}

// The points a clear is worth, over the middle of the fruit that made it.
function drawPoints(p, t) {
    const mean = (k) => p.matches.reduce((sum, m) => sum + m[k], 0) / p.matches.length;
    const x = Math.min(WIDTH - 60, Math.max(60, (mean('c') + 0.5) * CELL));
    const y = Math.max(26, (mean('r') + 0.5) * CELL - 14 * t);
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffbeb';
    ctx.strokeText(`+${p.points}`, x, y);
    ctx.fillStyle = '#7c2d12';
    ctx.fillText(`+${p.points}`, x, y);
}

// -----------------------------------------------------------------------
// Wiring
// -----------------------------------------------------------------------
// A press that stays put is a click on a cell; one that is dragged half a cell
// swaps that fruit with its neighbour. Mouse, finger and pen all come this way.
let press = null;             // { id, x, y, r, c } while a fruit is held

function boardPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * GRID, y: ((e.clientY - rect.top) / rect.height) * GRID };
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || state !== 'running' || isAnimating()) return;
    const { x, y } = boardPoint(e);
    cursorShown = false;
    press = { id: e.pointerId, x, y, r: Math.floor(y), c: Math.floor(x) };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the press still works */ }
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { x, y } = boardPoint(e);
    const dx = x - press.x;
    const dy = y - press.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.5) return;
    const from = { r: press.r, c: press.c };
    const to = Math.abs(dx) > Math.abs(dy)
        ? { r: from.r, c: from.c + Math.sign(dx) }
        : { r: from.r + Math.sign(dy), c: from.c };
    press = null;
    selected = null;
    trySwap(from, to);
    draw();
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { r, c } = press;
    press = null;
    clickCell(r, c);
});
canvas.addEventListener('pointercancel', () => { press = null; });

const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && !e.repeat) { pauseOrMenu(); return; }
    if ((e.key === 'h' || e.key === 'H') && !e.repeat) { showHint(); return; }

    const go = e.key === ' ' || e.key === 'Enter';
    if (go && e.target instanceof HTMLButtonElement) return; // the button answers for itself

    if (state !== 'running') {
        if (!go) return;
        e.preventDefault();
        // A key still held from play, or one hit just as the card lands, is not an answer to it.
        const settledIn = state === 'idle' || state === 'paused' || performance.now() - cardShownAt > 300;
        if (!e.repeat && !isAnimating() && settledIn) mainAction();
        return;
    }

    const step = STEPS[e.key];
    if (!step && !go) return;
    e.preventDefault();
    if (isAnimating()) return;
    if (go) {
        if (e.repeat) return;
        if (cursorShown) clickCell(cursor.r, cursor.c);
        cursorShown = true;
    } else {
        cursorShown = true;
        const to = { r: cursor.r + step[0], c: cursor.c + step[1] };
        if (!inBounds(to.r, to.c)) return;
        if (selected) {
            const from = selected;
            const beside = { r: from.r + step[0], c: from.c + step[1] };
            selected = null;
            if (trySwap(from, beside)) cursor = beside;
        } else {
            cursor = to;
        }
    }
    draw();
});

btnStart.addEventListener('click', mainAction);
btnChase.addEventListener('click', startGame);
btnHint.addEventListener('click', showHint);
btnMenu.addEventListener('click', pauseOrMenu);
// After a mouse click, give Space back to the board.
for (const b of [btnHint, btnMenu]) b.addEventListener('click', (e) => { if (e.detail) b.blur(); });

new ResizeObserver(resizeCanvas).observe(canvas);
window.addEventListener('resize', resizeCanvas); // also catches a change of pixel density

// -----------------------------------------------------------------------
// Init (title card)
// -----------------------------------------------------------------------
best = wholeNumber(parseInt(readStore('match3-best'), 10));
progress = loadProgress();
showTitle();
resizeCanvas();
