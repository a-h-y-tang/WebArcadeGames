// Lamp unto My Feet: the game around the rules in rules.js and the saves in
// scores.js. The state lives on the global scope on purpose: the Playwright
// suite drives the engine directly (loadLevel, rotate, retrace, step, draw).

const SOLVED_PAUSE_MS = 700;    // time to see the lit board
const SWING_MS = 140;           // a mirror turning
const KINDLE_MS = 300;          // a lamp catching light
const FIT_CHECK_MS = 200;
const MIN_WIDTH = 220;
const MAX_WIDTH = 1000;
const MARGIN = 24;              // kept clear around the game
const GAP = 8;                  // the gaps in style.css
const SIDE_COLUMN = 190 + 14;
const NEAR_MISS = 0.85;         // a finger this many cells from a mirror still turns it

let grid = [];
let level = 0;
let moves = 0;
let hints = 0;                  // hints taken on this board
let hint = null;                // [c, r] of the device the hint points at
let state = 'title';            // 'title' | 'playing' | 'solved' | 'complete'
let run = null;                 // the journey being walked, or null on a single board
let beam = { segments: [], lit: new Set(), litCount: 0, targets: 0, hitMine: false };
let cursor = { c: 0, r: 0 };
let cursorShown = false;        // only once the keyboard is used
let bests = loadBests();
let progress = loadProgress(bests);
let pulse = 0;
let autoStep = true;

const swings = new Map();       // "c,r" -> when that device was turned
const kindled = new Map();      // "c,r" -> when that lamp was lit
let solvedTimer = null;
let touching = false;           // the last press was a finger

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Playing a board
// ---------------------------------------------------------------------------

function loadLevel(index) {
    clearTimeout(solvedTimer);
    level = Math.max(0, Math.min(LEVELS.length - 1, index));
    grid = parseLevel(LEVELS[level]);
    moves = 0;
    hints = 0;
    hint = null;
    state = 'playing';
    cursor = { c: 0, r: 0 };
    swings.clear();
    kindled.clear();
    hidePanel();
    retrace();
}

/** Puts the mirrors back. On a journey, the turns and hints used still count. */
function resetLevel() {
    if (state === 'title' || (run && state !== 'playing')) return;
    const used = run ? { moves, hints } : { moves: 0, hints: 0 };
    loadLevel(level);
    ({ moves, hints } = used);
    updateHud();
    keepRun();
}

function nextLevel() {
    if (level + 1 < LEVELS.length) loadLevel(level + 1);
    keepRun();
}

const solved = () => isSolved(beam);

/** Follows the light again after any change to the board. */
function retrace() {
    beam = traceBeam();
    const now = performance.now();
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (grid[r][c].kind !== 'target') continue;
            const key = `${c},${r}`;
            grid[r][c].lit = beam.lit.has(key);
            if (!grid[r][c].lit) kindled.delete(key);
            else if (!kindled.has(key)) kindled.set(key, now);
        }
    }
    if (state === 'playing' && solved()) finishLevel();
    updateHud();
}

/** Turns a mirror or splitter. Returns whether the board changed. */
function rotate(c, r) {
    const cell = state === 'playing' && grid[r] && grid[r][c];
    if (!isTurnable(cell)) return false;
    cell.state = 1 - cell.state;
    moves++;
    hint = null;
    swings.set(`${c},${r}`, performance.now());
    retrace();
    if (state === 'playing') {
        keepRun();
        announce(`${beam.litCount} of ${beam.targets} lamps lit.${beam.hitMine ? ' The light falls into a pit.' : ''}`);
    }
    return true;
}

function showHint() {
    if (state !== 'playing' || hint) return;
    hint = fewestTurns(grid)[0];
    hints++;
    keepRun();
    updateHud();
    announce(`Hint: turn the mirror in row ${hint[1] + 1}, column ${hint[0] + 1}.`);
}

