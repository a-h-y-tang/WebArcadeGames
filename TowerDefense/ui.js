// Tower Defense: figures, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const gameEl = document.querySelector('.game');
const paletteEl = document.querySelector('.palette');
const boardWrap = document.querySelector('.board-wrap');
const buildBar = byId('build-bar');
const btnBuild = byId('btn-build');
const btnSpeed = byId('btn-speed');
const btnPause = byId('btn-pause');
const btnWave = byId('btn-wave');
const towerButtons = [...document.querySelectorAll('.tower-btn')];
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnRestart = byId('btn-restart');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/**
 * True when the game is played by finger: then a tap aims first and builds second, as a
 * cell is far smaller than a fingertip. ?touch=1 and ?touch=0 force it either way, as in
 * the shared touch layer.
 */
function isCoarsePointer() {
    const forced = /[?&]touch=([01])/.exec(location.search);
    if (forced) return forced[1] === '1';
    return window.matchMedia('(pointer: coarse)').matches ||
        (window.matchMedia('(hover: none)').matches && navigator.maxTouchPoints > 0);
}

const touchBuild = isCoarsePointer();
const hover = { col: -1, row: -1 }; // the cell the mark is on
let selection = null;               // the cell a finger has aimed at, or null
let keyAim = false;                 // the arrow keys are moving the mark

// ---------------------------------------------------------------------------
// Figures and buttons
// ---------------------------------------------------------------------------

let best = loadBest();

/** Writes only what has changed: this runs every frame. */
function setText(el, text) {
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText(byId('wave'), `${wave} / ${MAX_WAVES}`);
    setText(byId('wave-name'), `${PLACES[place - 1].name}: ${WAVE_NAMES[wave - 1]}`);
    setText(byId('gold'), gold);
    setText(byId('lives'), lives);
    setText(byId('score'), score);
    setText(byId('best'), Math.max(best, score));
    btnWave.disabled = state !== 'running' || waveActive;
    setText(btnSpeed, speedMult === 1 ? '▶ 1×' : '▶▶ 2×');
    btnSpeed.classList.toggle('fast', speedMult !== 1);
    btnSpeed.setAttribute('aria-pressed', speedMult !== 1);
    for (const btn of towerButtons) {
        const { type } = btn.dataset;
        btn.classList.toggle('selected', type === selectedType);
        btn.setAttribute('aria-pressed', type === selectedType);
        btn.classList.toggle('unaffordable', gold < TOWER_TYPES[type].cost);
    }
    updateBuildBar();
}

// --- The aim bar, on touch screens only ---

/** What the Build button would do at the aimed cell: { text, ok }. */
function buildAction() {
    const { col, row } = selection;
    if (isOnPath(col, row)) return { text: 'The road: no building here', ok: false };
    const kind = blockedCells.get(cellKey(col, row));
    if (kind) return { text: `${{ rock: 'Rock', tree: 'Trees', water: 'Water' }[kind]}: no building here`, ok: false };
    const tower = towerAt(col, row);
    const def = TOWER_TYPES[tower ? tower.type : selectedType];
    if (tower && tower.level >= MAX_LEVEL) return { text: `${def.name}: as strong as it can be`, ok: false };
    const text = tower ? `Upgrade ${def.name} to ${'★'.repeat(tower.level + 1)}` : `Build ${def.name}`;
    return gold >= def.cost
        ? { text: `${text}, ${def.cost}g`, ok: true }
        : { text: `${text}: not enough gold`, ok: false };
}

function updateBuildBar() {
    // It stays for the whole game: if it came and went it would shift the board under the
    // finger that is aiming.
    buildBar.hidden = !touchBuild || state === 'idle';
    if (buildBar.hidden) return;
    const { text, ok } = selection ? buildAction() : { text: 'Tap a cell to aim', ok: false };
    setText(byId('build-info'), text);
    btnBuild.disabled = !ok;
}

