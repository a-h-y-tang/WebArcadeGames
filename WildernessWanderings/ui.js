// Wilderness Wanderings: HUD, menus, input, fitting the screen and the main loop.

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

const LOW_TIME = 10; // seconds: the clock turns red
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** Writes only what has changed: this runs every step. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    const found = (kind) => {
        const all = things.filter((t) => t.kind === kind);
        return `${all.filter((t) => t.taken).length}/${all.length}`;
    };
    setText('score', score);
    setText('time', Math.ceil(timeLeft));
    byId('time').classList.toggle('low', state === 'playing' && timeLeft <= LOW_TIME);
    setText('level', `${level}/${STAGES.length}`);
    setText('tries', tries);
    setText('bread', found('bread'));
    byId('standards-stat').hidden = !stage().standards;
    setText('standards', found('standard'));
    setText('best', best);
}

/** The line under the board. Screen readers read it out. */
const say = (text) => setText('caption', text);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the camp chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const PILLAR_VERSE = {
    verse: 'And the LORD went before them by day in a pillar of a cloud, to lead them the way; and by night in a pillar of fire, to give them light.',
    ref: 'Exodus 13:21',
};

const GOAL = 'Lead the company through the canyons to the next camp before the day is spent. Gather bread on the way. A well gives you ten seconds more. Lost? Wait for the pillar, and it shows the way for five seconds of your day.';

function screenText(name) {
    const here = stage();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'lost': return ['The day is spent', `${tries} ${tries === 1 ? 'try' : 'tries'} left`, 'The way is the same as before, so what you have learnt will help.', 'Set out again'];
    case 'arrived': return [`Camped at ${here.name}`, total, quote(here), `On to ${STAGES[level].name}`];
    case 'over': return ['Game Over', total, `Your journey ended ${atCamp() ? 'at' : 'on the way to'} ${here.name}, camp ${level} of ${STAGES.length}.`, 'Try Again'];
    case 'won': return ['The Jordan is before you!', total, quote(here), 'Play Again'];
    default: return ['Wilderness Wanderings', '', quote(PILLAR_VERSE), 'Start Game'];
    }
}

function note(name) {
    if (name === 'menu') return GOAL;
    if (name === 'arrived' || name === 'won') return `${CAMP_POINTS} for the camp, ${daylightPoints} for the daylight left.`;
    return '';
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = note(name);
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space to start' : '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'arrived' || name === 'lost') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.toggle('covering', name === 'paused');
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    if (name !== 'menu') say([title, line].filter(Boolean).join('. '));
    else say('');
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
    byId('pick-name').textContent = `${pick}. ${STAGES[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadStage(pick); // the maze behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.camp]) row.insertCell().textContent = text;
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

/** The camp to set out for after the game in hand. */
const campAhead = () => (atCamp() ? Math.min(level + 1, STAGES.length) : level);

function goHome() {
    keepUnsignedScore();
    if (state !== 'idle') pick = campAhead();
    state = 'idle';
    score = 0;
    tries = START_TRIES;
    showScreen('menu');
}

/** The Menu button. A game left before its end has ended: its score may need a name. */
function leaveGame() {
    if (['paused', 'arrived', 'lost'].includes(state) && rankOf(score) >= 0) endGame();
    else goHome();
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'arrived') nextStage();
    else if (state === 'lost') retryStage();
    else if (screen === 'scores') goHome();
    else if (state === 'idle') startGame(pick);
    else startGame(won ? 1 : campAhead());
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) leaveGame(); });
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

// Closing the page is leaving the game: its score is kept under the last name used.
// Should the browser bring the same page back, it is at the menu.
window.addEventListener('pagehide', () => {
    if (state === 'idle') return;
    if (state !== 'over') {
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    goHome();
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const LETTERS = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const wayOf = (key) => LETTERS[key] || (MOVES[key] ? key : null);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    const way = wayOf(key);
    if (way) {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'playing') press(way);
        else if (screen === 'menu' && way === 'ArrowLeft') btnPrev.click();
        else if (screen === 'menu' && way === 'ArrowRight') btnNext.click();
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'playing') proceed();
    } else if (key === 'h' && !e.repeat) {
        askPillar();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    }
});

document.addEventListener('keyup', (e) => {
    const way = wayOf(keyName(e));
    if (way) release(way);
});

// Dragging a finger, or the mouse, over the board runs that way. One long drag can
// turn corners: each further stretch of it counts afresh.
const DRAG = 24; // px
let drag = null;

canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, way: null }; });
window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG) return;
    const way = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft')
        : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
    if (way !== drag.way || !running) run(way);
    drag = { id: drag.id, x: e.clientX, y: e.clientY, way };
});
for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => { if (drag && e.pointerId === drag.id) drag = null; });
}

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD = 200;
const MAX_BOARD = 900;

/**
 * Gives the board the largest square the window has room for. On a phone held upright
 * the touch buttons get a strip along the bottom; held sideways the board goes
 * between them.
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
    let side = MAX_BOARD;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        side = Math.max(MIN_BOARD, Math.floor(Math.min(side, roomW, free)));
        game.style.setProperty('--view', `${side}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const size = Math.round(side * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== size) canvas.width = canvas.height = size;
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
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