function finishLevel() {
    const { par, ref, verse } = LEVELS[level];
    const number = level + 1;
    const last = number === LEVELS.length;
    state = last ? 'complete' : 'solved';
    hint = null;

    if (!hints && !(bests[number] <= moves)) bests[number] = moves;
    progress = Math.max(progress, number + 1);
    store.set(BEST_KEY, JSON.stringify(bests));
    store.set(PROGRESS_KEY, String(progress));

    let points = '';
    if (run) {
        const won = boardPoints(moves, par, hints);
        Object.assign(run, { level: number, points: run.points + won, moves: 0, hints: 0, states: '', over: last });
        saveRun(run);
        points = `+${won} points, ${run.points} in all`;
    }
    const verdict = hints ? `, with ${plural(hints, 'hint')}` : moves === par ? ' — perfect' : '';
    const panel = {
        title: last ? 'All boards complete' : 'Board solved',
        sub: `${plural(moves, 'turn')} — par ${par}${verdict}`,
        points,
        verse: { ref, verse },
        buttons: {
            ...(!last ? { 'btn-next': 'Next board' } : run ? { 'btn-next': 'See your score' } : {}),
            ...(run ? {} : { 'btn-again': 'Play again', 'btn-home': 'Menu' }),
        },
    };
    announce(`${panel.title}. ${panel.sub}`);
    clearTimeout(solvedTimer);
    solvedTimer = setTimeout(() => showPanel(panel), SOLVED_PAUSE_MS);
}

/** On from a solved board: the next one, or the end of the journey. */
function goOn() {
    if (state === 'solved') nextLevel();
    else if (state === 'complete' && run) endJourney();
}

// ---------------------------------------------------------------------------
// Journeys: every board in turn, for a score
// ---------------------------------------------------------------------------

const deviceStates = () => devicesOf(grid).map(([c, r]) => grid[r][c].state).join('');

/** Notes the board as it stands, so that a journey survives the page closing. */
function keepRun() {
    if (!run) return;
    if (state === 'playing') Object.assign(run, { moves, hints, states: deviceStates() });
    saveRun(run);
}

function startJourney() {
    run = newRun();
    loadLevel(0);
    keepRun();
}

function continueJourney(saved) {
    run = saved;
    const { moves: used, hints: taken, states } = saved;
    loadLevel(saved.level);
    const devices = devicesOf(grid);
    if (/^[01]*$/.test(states) && states.length === devices.length) {
        devices.forEach(([c, r], i) => { grid[r][c].state = Number(states[i]); });
    }
    moves = used;
    hints = taken;
    retrace();
    keepRun();
}

/** Ends the journey in hand, or the one put by, and counts it up. */
function endJourney() {
    const ended = run || loadRun();
    run = null;
    if (!ended || !ended.points) {  // nothing to count: the button says "Start again"
        startJourney();
        return;
    }
    // Kept until the name is in, in case the page closes at the form.
    ended.over = true;
    saveRun(ended);
    showResult(ended);
}

function showResult(ended) {
    state = 'title';
    const { points, ms, level: boards } = ended;
    const line = `${points} points for ${plural(boards, 'board')}, in ${clock(ms)}.`;
    const title = boards === LEVELS.length ? 'Every lamp is shining' : 'Journey ended';
    if (rankOf(points, ms) < 0) {
        clearRun();
        showPanel({ title, sub: `${line} Not among the top five this time.`, scores: -1, buttons: { 'btn-home': 'Menu' } });
        return;
    }
    $('name-input').value = store.get(NAME_KEY) === null ? '' : cleanName(store.get(NAME_KEY));
    showPanel({ title, sub: `${line} That is among the top five!`, form: true, buttons: {} });
}

function signScore() {
    const ended = loadRun();
    if (!ended || !ended.over) {    // signed in another tab, which may be on a new journey
        showScores();
        return;
    }
    const name = cleanName($('name-input').value);
    store.set(NAME_KEY, name);
    const place = addScore(name, ended.points, ended.ms);
    clearRun();
    showScores(place);
}

// ---------------------------------------------------------------------------
// Panels. One card shows the title, a solved board, the boards, the name form
// and the high scores; each names the parts it wants.
// ---------------------------------------------------------------------------

