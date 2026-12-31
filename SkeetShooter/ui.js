// A Hair's Breadth: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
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

function updateHud() {
    setText('score', score);
    setText('clays', clayCount());
    setText('level', `${level}/${RANGES.length}`);
    setText('misses', `${misses}/${MAX_MISSES}`);
    setText('streak', `×${multiplier()}`);
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the range chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref.replace(/ /g, '\u00a0')}`; // the reference on one line

const GOAL = 'David’s men practise with the sling, to throw “at an hair breadth, and not miss.” Break the potter’s cast-off clay in the air. Five misses, and the day is over.';

function screenText(name) {
    const here = range();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${here.name} is done`, total, quote(here), `On to ${RANGES[level].name}`];
    case 'over': return ['Game Over', total, `That was your fifth miss, at ${here.name}, range ${level} of ${RANGES.length}.`, 'Try Again'];
    case 'won': return ['And not miss!', total, quote(here), 'Play Again'];
    default: return ['A Hair\'s Breadth', '', '', 'Start Game'];
    }
}

/** How the last range went, under its card. */
function rangeNote() {
    const clean = missedHere ? `${missedHere} missed.` : `Nothing missed: ${CLEAN_POINTS} points.`;
    if (won) return `${clean} ${(MAX_MISSES - misses) * SPARE_POINTS} more for the misses you had left.`;
    return forgiven ? `${clean} One is taken away, which leaves you ${misses} of ${MAX_MISSES}.` : clean;
}

/** The small print: what the next range brings, or how to begin. */
function helpText(name) {
    if (name === 'cleared') return RANGES[level].note;
    return name === 'menu' ? 'Point and click to throw' : '';
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = name === 'menu' ? GOAL : name === 'cleared' || name === 'won' ? rangeNote() : '';
    byId('overlay-help').textContent = helpText(name);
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
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${RANGES[pick - 1].name}`;
    byId('overlay-sub').textContent = quote(RANGES[pick - 1]);
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        layRange(pick); // the range behind the menu
        updateHud();
    }
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.range]) row.insertCell().textContent = text;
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

/** Keeps what a game was worth before it is put away, finished or not. */
function leaveGame() {
    keepUnsignedScore();
    if (['playing', 'paused', 'cleared'].includes(state)) {
        keepBest();
        signScore(store.get(NAME_KEY));
    }
}

function goHome() {
    leaveGame();
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = 0;
    misses = 0;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextRange();
    else if (screen === 'scores') goHome();
    // After a game over, the same range again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

/** A new game from this range. Not in play: R is too near the keys that move the aim. */
function restart() {
    if (state === 'idle' || state === 'playing' || settling()) return;
    leaveGame();
    startGame(level);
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
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0],
    ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
};
const THROWS = [' ', 'Enter'];
const FINGER = 26; // CSS pixels a finger may be off the middle of a clay
const held = new Set(); // two keys can move the same way, so each is counted
let aimShown = true;    // a finger needs no crosshair

/** Works out from the keys held which way the aim should go. */
function readKeys() {
    const ways = [...held].map((k) => MOVES[k]);
    const along = (axis) => (ways.some((v) => v[axis] > 0) ? 1 : 0) - (ways.some((v) => v[axis] < 0) ? 1 : 0);
    aim.dx = along(0);
    aim.dy = along(1);
}

function letGo() {
    held.clear();
    readKeys();
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (THROWS.includes(key) && state === 'playing') {
        e.preventDefault();
        if (e.repeat) return;
        aimShown = true;
        fireAt(aim.x, aim.y);
    } else if (THROWS.includes(key)) {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (key === 'r' && !e.repeat) {
        restart();
    } else if (MOVES[key]) {
        if (state === 'playing') {
            e.preventDefault();
            aimShown = true;
            held.add(key);
            readKeys();
        } else if (screen === 'menu' && MOVES[key][0]) { // up and down can scroll the card
            e.preventDefault();
            if (!e.repeat) (MOVES[key][0] < 0 ? btnPrev : btnNext).click();
        }
    }
});

document.addEventListener('keyup', (e) => {
    if (held.delete(keyName(e))) readKeys();
});

/** Puts the aim where the pointer is, and gives the size of a CSS pixel in units. */
function aimAtPointer(e) {
    const box = canvas.getBoundingClientRect();
    const unit = WIDTH / box.width;
    aim.x = clamp((e.clientX - box.left) * unit, 0, WIDTH);
    aim.y = clamp((e.clientY - box.top) * unit - skyAbove(), -skyAbove(), HEIGHT);
    aimShown = e.pointerType !== 'touch';
    return unit;
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state !== 'playing') return;
    e.preventDefault();
    const unit = aimAtPointer(e);
    fireAt(aim.x, aim.y, e.pointerType === 'touch' ? FINGER * unit : 0);
});
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') aimAtPointer(e);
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

const MIN_BOARD_W = 180;
const MAX_BOARD_W = 1100;
const SIDE_HUD = 84; // the figures beside the board, on a phone held sideways

/**
 * Gives the board the largest size the window has room for. Its width is always
 * the whole field; a window with height to spare shows more sky and grass. On a phone
 * held upright the pause button gets a strip along the bottom; held sideways the
 * board goes between it and the figures.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar && upright) {
        pad.bottom = bar.offsetHeight;
    } else if (bar) {
        pad.left = SIDE_HUD;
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
    let width = MAX_BOARD_W;
    let height = 0;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        width = Math.max(MIN_BOARD_W, Math.floor(Math.min(width, roomW, (free * WIDTH) / VIEW_H)));
        viewH = clamp((free * WIDTH) / width, VIEW_H, MAX_VIEW_H);
        height = Math.floor((width * viewH) / WIDTH);
        game.style.setProperty('--view', `${width}px`);
        game.style.setProperty('--view-h', `${height}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const size = [Math.round(width * ratio), Math.round(height * ratio)];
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
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
