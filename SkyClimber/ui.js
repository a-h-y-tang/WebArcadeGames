// Clefts of the Rock: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const hud = document.querySelector('.hud');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPause = byId('btn-pause');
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
    setText('level', `${level}/${MOUNTAINS.length}`);
    setText('lives', lives);
    setText('height', `${maxHeight}/${roofRow}`);
    setText('best', Math.max(best, score));
}

/** For those who listen instead of looking. */
function say(text) { byId('live').textContent = text; }

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the mountain chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

/** A verse and where it is from, which is never split over two lines. */
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const TITLE_VERSE = quote({
    verse: 'O my dove, that art in the clefts of the rock, in the secret places of the stairs, let me see thy countenance.',
    ref: 'Song of Solomon 2:14',
});
const GOAL = 'Climb twelve mountains of the Bible, one hand at a time. Your hands stay within one cleft of each other, so let them take turns. Look out for falling stones, and leave a cleft when it turns amber.';
const HELP = {
    menu: 'Press Space to start',
    paused: 'Press P to resume',
};

function screenText(name) {
    const here = mountain();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, '', 'Resume'];
    case 'cleared': return [`The top of ${here.name}!`, total, quote(here), `On to ${MOUNTAINS[level].name}`];
    case 'over': return ['Game Over', total, `You were ${maxHeight} rows up ${here.name}, mountain ${level} of ${MOUNTAINS.length}.`, 'Try Again'];
    case 'won': return ['All twelve mountains!', total, quote(here), 'Play Again'];
    default: return ['Clefts of the Rock', '', TITLE_VERSE, 'Start Game'];
    }
}

/** What the last summit paid, under its card. */
const clearedNote = () => `${SUMMIT_POINTS * level} for the summit, and ${timeBonus} for your speed.`;

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = name === 'menu' ? GOAL : name === 'cleared' || name === 'won' ? clearedNote() : '';
    byId('overlay-help').textContent = HELP[name] || '';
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
    hud.inert = true; // the pause button is behind the card
    overlay.scrollTop = 0;
    say([title, line, sub].filter(Boolean).join('. '));
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    hud.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${MOUNTAINS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadMountain(pick); // the mountain behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.mountain]) row.insertCell().textContent = text;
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
    if (settling() || climbing()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextMountain();
    else if (screen === 'scores') goHome();
    // Lost, the same mountain again; after the last, back to the first.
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

// Each key moves one hand one cleft. The touch pads send the same keys.
const MOVES = {
    w: ['left', 0, 1], a: ['left', -1, 0], s: ['left', 0, -1], d: ['left', 1, 0],
    ArrowUp: ['right', 0, 1], ArrowLeft: ['right', -1, 0], ArrowDown: ['right', 0, -1], ArrowRight: ['right', 1, 0],
};
const climbing = () => state === 'running';

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'p') {
        if (!e.repeat) togglePause();
    } else if (MOVES[key]) {
        e.preventDefault();
        if (e.repeat) return; // one press, one cleft
        const [which, dx, dy] = MOVES[key];
        if (climbing()) moveHand(which, dx, dy);
        else if (screen === 'menu' && dx) (dx < 0 ? btnPrev : btnNext).click();
    }
});

function togglePause() {
    if (state === 'paused') resumeGame();
    else pauseGame();
}
btnPause.addEventListener('click', togglePause);
// A click must not take the focus, or the next Space would press it again.
btnPause.addEventListener('mousedown', (e) => e.preventDefault());

function leave() {
    pauseGame();
    keepBest(); // a phone may close a hidden page without another word
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_H = 160;
const MAX_BOARD_H = 900;

/**
 * Gives the board the largest size the window has room for. On a phone held upright the
 * touch buttons get a strip along the bottom; held sideways the board goes between them.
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
    let width = Infinity;
    let height = MAX_BOARD_H;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        height = Math.max(MIN_BOARD_H, Math.floor(Math.min(height, free, (roomW * H) / W)));
        width = Math.floor((height * W) / H);
        game.style.setProperty('--view', `${width}px`);
        game.style.setProperty('--view-h', `${height}px`);
        game.style.setProperty('--least', `${Math.min(roomW, 400)}px`);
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

const STEP = 1 / 120;
let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;
let owed = 0;        // time that has gone by and not yet been played

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    owed = autoStep && climbing() ? owed + dt : 0;
    for (; owed >= STEP; owed -= STEP) step(STEP);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