function showPanel({ title, sub = '', points = '', verse = null, form = false, scores = null, boards = false, buttons }) {
    $('overlay-title').textContent = title;
    $('overlay-sub').textContent = sub;
    $('overlay-points').textContent = points;
    const quote = $('overlay-verse');
    quote.textContent = '';
    if (verse) {
        const cite = document.createElement('cite');
        cite.textContent = verse.ref;
        quote.append(`“${verse.verse}”`, cite);
    }
    $('name-form').hidden = !form;
    renderScores(scores);
    renderBoards(boards);
    for (const button of document.querySelectorAll('.buttons button')) {
        button.hidden = !(button.id in buttons);
        if (!button.hidden) button.textContent = buttons[button.id];
    }
    $('overlay').hidden = false;
    $('play').inert = true;
    const first = form ? $('name-input') : document.querySelector('.buttons button:not([hidden])');
    // On a phone the card itself: a field there would bring up the keyboard.
    const finger = window.matchMedia('(pointer: coarse)').matches;
    (finger ? document.querySelector('.card') : first).focus({ preventScroll: true });
    if (form && !finger) first.select();
}

function hidePanel() {
    // At once, so that the next key goes to the board and not to a hidden button.
    if ($('overlay').contains(document.activeElement)) document.activeElement.blur();
    $('overlay').hidden = true;
    $('play').inert = false;
}

function showHome() {
    clearTimeout(solvedTimer);
    keepRun();
    run = null;
    state = 'title';
    hint = null;
    const saved = loadRun();
    if (saved && saved.over) {
        showResult(saved);
        return;
    }
    showPanel({
        title: 'Lamp unto My Feet',
        sub: 'Turn the mirrors so that one light reaches every lamp, and stays out of the dark pits.',
        verse: LEVELS[0],
        buttons: {
            'btn-journey': saved ? `Continue at board ${saved.level + 1}` : 'Set out',
            ...(saved ? { 'btn-end': saved.points ? `End with ${saved.points} points` : 'Start again' } : {}),
            'btn-boards': 'Boards',
            'btn-scores': 'High scores',
        },
    });
}

function onJourney() {
    const saved = loadRun();
    if (saved && saved.over) showResult(saved);
    else if (saved) continueJourney(saved);
    else startJourney();
}

function showBoards() {
    showPanel({
        title: 'Boards',
        sub: 'Play one board by itself. ★ marks a par.',
        boards: true,
        buttons: { 'btn-home': 'Back' },
    });
}

/** The high scores, with the one at `mine` picked out. */
function showScores(mine = -1) {
    const any = loadScores().length > 0;
    showPanel({
        title: 'High scores',
        sub: any ? '' : 'No journeys yet. Set out, and yours can be the first.',
        scores: mine,
        buttons: { 'btn-home': 'Back' },
    });
}

/** Fills in the list, or puts it away if `mine` is null or it is empty. */
function renderScores(mine) {
    const list = mine === null ? [] : loadScores();
    $('scores').hidden = !list.length;
    $('scores').tBodies[0].replaceChildren(...list.map(({ name, score, ms }, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, name, score, clock(ms)]) row.insertCell().textContent = text;
        return row;
    }));
}

function renderBoards(shown) {
    $('level-select').hidden = !shown;
    $('level-select').replaceChildren(...(shown ? LEVELS : []).map((lv, i) => {
        const number = i + 1;
        const best = bests[number];
        const open = number <= progress;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'level-btn';
        button.disabled = !open;
        button.title = open ? lv.name : 'Locked';
        button.classList.toggle('cleared', number < progress);
        button.classList.toggle('perfect', best === lv.par);
        const note = document.createElement('small');
        note.textContent = !open ? 'locked' : best === lv.par ? '★ par' : best ? `${best}, par ${lv.par}` : `par ${lv.par}`;
        button.append(String(number), note);
        button.addEventListener('click', () => loadLevel(i));
        return button;
    }));
}

function announce(text) {
    $('announce').textContent = text;
}

function updateHud() {
    const { name, par, tip } = LEVELS[level];
    $('level').textContent = `${level + 1} / ${LEVELS.length}`;
    $('level-name').textContent = name;
    $('run').textContent = run ? `${run.points} points` : 'Single board';
    $('targets').textContent = `${beam.litCount} / ${beam.targets}`;
    $('moves').textContent = String(moves);
    $('par').textContent = String(par);
    $('best').textContent = String(bests[level + 1] || '—');
    const message = $('message');
    message.classList.toggle('warn', beam.hitMine && !hint);
    message.textContent = hint ? `Turn the glowing mirror.${run ? ' (20 points)' : ''}`
        : beam.hitMine ? 'A dark pit is swallowing the light!'
            : tip || '';
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** The device a press at this point of the window means, or null. */
function deviceAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width * COLS;
    const y = (clientY - rect.top) / rect.height * ROWS;
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (isTurnable(grid[r] && grid[r][c])) return [c, r];
    if (!touching) return null;
    const away = ([dc, dr]) => Math.hypot(dc + 0.5 - x, dr + 0.5 - y);
    const near = devicesOf(grid).sort((a, b) => away(a) - away(b))[0];
    return near && away(near) <= NEAR_MISS ? near : null;
}

