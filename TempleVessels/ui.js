// Temple Vessels: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const banner = byId('banner');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/** Writes only what has changed: this runs every step. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

const OPEN_NOTE_TIME = 4; // seconds
let bannerText = '';

function updateHud() {
    setText('score', score);
    setText('gold', goldRemaining);
    setText('level', `${level}/${LEVELS.length}`);
    setText('lives', lives);
    setText('best', best);
    updateBanner();
}

/** The note over the board: at each new start, and when the way home opens. */
function updateBanner() {
    const here = LEVELS[level - 1];
    let text = '';
    if (state === 'running' && waiting) {
        const left = `${lives} ${lives === 1 ? 'life' : 'lives'} left`;
        if (caught) text = `${caught === 'hole' ? 'The hole closed on you' : 'Caught'}! ${left}. Run or dig to go on.`;
        else text = `${here.name}. ${here.hint || 'Find every vessel.'} Run or dig to begin.`;
    } else if (state === 'running' && exitOpen && openFor < OPEN_NOTE_TIME) {
        text = 'All found! Climb a blue ladder to the top.';
    }
    if (text === bannerText) return; // compared here: the touch layer rewords what is shown
    bannerText = text;
    banner.textContent = text;
    banner.hidden = !text;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the storehouse chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref.replace(/ /g, '\u00a0')}`;

const GOAL = 'King Cyrus is sending the vessels of the temple home, but word has not reached the storehouse guards. Find every vessel, dig holes to stop the guards, and climb out at the top.';

function screenText(name) {
    const here = LEVELS[level - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${here.name} is cleared`, total, quote(here), `On to ${LEVELS[level].name}`];
    case 'over': return ['Game Over', total, `${caught === 'hole' ? 'A hole closed on you' : 'You were caught'} in ${here.name}, storehouse ${level} of ${LEVELS.length}.`, 'Try Again'];
    case 'won': return ['Home to Jerusalem!', total, quote(here), 'Play Again'];
    default: return ['Temple Vessels', '', quote(LEVELS[0]), 'Start Game'];
    }
}

/** What the last storehouse paid, under its card. */
function clearedNote() {
    const life = level % EXTRA_LIFE_EVERY === 0 ? ' You have a life more.' : '';
    return `${LEVEL_POINTS} for the climb, ${timeBonus} for the time left over.${life}`;
}

function showScreen(name) {
    screen = name;
    if (name !== 'paused') letGo(); // a way held through a pause still counts after it
    updateBanner();
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = name === 'menu' ? GOAL : name === 'cleared' ? clearedNote() : '';
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space to start' : '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    byId('live').textContent = [title, line, sub].filter(Boolean).join('. ');
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would put the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${LEVELS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadLevel(pick); // the storehouse behind the menu
    }
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.level]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (['running', 'paused', 'cleared'].includes(state)) { // a game left before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextLevel();
    else if (screen === 'scores') goHome();
    // Out of lives, the same storehouse again; home, back to the first.
    else startGame({ idle: pick, gameover: level, won: 1 }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });

function choose(e, by) {
    pick += by;
    showPick();
    if (e.detail > 0) btnStart.focus(); // a real click, not a key: Space now starts
}
btnPrev.addEventListener('click', (e) => choose(e, -1));
btnNext.addEventListener('click', (e) => choose(e, 1));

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

// Closing the page is leaving the game: its score is kept. Should the browser
// bring the same page back, it is at the menu.
window.addEventListener('pagehide', () => { if (state !== 'idle') goHome(); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const MOVES = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
};
const DIGS = { z: -1, ',': -1, x: 1, '.': 1 };
const held = new Set(); // the MOVES keys that are down

/** Two keys can mean the same way, and opposite ways cancel out. */
function steer() {
    const sum = (axis) => Math.sign([...held].reduce((n, key) => n + MOVES[key][axis], 0));
    setInput(sum(0), sum(1));
}

function letGo() {
    held.clear();
    steer();
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'running') proceed();
    } else if (key === 'p' || key === 'Escape') {
        if (!e.repeat) togglePause();
    } else if (DIGS[key]) {
        if (!e.repeat) dig(DIGS[key]);
    } else if (MOVES[key]) {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'running' || state === 'paused') {
            held.add(key);
            steer();
        } else if (screen === 'menu') {
            if (MOVES[key][0] < 0) btnPrev.click();
            if (MOVES[key][0] > 0) btnNext.click();
        }
    }
});

document.addEventListener('keyup', (e) => {
    if (held.delete(keyName(e))) steer();
});

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_CELL = 18;      // smaller than this is hard to read on a phone,
const FOLLOW_CELL = 20;   // so the board shows fewer columns, this big, and follows the runner
const MAX_CELL = 44;

/**
 * Gives the board the largest size the window has room for. It always has every
 * row, and every column too unless that would make the cells tiny. On a phone
 * held upright the touch buttons get a strip along the bottom; held sideways the
 * board goes between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar && upright) {
        pad.bottom = bar.offsetHeight;
    } else if (bar) {
        const groups = [...bar.children].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
        for (const r of groups) {
            if (r.left + r.right < window.innerWidth) pad.left = Math.max(pad.left, r.right + 6);
            else pad.right = Math.max(pad.right, window.innerWidth - r.left + 6);
        }
    }
    const { style } = document.body;
    style.paddingBottom = pad.bottom ? `${Math.ceil(pad.bottom)}px` : '';
    style.paddingLeft = pad.left ? `${Math.ceil(pad.left)}px` : '';
    style.paddingRight = pad.right ? `${Math.ceil(pad.right)}px` : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The hint below the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let cell = MAX_CELL;
    for (let pass = 0; pass < 4; pass++) {
        const tall = (roomH - (game.offsetHeight - boardWrap.offsetHeight)) / ROWS;
        const whole = Math.min(tall, roomW / COLS);
        cell = Math.max(4, Math.min(cell, whole >= MIN_CELL ? whole : Math.max(whole, Math.min(tall, FOLLOW_CELL))));
        viewCols = Math.min(COLS, roomW / cell);
        game.style.setProperty('--view', `${Math.floor(viewCols * cell)}px`);
        game.style.setProperty('--view-h', `${Math.floor(ROWS * cell)}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const size = [viewCols, ROWS].map((n) => Math.floor(n * cell * ratio));
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const bar = byId('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0, bar ? bar.childElementCount : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let autoStep = true; // the tests turn this off and call step() themselves
const setAutoStep = (on) => { autoStep = on; };
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    if (state !== 'paused') updateParticles(dt);
    updateBanner();
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