function confirmSelection() {
    if (selection && state === 'running') actOnCell(selection.col, selection.row);
}

function clearSelection() {
    selection = null;
    keyAim = false;
    hover.col = hover.row = -1;
    updateBuildBar();
}

/** One click on a cell: upgrade what is there, or build what is selected. */
function actOnCell(col, row) {
    if (!inGrid(col, row)) return false;
    return towerAt(col, row) ? upgradeTower(col, row) : !!placeTower(col, row, selectedType);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = 1;             // the place chosen on the menu, from 1
let asking = 1;           // the place to start at if the answer to 'confirm' is yes
let endedAt = -Infinity;  // when the last game ended
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// A game can end between a player's press and its landing. Presses in the first moment
// after that were meant for the game, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - endedAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const TITLE_VERSE = { verse: 'And planted it with the choicest vine, and built a tower in the midst of it.', ref: 'Isaiah 5:2' };
const WON_VERSE = { verse: 'He shall doubtless come again with rejoicing, bringing his sheaves with him.', ref: 'Psalm 126:6' };
const GOAL = 'Locusts, foxes, boars and bears are on the road to the harvest. Build watchtowers beside it to drive them off. Each one that gets through takes sheaves with it. Keep the harvest for twenty waves.';

/** What a screen says: title, score, text, smaller text, its main button, the last line. */
function screenText(name) {
    const { name: here } = PLACES[place - 1];
    const points = `${score} points`;
    switch (name) {
    case 'scores': return { title: 'High Scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused': return {
        title: 'Paused',
        line: `${here}, wave ${wave} of ${MAX_WAVES}`,
        sub: quote(PLACES[place - 1]),
        goal: !loadSave() ? '' : waveActive ? 'Your game is saved as it was when this wave set out.' : 'Your game is saved.',
        action: 'Resume',
        help: 'Press P to resume',
    };
    case 'confirm': {
        const s = state === 'paused' ? { place, wave } : loadSave();
        return {
            title: 'Start afresh?',
            sub: `Your game at ${PLACES[s.place - 1].name}, wave ${s.wave}, will be given up, and its score with it.`,
            action: `Start at ${PLACES[asking - 1].name}`,
        };
    }
    case 'over': return { title: 'Game Over', line: points, sub: `The pests have the harvest. You kept ${here} as far as wave ${wave} of ${MAX_WAVES}.`, action: 'Try Again' };
    case 'won': return {
        title: 'The harvest is home',
        line: points,
        sub: quote(WON_VERSE),
        goal: `${here} is kept, with ${lives} of ${START_LIVES} sheaves: ${lives * LIFE_BONUS} points for them`
            + (place > 1 ? `, and ${(place - 1) * PLACE_BONUS} for the place.` : '.'),
        action: `On to ${PLACES[placeAfter(place) - 1].name}`,
    };
    default: {
        const s = loadSave();
        return {
            title: 'Tower Defense',
            sub: quote(TITLE_VERSE),
            goal: GOAL,
            action: s ? `Go on: ${PLACES[s.place - 1].name}, wave ${s.wave}` : 'Start Game',
            help: 'Press Space to start',
        };
    }
    }
}

const placeAfter = (n) => (n % PLACES.length) + 1;

function showScreen(name) {
    screen = name;
    clearSelection();
    const { title, line = '', sub = '', goal = '', action = '', help = '' } = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = goal;
    byId('overlay-help').textContent = help;
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnNew.hidden = name !== 'menu' || !loadSave();
    btnRestart.hidden = name !== 'paused';
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    btnHome.textContent = name === 'confirm' ? 'No, go back' : 'Menu';
    byId('picker').hidden = name !== 'menu';
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended) endedAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    } else {
        (btnStart.hidden ? btnHome : btnStart).focus(); // so that Space and Enter press it
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    if (place !== pick) leaveGame(pick); // the place behind the menu
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('pick-note').textContent = loadKept().includes(pick) ? '✓ Kept' : '';
    drawPreview(byId('pick-map'));
}

function choose(by) {
    const count = PLACES.length;
    pick = ((pick - 1 + by + count) % count) + 1;
    showPick();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, PLACES[s.place - 1].name]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const rank = addScore(name, score, place);
    best = loadBest();
    return rank;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** The place to offer on the menu: the first that has not been kept. */
function firstUnkept() {
    const kept = loadKept();
    const i = PLACES.findIndex((_, n) => !kept.includes(n + 1));
    return i < 0 ? 1 : i + 1;
}

function goHome() {
    keepUnsignedScore();
    if (state !== 'idle') pick = state === 'won' ? placeAfter(place) : place;
    leaveGame(pick);
    showScreen('menu');
}

/** Starts at place n, but asks first if that would throw a game away. */
function startAfresh(n) {
    const atStake = ['running', 'paused'].includes(state) ? !isUntouched() : state === 'idle' && loadSave();
    if (!atStake) {
        startGame(n);
        return;
    }
    asking = n;
    if (state === 'running') state = 'paused';
    showScreen('confirm');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    switch (screen) {
    case 'menu': if (!resumeSave()) startGame(pick); break;
    case 'paused': resumeGame(); break;
    case 'confirm': startGame(asking); break;
    case 'won': startGame(placeAfter(place)); break;
    case 'over': startGame(); break;
    default: goHome(); // the scores have no main button
    }
}

/** The Menu button; on 'Start afresh?' it means no. */
function goBack() {
    if (settling()) return;
    if (screen === 'confirm' && state === 'paused') showScreen('paused');
    else goHome();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', goBack);
btnNew.addEventListener('click', () => startAfresh(pick));
btnRestart.addEventListener('click', () => startAfresh(place));
btnScores.addEventListener('click', () => showScreen('scores'));
for (const [id, by] of [['btn-prev', -1], ['btn-next', 1]]) {
    byId(id).addEventListener('click', (e) => {
        choose(by);
        if (e.detail > 0) e.currentTarget.blur(); // a real click, not a key: Space now starts
    });
}

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from play when the game ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

window.addEventListener('pagehide', () => { if (signing) goHome(); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** The first press brings the mark out; after that the arrow keys move it. */
function moveMark([dx, dy]) {
    if (!inGrid(hover.col, hover.row)) {
        hover.col = GRID_COLS / 2;
        hover.row = Math.floor(GRID_ROWS / 2);
    } else if (keyAim) {
        hover.col = clamp(hover.col + dx, 0, GRID_COLS - 1);
        hover.row = clamp(hover.row + dy, 0, GRID_ROWS - 1);
    }
    keyAim = true;
}

function playKey(key) {
    switch (key) {
    case '1': case '2': case '3': selectTower(towerButtons[key - 1].dataset.type); return true;
    case 'f': toggleSpeed(); return true;
    case 'enter': if (keyAim) actOnCell(hover.col, hover.row); return true;
    case ' ': startWave(); return true;
    default: return false;
    }
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.toLowerCase();
    const arrow = ARROWS[e.key];
    if (arrow && state === 'running') {
        e.preventDefault();
        moveMark(arrow);
    } else if (arrow && screen === 'menu' && state === 'idle' && arrow[0]) {
        e.preventDefault();
        choose(arrow[0]);
    } else if ((key === ' ' || key === 'enter') && e.target instanceof HTMLButtonElement) {
        if (e.repeat) e.preventDefault(); // the button answers itself, but not to a key held from before
    } else if (e.repeat) {
        if (key === ' ') e.preventDefault(); // or the page would scroll
    } else if (key === 'p') {
        togglePause();
    } else if (key === 'r') {
        if (state !== 'idle' && screen !== 'confirm' && !settling()) {
            keepUnsignedScore();
            startAfresh(place);
        }
    } else if (state === 'running') {
        if (playKey(key)) e.preventDefault();
    } else if (key === ' ' || key === 'enter') {
        e.preventDefault();
        proceed();
    }
});

/** Screen position to grid cell, whatever size the board is drawn at. */
function canvasCell(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        col: Math.floor((e.clientX - rect.left) / rect.width * GRID_COLS),
        row: Math.floor((e.clientY - rect.top) / rect.height * GRID_ROWS),
    };
}

canvas.addEventListener('mousemove', (e) => {
    if (touchBuild) return; // a tap sends this too, just before its click
    keyAim = false;
    Object.assign(hover, canvasCell(e));
});
canvas.addEventListener('mouseleave', () => { if (!touchBuild && !keyAim) clearSelection(); });

canvas.addEventListener('click', (e) => {
    if (state !== 'running') return;
    const { col, row } = canvasCell(e);
    if (!inGrid(col, row)) return;
    if (!touchBuild) {
        actOnCell(col, row);
    } else if (selection && selection.col === col && selection.row === row) {
        confirmSelection();
    } else {
        selection = { col, row };
        Object.assign(hover, selection);
        updateBuildBar();
    }
});

paletteEl.addEventListener('click', (e) => {
    // After a real click the keys go back to the game, so that Space sends the wave.
    if (e.detail > 0 && document.activeElement) document.activeElement.blur();
});
for (const btn of towerButtons) btn.addEventListener('click', () => selectTower(btn.dataset.type));
btnWave.addEventListener('click', startWave);
btnSpeed.addEventListener('click', toggleSpeed);
btnPause.addEventListener('click', pauseGame);
btnBuild.addEventListener('click', confirmSelection);
byId('btn-cancel').addEventListener('click', clearSelection);

// A hidden tab means a wave marching on with nobody watching.
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 200; // CSS px
const MAX_BOARD_W = 960;

// `scale` is canvas pixels for each logical pixel.
const VIEW = { scale: 1 };

/**
 * Gives the board the largest 4:3 shape the window has room for. In a short, wide window
 * the stylesheet puts the figures and buttons beside the board instead of round it, which
 * shows in where the buttons are. Those can wrap differently at each size, so the answer
 * is settled in a few passes that only ever shrink it.
 */
function fitBoard() {
    const body = getComputedStyle(document.body);
    const px = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - px(body.paddingLeft) - px(body.paddingRight);
    const roomH = window.innerHeight - px(body.paddingTop) - px(body.paddingBottom);
    const size = (w) => root.style.setProperty('--board-w', `${w}px`);

    let w = MAX_BOARD_W;
    for (let pass = 0; pass < 5; pass++) {
        size(w);
        const board = boardWrap.getBoundingClientRect();
        const buttons = paletteEl.getBoundingClientRect();
        const beside = buttons.left >= board.right - 1;
        const maxW = beside ? roomW - buttons.width - (px(getComputedStyle(gameEl).columnGap)) : roomW;
        const maxH = beside ? roomH : roomH - (gameEl.offsetHeight - board.height);
        // In steps of 4, so that the height is a whole number of pixels too.
        w = Math.max(MIN_BOARD_W, Math.floor(Math.min(w, maxW, maxH * CANVAS_W / CANVAS_H) / 4) * 4);
    }
    size(w);

    // Back the canvas with real device pixels so it stays sharp.
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(w * CANVAS_H / CANVAS_W * scale);
    VIEW.scale = canvas.width / CANVAS_W;
}

// A phone's address bar slides away, and the aim bar appears, without a resize event.
// Compare a cheap key each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, buildBar.hidden, root.className].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let autoRun = true; // false stops the clock, for the tests
let lastTime = performance.now();

function frame(now) {
    // A slow frame, or a return to the page, is not made up for in one leap.
    const dt = Math.min(0.05, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    if (autoRun && state === 'running') step(dt);
    else updateSparks(dt);
    updateHud();
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

for (const btn of towerButtons) drawTowerIcon(btn.querySelector('canvas'), btn.dataset.type);
pick = firstUnkept();
updateHud();
showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