function onPress(event) {
    event.preventDefault();
    const device = deviceAt(event.clientX, event.clientY);
    cursorShown = false;
    if (!device) return;
    cursor = { c: device[0], r: device[1] };
    rotate(...device);
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function describeCell({ c, r }) {
    const cell = grid[r][c];
    const names = {
        empty: 'empty', wall: 'wall', mine: 'dark pit', emitter: 'great lamp', target: cell.lit ? 'lit lamp' : 'unlit lamp',
        mirror: cell.fixed ? 'fixed mirror' : 'mirror', splitter: 'splitter',
    };
    return `Row ${r + 1}, column ${c + 1}: ${names[cell.kind]}.`;
}

function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (event.target.id === 'name-input') return;
    const letter = key.toLowerCase();

    if (key === 'Escape') {
        // The name form has nothing behind it to go back to.
        if (!event.repeat && $('name-form').hidden) showHome();
        return;
    }
    if (letter === 'n' && !event.repeat) {
        goOn();
        return;
    }
    if (letter === 'r' && !event.repeat) {
        resetLevel();
        return;
    }
    if (state !== 'playing') return;
    if (Object.hasOwn(ARROWS, key)) {
        event.preventDefault();
        const [dc, dr] = ARROWS[key];
        cursor.c = Math.max(0, Math.min(COLS - 1, cursor.c + dc));
        cursor.r = Math.max(0, Math.min(ROWS - 1, cursor.r + dr));
        cursorShown = true;
        announce(describeCell(cursor));
        return;
    }
    if (key === ' ' || key === 'Enter') {
        // A button reached with Tab keeps its own keys.
        if (event.target.closest && event.target.closest('button')) return;
        event.preventDefault();
        cursorShown = true;
        if (!event.repeat) rotate(cursor.c, cursor.r);
        return;
    }
    if (letter === 'h' && !event.repeat) showHint();
}

function onClick(id, action) {
    $(id).addEventListener('click', (event) => {
        // A mouse or finger must not leave a button holding Space and Enter.
        if (event.detail > 0) $(id).blur();
        action();
    });
}

// ---------------------------------------------------------------------------
// Fitting the window. The board is as wide as the window allows once what is
// around it has been measured.
// ---------------------------------------------------------------------------
let lastFit = '';
let nextFitCheck = 0;

function fitBoard() {
    const play = $('play');
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    play.classList.toggle('side', side);
    let availW = innerWidth - 16;
    let availH = innerHeight - MARGIN;
    if (side) {
        availW -= SIDE_COLUMN;
    } else {
        for (const child of play.children) {
            if (child !== canvas && child.offsetHeight) availH -= child.offsetHeight + GAP;
        }
    }
    const width = Math.floor(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, availW, availH * COLS / ROWS)));
    const dpr = window.devicePixelRatio || 1;
    const fit = `${width} ${side} ${dpr}`;
    if (fit === lastFit) return;
    lastFit = fit;
    document.documentElement.style.setProperty('--w', `${width}px`);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(width * dpr * ROWS / COLS);
    draw();
}

// ---------------------------------------------------------------------------
// Drawing, in units where a cell is TILE wide
// ---------------------------------------------------------------------------

function step(dt) {
    pulse += dt;
}

/** How far on a change that began at `from` is, from 0 to 1. */
function since(from, ms) {
    if (from === undefined || calm.matches) return 1;
    return Math.max(0, Math.min(1, (performance.now() - from) / ms));
}

function drawFloor() {
    const sky = ctx.createLinearGradient(0, 0, 0, ROWS * TILE);
    sky.addColorStop(0, '#1a2443');
    sky.addColorStop(1, '#0e1428');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
    ctx.fillStyle = 'rgba(150, 170, 230, 0.045)';
    for (let r = 0; r < ROWS; r++) {
        for (let c = r % 2; c < COLS; c += 2) ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
    }
}

