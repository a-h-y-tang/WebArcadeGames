// Threefold Cord: HUD, menus, input, fitting the screen and the main loop.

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
    setText('level', `${level}/${WORKS.length}`);
    setText('lives', lives);
    setText('best', best);
    setText('left', yarnLeft());
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the work chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const TITLE_VERSE = '“A threefold cord is not quickly broken.” Ecclesiastes 4:12';
const GOAL = 'Throw yarn into the line. Three or more alike that touch are twisted into a cord. Use all the yarn before the first ball drops into the tangle basket.';

function screenText(name) {
    const here = work();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', best ? `Best ${best}` : '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return ['Well woven!', total, quote(here), `On to ${WORKS[level].name}`];
    case 'over': return ['Game Over', total, `The yarn is in a tangle at ${here.name}, work ${level} of ${WORKS.length}.`, 'Try Again'];
    case 'won': return ['The work is finished!', total, quote(here), 'Play Again'];
    default: return ['Threefold Cord', '', TITLE_VERSE, 'Start Game'];
    }
}

/** What the last work paid, and what is new in the next. */
function clearedNote() {
    const [here, next] = [work(), WORKS[level]]; // the next: level counts from 1
    return [
        `${WORK_POINTS * level} for the finished work.`,
        level % EXTRA_LIFE_EVERY === 0 ? 'You gain a life.' : '',
        next.colors > here.colors ? `Next there is ${YARNS[here.colors].name} yarn too.` : '',
        next.gold && !here.gold ? `Some balls are wound with gold thread: a cord with one counts double, and the line rests for ${GOLD_REST} seconds.` : '',
    ].filter(Boolean).join(' ');
}

function showScreen(name) {
    screen = name;
    finger = null; // one still down from play throws nothing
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
    byId('pick-name').textContent = `${pick}. ${WORKS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadWork(pick); // the work behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.work]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    forgetPending();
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
    won = false;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextWork();
    else if (screen === 'scores') goHome();
    // Lost, the same work again; from the last, back to the first.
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

const TURNS = { ArrowLeft: 'left', ArrowRight: 'right', a: 'left', d: 'right' };
const PRESSES = [' ', 'Enter'];
const held = new Set(); // turning keys: two can mean the same thing

function readHeld() {
    keys.left = [...held].some((k) => TURNS[k] === 'left');
    keys.right = [...held].some((k) => TURNS[k] === 'right');
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (state === 'running' && PRESSES.includes(key)) {
        e.preventDefault();
        if (!e.repeat) throwYarn();
    } else if (PRESSES.includes(key)) {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (key === 's' && !e.repeat) {
        swapYarn();
    } else if (state === 'running' && TURNS[key]) {
        e.preventDefault();
        held.add(key);
        readHeld();
    } else if (screen === 'menu' && !e.repeat) {
        if (key === 'ArrowLeft') btnPrev.click();
        if (key === 'ArrowRight') btnNext.click();
    }
});

document.addEventListener('keyup', (e) => {
    held.delete(keyName(e));
    readHeld();
});

const SPINDLE_R = 32;        // a press this near the middle means the spindle itself

let turned = false;          // the board is drawn on its side: see fitBoard()

/** Where on the board a point of the window is. */
function boardPoint(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const [x, y] = [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
    return turned ? { x: y * VIEW_W, y: (1 - x) * VIEW_H } : { x: x * VIEW_W, y: y * VIEW_H };
}

/** And the other way about. */
function screenPoint(x, y) {
    const r = canvas.getBoundingClientRect();
    const [fx, fy] = turned ? [1 - y / VIEW_H, x / VIEW_W] : [x / VIEW_W, y / VIEW_H];
    return { x: r.left + fx * r.width, y: r.top + fy * r.height };
}

/** Points the spindle at a press or a move, unless it is on the spindle. Says whether it did. */
function aimFrom(e) {
    const p = boardPoint(e.clientX, e.clientY);
    if (Math.hypot(p.x - CENTER.x, p.y - CENTER.y) < SPINDLE_R) return false;
    if (state === 'running') aimAt(p.x, p.y);
    return true;
}

// A mouse aims as it moves and throws on the press. A finger hides what it points at,
// so it aims while it is down and throws when it lifts.
let finger = null; // { id, tap }: the finger aiming, and whether it has stayed on the spindle

const isMouse = (e) => e.pointerType === 'mouse';

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running') return;
    if (isMouse(e)) {
        if (e.button === 2) swapYarn();
        else if (e.button === 0 && aimFrom(e)) throwYarn();
        else if (e.button === 0) swapYarn();
    } else if (!finger) {
        finger = { id: e.pointerId, tap: !aimFrom(e) };
    }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointermove', (e) => {
    if (isMouse(e)) {
        if (e.target === canvas) aimFrom(e);
    } else if (finger && e.pointerId === finger.id && aimFrom(e)) {
        finger.tap = false;
    }
});
window.addEventListener('pointerup', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const { tap } = finger;
    finger = null;
    if (aimFrom(e)) throwYarn();
    else if (tap) swapYarn(); // otherwise it was brought back, to throw nothing
});
window.addEventListener('pointercancel', (e) => {
    if (finger && e.pointerId === finger.id) finger = null;
});

function letGo() {
    held.clear();
    readHeld();
    finger = null;
}

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
    const unsaved = signing || state === 'paused' || state === 'cleared';
    if (document.hidden && unsaved && score > 0) notePending(score, level);
    else forgetPending();
});

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 140;
const BAR_FONT = 16;         // the touch buttons are sized by it
const ROOMY_H = 440;         // in a shorter window than this they shrink
const MAX_BOARD_W = 1100;

/**
 * Gives the board the largest size the window has room for, on its side if that is larger. On a phone held upright
 * the touch buttons get a strip along the bottom; held sideways the board goes
 * between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar) bar.style.fontSize = `${upright ? clamp((BAR_FONT * window.innerHeight) / ROOMY_H, 11, BAR_FONT) : BAR_FONT}px`;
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
    const fit = (onSide) => {
        const shape = onSide ? VIEW_H / VIEW_W : VIEW_W / VIEW_H;
        game.style.setProperty('--shape', shape);
        let width = MAX_BOARD_W;
        for (let pass = 0; pass < 4; pass++) {
            const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
            width = Math.max(MIN_BOARD_W, Math.floor(Math.min(width, roomW, free * shape)));
            game.style.setProperty('--view', `${width}px`);
        }
        return { width, shape, area: (width * width) / shape };
    };
    const onSide = fit(true);
    let board = fit(false);
    turned = onSide.area > board.area;
    if (turned) board = fit(true);

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const size = [Math.round(board.width * ratio), Math.round((board.width * ratio) / board.shape)];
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
