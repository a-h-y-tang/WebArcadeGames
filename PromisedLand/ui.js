// Promised Land: HUD, menus, input, fitting the screen and the main loop.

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

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** Writes only what has changed: this runs every frame. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${LANDS.length}`);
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
let pick = reached;       // the land chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const CALL = { verse: 'How long are ye slack to go to possess the land, which the LORD God of your fathers hath given you?', ref: 'Joshua 18:3' };
const REST = { verse: 'There failed not ought of any good thing which the LORD had spoken unto the house of Israel; all came to pass.', ref: 'Joshua 21:45' };

const GOAL = `Walk the edge of your land, step off it to draw a fence, and close the fence to claim the field inside. Claim ${TARGET_PERCENT}% to go on. If the whirlwind crosses the fence you are drawing, or a fox catches you, you lose a life. Do not stop part way, or a brushfire runs up the fence.`;

/** What a screen says: title, score, text, and the label of its main button. */
function screenText(name, why) {
    const land = LANDS[level - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${land.name}`, quote(land), 'Resume'];
    case 'clear': return [`${land.name} is claimed`, total, quote(land), `On to ${LANDS[level].name}`];
    case 'over': return ['Game Over', total, `${why ? `${why}. ` : ''}You came to land ${level} of ${LANDS.length}, ${land.name}.`, 'Try Again'];
    case 'won': return ['All the land is claimed', total, quote(REST), 'Play Again'];
    default: return ['Promised Land', '', quote(CALL), 'Start Game'];
    }
}

const NOTES = { menu: GOAL, clear: `${LEVEL_BONUS} points for the land.`, won: `${LEVEL_BONUS} points for the land.` };
const HELP = { menu: 'Press Space to start', paused: 'Press P to resume' };

function showScreen(name, why = '') {
    screen = name;
    const [title, line, sub, action] = screenText(name, why);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = NOTES[name] || '';
    byId('overlay-help').textContent = HELP[name] || '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'clear') shownAt = performance.now();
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
    byId('pick-name').textContent = `${pick}. ${LANDS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        level = pick;
        resetLevel(); // the land behind the menu
    }
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.land]) row.insertCell().textContent = text;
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

/** The land to offer once the game in hand is over: the next one, if this one is claimed. */
function landAhead() {
    if (won) return 1;
    return claimedPercent() >= TARGET_PERCENT ? level + 1 : level;
}

function goHome() {
    keepUnsignedScore();
    if (state !== 'idle') pick = landAhead();
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    won = false;
    showScreen('menu');
}

/** The Menu button. A game left before its end has ended: its score may need a name. */
function leaveGame() {
    if (['paused', 'levelclear'].includes(state) && rankOf(score) >= 0) endGame(false);
    else goHome();
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'levelclear') nextLevel();
    else if (screen === 'scores') goHome();
    else if (state === 'idle') startGame(pick);
    else startGame(landAhead());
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
    if (state !== 'gameover') signScore(store.get(NAME_KEY));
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
const SLOW_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyZ'];
const slowHeld = new Set();

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const way = WAY_KEYS[e.code];
    if (way) {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'running') press(way);
        else if (screen === 'menu' && way === 'left') btnPrev.click();
        else if (screen === 'menu' && way === 'right') btnNext.click();
    } else if (SLOW_KEYS.includes(e.code)) {
        slowHeld.add(e.code);
        steer.slow = true;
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
    }
});

document.addEventListener('keyup', (e) => {
    if (WAY_KEYS[e.code]) release(WAY_KEYS[e.code]);
    if (slowHeld.delete(e.code)) steer.slow = slowHeld.size > 0;
});

// A finger, or the mouse, dragged over the field steers that way until it lifts. One
// long drag can turn corners: each further stretch of it counts afresh.
const DRAG = 20; // px
let drag = null;

function endDrag() {
    if (drag && drag.way) release(drag.way);
    drag = null;
}

canvas.addEventListener('pointerdown', (e) => {
    if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, way: null };
});
window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG) return;
    const way = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left')
        : (dy > 0 ? 'down' : 'up');
    if (way !== drag.way) {
        if (drag.way) release(drag.way);
        if (state === 'running') press(way);
    }
    drag = { id: drag.id, x: e.clientX, y: e.clientY, way };
});
for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
}

/** Another window takes the keys' releases with it, so let go of everything now. */
function leaveWindow() {
    endDrag();
    slowHeld.clear();
    steer.slow = false;
    steerClear();
    pauseGame();
}
window.addEventListener('blur', leaveWindow);
document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWindow(); });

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

let lastTime = performance.now();
let owed = 0; // seconds of play not yet stepped through

function frame(now) {
    // A slow frame, or a return to the page, is not made up for in one leap.
    if (autoRun) owed += Math.min(0.05, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    for (; owed >= DT; owed -= DT) stepGame(DT);
    updateHud();
    maybeFit();
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