function drawWall(x, y) {
    ctx.fillStyle = '#4a4760';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, TILE - 6, TILE - 6, 5);
    ctx.fill();
    // Three courses of stone, the joints staggered.
    ctx.strokeStyle = '#2b2a40';
    ctx.lineWidth = 2.5;
    const h = (TILE - 6) / 3;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
        const top = y + 3 + i * h;
        if (i) { ctx.moveTo(x + 3, top); ctx.lineTo(x + TILE - 3, top); }
        for (const at of i % 2 ? [18, 42] : [30]) { ctx.moveTo(x + at, top); ctx.lineTo(x + at, top + h); }
    }
    ctx.stroke();
}

/** The great lamp: a brass lantern, open on the side it shines from. */
function drawEmitter(x, y, dir) {
    ctx.save();
    ctx.translate(x + TILE / 2, y + TILE / 2);
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
    glow.addColorStop(0, `rgba(255, 205, 110, ${0.65 + 0.12 * Math.sin(pulse * 5)})`);
    glow.addColorStop(1, 'rgba(255, 205, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-34, -34, 68, 68);
    ctx.rotate(dir * Math.PI / 2);
    ctx.fillStyle = '#b5812f';
    ctx.strokeStyle = '#ffdf9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, -15);
    ctx.lineTo(8, -10);
    ctx.arc(-4, 0, 16, -0.7, 0.7, true);
    ctx.lineTo(24, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6da';
    ctx.beginPath();
    ctx.arc(-2, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawDevice(x, y, cell, key) {
    if (!cell.fixed) {
        ctx.fillStyle = 'rgba(140, 170, 240, 0.14)';
        ctx.strokeStyle = 'rgba(160, 188, 250, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x + 5, y + 5, TILE - 10, TILE - 10, 9);
        ctx.fill();
        ctx.stroke();
    }
    const half = 26;
    const turned = since(swings.get(key), SWING_MS);
    const to = cell.state === 0 ? -1 : 1;                   // '/' leans one way, '\' the other
    const angle = (Math.PI / 4) * (to - 2 * to * (1 - turned));
    ctx.save();
    ctx.translate(x + TILE / 2, y + TILE / 2);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    const bar = (style, width) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(-half, 0);
        ctx.lineTo(half, 0);
        ctx.stroke();
    };
    if (cell.kind === 'splitter') {
        bar('rgba(120, 225, 255, 0.3)', 11);
        ctx.setLineDash([7, 8]);
        bar('#8ef0ff', 4);
    } else {
        bar(cell.fixed ? '#6b4a1c' : '#5a6b94', 9);
        bar(cell.fixed ? '#ffb75e' : '#eef4ff', 4);
    }
    ctx.restore();
}

/** A clay lamp, with a flame while the light reaches it. */
function drawTarget(x, y, cell, key) {
    const cx = x + TILE / 2 - 2;
    const cy = y + TILE / 2;
    const heat = cell.lit ? since(kindled.get(key), KINDLE_MS) : 0;
    if (heat) {
        const size = (26 + 3 * Math.sin(pulse * 6)) * heat;
        const halo = ctx.createRadialGradient(cx + 14, cy - 8, 1, cx + 14, cy - 8, size + 1);
        halo.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
        halo.addColorStop(1, 'rgba(255, 214, 120, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(x - TILE / 2, y - TILE / 2, TILE * 2, TILE * 2);
    }
    ctx.fillStyle = cell.lit ? '#d98548' : '#a07860';
    ctx.strokeStyle = cell.lit ? '#ffd9a0' : '#d3ab90';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 5);
    ctx.quadraticCurveTo(cx - 14, cy - 4, cx, cy - 3);
    ctx.lineTo(cx + 18, cy - 1);
    ctx.quadraticCurveTo(cx + 14, cy + 15, cx - 2, cy + 16);
    ctx.quadraticCurveTo(cx - 15, cy + 15, cx - 17, cy + 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 20, cy + 4, 5, 0.6, 5.4);
    ctx.stroke();
    ctx.fillStyle = '#3b2a1f';
    ctx.beginPath();
    ctx.ellipse(cx - 2, cy + 2, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (heat) {
        const tall = 20 * heat * (1 + 0.1 * Math.sin(pulse * 14));
        ctx.fillStyle = '#fff0b8';
        ctx.strokeStyle = '#ff9f3c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + 15, cy);
        ctx.quadraticCurveTo(cx + 23, cy - tall * 0.45, cx + 15, cy - tall);
        ctx.quadraticCurveTo(cx + 7, cy - tall * 0.45, cx + 15, cy);
        ctx.fill();
        ctx.stroke();
    }
}

function drawMine(x, y) {
    const cx = x + TILE / 2;
    const cy = y + TILE / 2;
    ctx.fillStyle = '#5b5470';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 25, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    const pit = ctx.createLinearGradient(0, cy - 17, 0, cy + 17);
    pit.addColorStop(0, '#000000');
    pit.addColorStop(1, '#241d38');
    ctx.fillStyle = pit;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1, 21, 16, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawBeam() {
    const flicker = 0.92 + 0.08 * Math.sin(pulse * 9);
    ctx.lineCap = 'round';
    for (const [color, alpha, width] of [['255, 190, 80', 0.22, 15], ['255, 214, 120', 0.6, 7], ['255, 250, 230', 0.95, 2.5]]) {
        ctx.strokeStyle = `rgba(${color}, ${alpha * flicker})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const s of beam.segments) {
            ctx.moveTo(s.x1, s.y1);
            ctx.lineTo(s.x2, s.y2);
        }
        ctx.stroke();
    }
    ctx.lineCap = 'butt';
}

function drawFrame(c, r, color, width, inset) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.roundRect(c * TILE + inset, r * TILE + inset, TILE - 2 * inset, TILE - 2 * inset, 9);
    ctx.stroke();
}

function eachCell(kinds, paint) {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (kinds.includes(grid[r][c].kind)) paint(c * TILE, r * TILE, grid[r][c], `${c},${r}`);
        }
    }
}

function draw() {
    ctx.setTransform(canvas.width / (COLS * TILE), 0, 0, canvas.height / (ROWS * TILE), 0, 0);
    drawFloor();
    eachCell(['wall'], drawWall);
    eachCell(['mine'], drawMine);
    drawBeam();
    eachCell(['emitter'], (x, y, cell) => drawEmitter(x, y, cell.dir));
    eachCell(['mirror', 'splitter'], drawDevice);
    eachCell(['target'], drawTarget);
    if (hint) {
        ctx.fillStyle = 'rgba(255, 207, 107, 0.3)';
        ctx.fillRect(hint[0] * TILE + 5, hint[1] * TILE + 5, TILE - 10, TILE - 10);
        drawFrame(hint[0], hint[1], `rgba(255, 207, 107, ${0.75 + 0.25 * Math.sin(pulse * 5)})`, 5, 3);
    }
    if (cursorShown && state === 'playing') {
        drawFrame(cursor.c, cursor.r, isTurnable(grid[cursor.r][cursor.c]) ? '#8fd3ff' : 'rgba(143, 211, 255, 0.5)', 3, 1.5);
    }
}

let lastFrame = 0;

function frame(now) {
    // Capped, so the time a tab spends hidden or asleep is not counted.
    const ms = lastFrame ? Math.min(1000, now - lastFrame) : 0;
    lastFrame = now;
    if (run && state === 'playing') run.ms += ms;
    if (autoStep && !calm.matches) step(Math.min(0.05, ms / 1000));
    if (now >= nextFitCheck) {
        nextFitCheck = now + FIT_CHECK_MS;
        fitBoard();
    }
    draw();
    window.requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (event) => { touching = event.pointerType === 'touch'; });
canvas.addEventListener('click', onPress);
canvas.addEventListener('contextmenu', onPress);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', fitBoard);
window.addEventListener('pagehide', keepRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepRun(); });
$('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    signScore();
});
onClick('btn-hint', showHint);
onClick('btn-reset', resetLevel);
onClick('btn-menu', showHome);
onClick('btn-next', goOn);
onClick('btn-again', resetLevel);
onClick('btn-journey', onJourney);
onClick('btn-end', endJourney);
onClick('btn-boards', showBoards);
onClick('btn-scores', () => showScores());
onClick('btn-home', showHome);

loadLevel(Math.min(progress, LEVELS.length) - 1);   // a board to see behind the title
showHome();
fitBoard();
window.requestAnimationFrame(frame);
