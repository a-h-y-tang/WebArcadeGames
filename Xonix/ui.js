// Proud Waves: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnAgain = byId('btn-again');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** Writes only what has changed: this runs every frame. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText('score', score);
    setText('coast', `${coast}/${COASTS.length}`);
    setText('lives', lives);
    setText('claimed', `${Math.floor(claimedPercent())}%`);
    setText('best', Math.max(best, score));
}

/** The line under the board. Screen readers read it out. */
const say = (text) => setText('caption', text);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the coast chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const CALL = { verse: 'Hitherto shalt thou come, but no further: and here shall thy proud waves be stayed?', ref: 'Job 38:11' };
const REST = { verse: 'And I saw a new heaven and a new earth: for the first heaven and the first earth were passed away; and there was no more sea.', ref: 'Revelation 21:1' };

const GOAL = `Walk the shore, then step off it to lay a bank of stones across the sea. When the bank meets land again, all the sea the waves cannot reach becomes dry land. Claim ${TARGET_PERCENT}% to clear the coast. You lose a life if a wave breaks your bank before it is finished, or if you cross it yourself.`;

/** What a screen says: title, score, text, and the label of its main button. */
function screenText(name, why) {
    const here = COASTS[coast - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${coast}. ${here.name}`, quote(here), 'Resume'];
    case 'cleared': return [`${here.name} is clear`, total, quote(here), `On to ${COASTS[coast].name}`];
    case 'over': return ['Game Over', total, `${why ? `${why}. ` : ''}You came to coast ${coast} of ${COASTS.length}, ${here.name}.`, 'Try Again'];
    case 'won': return ['Every coast is clear', total, quote(REST), 'Play Again'];
    default: return ['Proud Waves', '', quote(CALL), 'Start Game'];
    }
}

const HELP = { menu: 'Press Space to start', paused: 'Press P to resume' };

function showScreen(name, why = '') {
    screen = name;
    const [title, line, sub, action] = screenText(name, why);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = name === 'menu' ? GOAL : '';
    byId('overlay-help').textContent = HELP[name] || '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    btnAgain.hidden = name !== 'paused';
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
    say(name === 'menu' ? '' : [title, line].filter(Boolean).join('. '));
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
    byId('pick-name').textContent = `${pick}. ${COASTS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        coast = pick;
        resetCoast(); // the coast behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.coast]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const rank = addScore(name, score, coast);
    best = loadBest();
    return rank;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** The coast to offer once the game in hand is over: the next one, if this one is clear. */
function coastAhead() {
    if (won) return 1;
    return coastIsClear() ? coast + 1 : coast;
}

function goHome() {
    keepUnsignedScore();
    if (state !== 'idle') pick = coastAhead();
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    won = false;
    showScreen('menu');
}

/** The Menu button. A game left before its end has ended: its score may need a name. */
function leaveGame() {
    if (['paused', 'cleared'].includes(state) && rankOf(score) >= 0) endGame(false);
    else goHome();
}

/** Keeps the score of the game in hand, if any, and starts again where it began. */
function startAgain() {
    if (state === 'idle') { startGame(pick); return; }
    if (state === 'over') keepUnsignedScore();
    else signScore(store.get(NAME_KEY));
    startGame(startedAt);
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextCoast();
    else if (screen === 'scores') goHome();
    else if (state === 'idle') startGame(pick);
    else startGame(coastAhead());
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) leaveGame(); });
btnAgain.addEventListener('click', startAgain);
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
    if (state !== 'over') signScore(store.get(NAME_KEY));
    goHome();
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

// By place on the keyboard, so WASD is the same four keys on every layout.
const WAY_KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const way = WAY_KEYS[e.code];
    if (way) {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'running') press(way);
        else if (screen === 'menu') steerMenu(way);
    } else if (['Space', 'Enter', 'NumpadEnter'].includes(e.code)) {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'running') proceed();
    } else if (e.code === 'KeyP' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (e.code === 'KeyR' && !e.repeat && !settling()) {
        startAgain();
    }
});

/** On the menu, left and right choose a coast if there is a choice; any other way sets off. */
function steerMenu(way) {
    if (!picker.hidden && way === 'left') btnPrev.click();
    else if (!picker.hidden && way === 'right') btnNext.click();
    else {
        startGame(pick);
        press(way);
    }
}

// A swipe over the sea, by finger or mouse, steers that way. One long drag can turn
// corners: each further stretch of it counts afresh.
const SWIPE = 20; // px
let swipe = null;

canvas.addEventListener('pointerdown', (e) => {
    if (!swipe) swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    if (!e.buttons) { swipe = null; return; } // let go outside the window
    const [dx, dy] = [e.clientX - swipe.x, e.clientY - swipe.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (state === 'running') {
        if (Math.abs(dx) > Math.abs(dy)) press(dx > 0 ? 'right' : 'left');
        else press(dy > 0 ? 'down' : 'up');
    }
    swipe = { id: swipe.id, x: e.clientX, y: e.clientY };
});
for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => { if (swipe && e.pointerId === swipe.id) swipe = null; });
}

function leaveWindow() {
    swipe = null;
    pauseGame();
}
window.addEventListener('blur', leaveWindow);
document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWindow(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_WIDE = 240;
const MAX_WIDE = 1200;
const SHAPE = ROWS / COLS;

/**
 * Gives the board the most room the window has for it. On a phone held upright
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
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    let wide = MAX_WIDE;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        wide = Math.max(MIN_WIDE, Math.min(wide, roomW, free / SHAPE));
        // A whole number of the screen's own pixels to a cell keeps every edge sharp.
        const size = Math.floor((wide * ratio) / COLS);
        wide = (size * COLS) / ratio;
        game.style.setProperty('--wide', `${wide}px`);
        game.style.setProperty('--tall', `${wide * SHAPE}px`);
    }
    const size = Math.round((wide * ratio) / COLS);
    if (canvas.width !== size * COLS) {
        canvas.width = size * COLS;
        canvas.height = size * ROWS;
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

let autoRun = true; // the tests turn this off and call tick() themselves
let lastTime = performance.now();
let owed = 0;       // seconds of play since the last tick

function frame(now) {
    // A slow frame, or a return to the page, is not made up for in one leap.
    const passed = Math.min(0.1, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    if (autoRun && state === 'running') owed += passed;
    for (; owed >= TICK; owed -= TICK) tick();
    lossFlash = Math.max(0, lossFlash - passed);
    if (claimFlash && (claimFlash.left -= passed) <= 0) claimFlash = null;
    maybeFit();
    draw(now, owed / TICK);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
