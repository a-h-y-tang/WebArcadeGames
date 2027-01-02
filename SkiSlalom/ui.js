// Ski Slalom: HUD, menus, input, fitting the screen and the main loop.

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
    setText('level', `${level}/${HILLS.length}`);
    setText('time', tally.time.toFixed(1));
    byId('time').classList.toggle('late', tally.time > course.par);
    setText('gates', `${tally.passed}/${course.gates.length}`);
    setText('lives', lives);
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the hill chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

/** A verse and where it is from, which is never split over two lines. */
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const TITLE_VERSE = quote({ verse: 'He giveth snow like wool: he scattereth the hoarfrost like ashes.', ref: 'Psalm 147:16' });
const GOAL = 'Twelve hills. Carve through every gate, keep off the trees, and be home before par. A tuck is faster, a turn is slower, and a missed gate costs two seconds.';

function screenText(name) {
    const here = hill();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [tally.missed ? 'Down the hill!' : 'A clean run!', total, quote(here), `On to ${HILLS[level].name}`];
    case 'over': return ['Wipe Out', total, `You came to ${here.name}, hill ${level} of ${HILLS.length}.`, 'Ski Again'];
    case 'won': return ['Home from the hills!', total, quote(here), 'Ski Again'];
    default: return ['Ski Slalom', '', TITLE_VERSE, 'Start'];
    }
}

/** What the last hill paid at its finish, under its card. */
function finishNote() {
    return `${tally.time.toFixed(1)} s, against a par of ${course.par.toFixed(1)}. ${FINISH_BONUS} for the finish`
        + (bonus.time ? `, ${bonus.time} for time` : '')
        + (bonus.clean ? `, ${bonus.clean} for missing no gate` : '')
        + '.' + (bonus.life ? ' You have a life back.' : '');
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = name === 'menu' ? GOAL : name === 'cleared' || name === 'won' ? finishNote() : '';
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
    byId('pick-name').textContent = `${pick}. ${HILLS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadHill(pick); // the hill behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.hill]) row.insertCell().textContent = text;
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
    won = false;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling() || skiing()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextHill();
    else if (screen === 'scores') goHome();
    // Lost, the same hill again; after the last, back to the first.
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

const MOVES = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'tuck', a: 'left', d: 'right', s: 'tuck',
};
const skiing = () => state === 'running';
const held = new Set(); // two keys can mean the same thing, so each is counted

function letGo() {
    held.clear();
    lift();
    for (const way of Object.keys(keys)) keys[way] = false;
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (skiing() && (key === ' ' || key === 'Enter')) {
        e.preventDefault(); // nothing to start, and the page is not to scroll
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (MOVES[key]) {
        e.preventDefault();
        const way = MOVES[key];
        if (screen === 'menu' && state === 'idle') {
            if (!e.repeat && way === 'left') btnPrev.click();
            if (!e.repeat && way === 'right') btnNext.click();
            return;
        }
        held.add(key);
        keys[way] = true;
        if (way !== 'tuck') pointer.x = null; // the mouse takes over again when it moves
    }
});

document.addEventListener('keyup', (e) => {
    const key = keyName(e);
    held.delete(key);
    if (MOVES[key]) keys[MOVES[key]] = [...held].some((k) => MOVES[k] === MOVES[key]);
});

// The skier makes for the mouse, and its button tucks. A finger does the same for as long
// as it is on the board, but does not tuck: the Tuck button is for the other thumb.
let finger = null; // the id of the one that steers

function lift() {
    finger = null;
    pointer.x = null;
    pointer.tuck = false;
}

function point(e) {
    if (keys.left || keys.right) return; // a mouse knocked while a key is held
    const r = canvas.getBoundingClientRect();
    pointer.x = clamp(((e.clientX - r.left) / r.width) * COURSE_W, SKIER_R, COURSE_W - SKIER_R);
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
        if (e.button !== 0) return;
        pointer.tuck = true;
        e.preventDefault();
    } else if (finger === null) {
        finger = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
    }
    if (e.pointerType === 'mouse' || e.pointerId === finger) point(e);
});
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.pointerId === finger) point(e);
});
canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') pointer.x = null;
});
for (const type of ['pointerup', 'pointercancel']) { // wherever it is let go
    window.addEventListener(type, (e) => {
        if (e.pointerType === 'mouse') pointer.tuck = false;
        else if (e.pointerId === finger) lift();
    });
}

function leave() {
    letGo();
    pauseGame();
    keepBest(); // a phone may close a hidden page without another word
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_H = 160;
const MAX_BOARD_H = 1000;
const LONGEST = 1.5; // the board is at most this many times as long one way as the other

/**
 * Gives the board the largest size the window has room for. Its shape follows the window:
 * the hill is always 600 across, and a tall board shows more of what is ahead. On a phone held upright the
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
        height = Math.max(MIN_BOARD_H, Math.floor(Math.min(height, free)));
        width = Math.floor(Math.min(width, roomW, height * LONGEST));
        height = Math.min(height, Math.floor(width * LONGEST));
        game.style.setProperty('--view', `${width}px`);
        game.style.setProperty('--view-h', `${height}px`);
        game.style.setProperty('--least', `${Math.min(roomW, 440)}px`);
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
    owed = autoStep && skiing() ? owed + dt : 0;
    for (; owed >= STEP; owed -= STEP) step(STEP);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
