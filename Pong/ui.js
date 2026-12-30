// Streets of the City: HUD, menus, input, fitting the screen and the main loop.

const NAME = 'Streets of the City';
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
const banner = byId('banner');

/** Writes only what has changed: this runs every step. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText('score', score);
    setText('yours', points.yours);
    setText('theirs', points.theirs);
    setText('friend-name', street().friend);
    setText('level', `${level}/${STREETS.length}`);
    setText('best', Math.max(best, score));
    updateBanner();
}

/** The word over the street while the ball waits. */
function updateBanner() {
    const text = { yours: 'Your point', theirs: `${street().friend}’s point` }[lastPoint] || 'Ready';
    const shown = state === 'playing' && wait > 0 ? text : '';
    if (shown && lastPoint) setText('live', `${shown}. ${points.yours} to ${points.theirs}.`);
    setText('banner', shown);
    banner.hidden = !shown;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the street chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const GOAL = 'Send the ball back with your bat, and past your friend’s. The end of the bat sends it off at an angle, and it gets quicker all the time. First to seven points wins.';

function screenText(name) {
    const here = street();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return ['You Win!', total, quote(here), `On to ${STREETS[level].name}`];
    case 'over': return ['Game Over', total, `${here.friend} won at ${here.name}, street ${level} of ${STREETS.length}.`, 'Try Again'];
    case 'won': return ['All twelve streets won!', total, quote(here), 'Play Again'];
    default: return [NAME, '', '', 'Start Game'];
    }
}

/** The line under the verse: how to play, how a match went, or a record. */
function goalText(name) {
    if (name === 'menu') return GOAL;
    if (name === 'scores') return bestRally ? `Longest rally: ${bestRally}` : '';
    if (name !== 'cleared' && name !== 'won') return '';
    const { yours, theirs } = points;
    return `${yours} points to ${theirs}: ${MARGIN_SCORE * (yours - theirs)} more for the margin.`;
}

/** The small print: who is waiting in the next street, or how to begin. */
function helpText(name) {
    if (name === 'cleared') return `${STREETS[level].friend} is waiting. ${STREETS[level].note}`;
    return name === 'menu' ? 'Press Space to start' : '';
}

function showScreen(name) {
    screen = name;
    root.classList.remove('playing');
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = goalText(name);
    byId('overlay-help').textContent = helpText(name);
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    byId('overlay-verse').hidden = name !== 'menu';
    updateBanner();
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
        if (!root.classList.contains('tc-touch')) nameInput.select();
    }
    if (document.activeElement !== nameInput) overlay.focus();
}

function hideOverlay() {
    overlay.classList.remove('visible');
    root.classList.add('playing');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${STREETS[pick - 1].name}`;
    byId('overlay-sub').textContent = reached > 1 ? quote(STREETS[pick - 1]) : '';
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        openStreet(pick); // the street behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.street]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const rank = addScore(name, score, level);
    best = loadBest();
    return rank;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** Keeps what a game was worth before it is put away, finished or not. */
function leaveGame() {
    keepUnsignedScore();
    if (['playing', 'paused', 'cleared'].includes(state)) {
        signScore(store.get(NAME_KEY));
    }
}

function goHome() {
    leaveGame();
    if (state !== 'idle') pick = state === 'cleared' ? level + 1 : level;
    state = 'idle';
    score = 0;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextStreet();
    else if (screen === 'scores') goHome();
    // After a loss, the same street again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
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

const MOVES = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
const PRESSES = [' ', 'Enter'];

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    const onMenu = screen === 'menu' && state === 'idle';
    if (PRESSES.includes(key)) {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'playing') proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (MOVES[key]) {
        held[MOVES[key]] = true; // even now: it may still be down when play goes on
        if (onMenu && !e.repeat) startGame(pick);
        // Any other tall card on a small window can be scrolled with the arrows.
        if (state === 'playing') e.preventDefault();
    } else if (onMenu && !e.repeat && !picker.hidden) {
        if (key === 'ArrowLeft') btnPrev.click();
        if (key === 'ArrowRight') btnNext.click();
    }
});

document.addEventListener('keyup', (e) => {
    const way = MOVES[keyName(e)];
    if (way) held[way] = false;
});

// The bat goes to the mouse. A finger moves it as far as the finger moves, from
// wherever it is put down, so that it need not cover the bat or the ball.
const fingers = new Map(); // where each one was last, by pointer id

window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.target.closest('.tc-btn')) return;
    fingers.set(e.pointerId, e.clientY);
});

window.addEventListener('pointermove', (e) => {
    const box = canvas.getBoundingClientRect();
    const scale = VIEW_H / box.height;
    if (e.pointerType === 'mouse') {
        moveTo((e.clientY - box.top) * scale - WALL);
    } else if (fingers.has(e.pointerId)) {
        moveTo(you.y + (e.clientY - fingers.get(e.pointerId)) * scale);
        fingers.set(e.pointerId, e.clientY);
    }
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => fingers.delete(e.pointerId));
}

function leaveWindow() {
    held.up = held.down = false; // a key let go in another window is never heard
    pauseGame();
}
window.addEventListener('blur', leaveWindow);
document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWindow(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD = 220; // wide
const MAX_BOARD = 1200;
const SHAPE = VIEW_H / WIDTH;

/**
 * Gives the street the largest size the window has room for. On a
 * phone held upright the touch buttons get a strip along the bottom; held sideways
 * the street goes between them.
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
    // The hint below the street wraps differently at different widths, so its height
    // depends on the answer: settle in a few passes, only ever shrinking.
    let size = MAX_BOARD;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        size = Math.max(MIN_BOARD, Math.floor(Math.min(size, roomW, free / SHAPE)));
        game.style.setProperty('--view', `${size}px`);
        boardWrap.style.height = `${Math.floor(size * SHAPE)}px`;
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels) {
        canvas.width = pixels;
        canvas.height = Math.round(pixels * SHAPE);
    }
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
    const dt = lastTime ? Math.min(100, now - lastTime) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
