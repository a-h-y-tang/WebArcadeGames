// Hand to the Plough: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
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
    setText('yours', rounds.yours);
    setText('theirs', rounds.theirs);
    setText('level', `${level}/${FIELDS.length}`);
    setText('best', Math.max(best, score));
    updateBanner();
}

/** The word over the field before a round and after it. */
function updateBanner() {
    const alone = field().neighbours === 1;
    const text = {
        ready: 'Ready',
        go: hold ? 'Ready' : '',
        done: {
            yours: 'Your round',
            theirs: alone ? 'Your neighbour’s round' : 'Your neighbours’ round',
            nobody: 'Nobody’s round: plough it again',
        }[lastRound],
    }[phase];
    const shown = state === 'playing' ? text : '';
    if (phase === 'done' && shown && banner.textContent !== shown) {
        byId('live').textContent = `${shown}. ${rounds.yours} to ${rounds.theirs}.`;
    }
    setText('banner', shown);
    banner.hidden = !shown;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the field chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const GOAL = 'Your oxen have the blue cloths. Plough on, and keep clear of the hedge and of every furrow, for no team may cross one. The last team still ploughing has the round, and three rounds win the field.';

function screenText(name) {
    const here = field();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${here.name}: ploughed`, total, quote(here), `On to ${FIELDS[level].name}`];
    case 'over': return ['Game Over', total, `You reached ${here.name}, field ${level} of ${FIELDS.length}.`, 'Try Again'];
    case 'won': return ['Twelve fields ploughed!', total, quote(here), 'Play Again'];
    default: return ['Hand to the Plough', '', '', 'Start Game'];
    }
}

/** The line under the verse: how to play, how a field went, or a record. */
function goalText(name) {
    if (name === 'menu') return GOAL;
    if (name === 'scores') return bestRun ? `Most rounds won in a row: ${bestRun}` : '';
    if (name !== 'cleared' && name !== 'won') return '';
    return rounds.theirs === 0
        ? `You won every round: ${CLEAN_POINTS} points more.`
        : `You won it by ${rounds.yours} rounds to ${rounds.theirs}.`;
}

/** The small print: what the next field brings, or how to begin. */
function helpText(name) {
    if (name === 'cleared') return FIELDS[level].note;
    return name === 'menu' ? 'Press Space to start' : '';
}

function showScreen(name) {
    screen = name;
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
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
    byId('overlay-sub').textContent = reached > 1 ? quote(FIELDS[pick - 1]) : '';
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        openField(pick); // the field behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = text;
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
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = 0;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextField();
    else if (screen === 'scores') goHome();
    // After a loss, the same field again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

/** A new game from this field. Not in play: R is too near the keys that steer. */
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

const STEERS = {
    ArrowUp: DIRS.up, w: DIRS.up,
    ArrowDown: DIRS.down, s: DIRS.down,
    ArrowLeft: DIRS.left, a: DIRS.left,
    ArrowRight: DIRS.right, d: DIRS.right,
};
const PRESSES = [' ', 'Enter'];

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

/** An arrow turns the team. On the menu it picks a field, or starts the first game. */
function arrow(dir) {
    if (screen === 'menu' && state === 'idle') {
        if (dir.dx && !picker.hidden) {
            (dir.dx < 0 ? btnPrev : btnNext).click();
            return;
        }
        startGame(pick);
    }
    steer(dir);
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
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
    } else if (key === 'r' && !e.repeat) {
        restart();
    } else if (STEERS[key]) {
        // A tall card on a small window can still be scrolled with the arrows.
        if (state === 'playing' || screen === 'menu') e.preventDefault();
        if (!e.repeat) arrow(STEERS[key]);
    }
});

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD = 180;
const MAX_BOARD = 1000;

/**
 * Gives the field, which is square, the largest size the window has room for. On a
 * phone held upright the touch buttons get a strip along the bottom; held sideways
 * the field goes between them.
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
    // The hint below the field wraps differently at different widths, so its height
    // depends on the answer: settle in a few passes, only ever shrinking.
    let size = MAX_BOARD;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        size = Math.max(MIN_BOARD, Math.floor(Math.min(size, roomW, free)));
        game.style.setProperty('--view', `${size}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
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
