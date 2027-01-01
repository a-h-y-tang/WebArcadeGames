// Locust Swarm: HUD, menus, input, fitting the screen and the main loop.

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
    setText('level', `${level}/${FIELDS.length}`);
    setText('lives', lives);
    setText('best', best);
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

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const GOAL = 'Locusts have come up on the land. Puff smoke to drive them off before they land, and save what you can of the crop. A puff into the cloud brings the west wind.';

function screenText(name) {
    const here = field();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`The ${here.name} is saved`, total, quote(here), `On to the ${FIELDS[level].name}`];
    case 'over': return ['Game Over', total, `The swarm took the ${here.name}, field ${level} of ${FIELDS.length}.`, 'Try Again'];
    case 'won': return ['The harvest is home!', total, quote(here), 'Play Again'];
    default: return ['Locust Swarm', '', quote(FIELDS[FIELDS.length - 1]), 'Start Game'];
    }
}

/** What the field paid, and what is new in the next one, under the card. */
function clearedNote() {
    const saved = Math.round((100 * cropLeft()) / crop.length);
    const life = level % EXTRA_LIFE_EVERY === 0 ? ' You have a life more.' : '';
    const next = { 4: ' Next: brown locusts, which take two puffs.', 6: ' Next: orange locusts, which leap down at you.' }[level + 1] || '';
    return `${FIELD_POINTS * level} for the field, ${CROP_POINTS * cropLeft()} for the crop still standing (${saved}%).${life}${next}`;
}

function showScreen(name) {
    screen = name;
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
    byId('live').textContent = [title, line, sub, byId('overlay-goal').textContent].filter(Boolean).join('. ');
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
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadField(pick); // the field behind the menu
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
    else if (state === 'cleared') nextField();
    else if (screen === 'scores') goHome();
    // Lost, the same field again; from the last, back to the first.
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

const MOVES = { ArrowLeft: 'left', ArrowRight: 'right', a: 'left', d: 'right' };
const held = new Set(); // two keys can mean the same way, so each is counted

// The key and a finger can both hold the smoke; it stops when neither does.
const firing = new Set();
function fireFrom(source, on) {
    if (on) firing.add(source);
    else firing.delete(source);
    holdFire(firing.size > 0);
}

function letGo() {
    held.clear();
    keys.left = keys.right = false;
    dropPointer();
    fireFrom('key', false);
    asked = false; // an early tap is not kept through a pause
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (state === 'running' && (key === ' ' || key === 'Enter')) { // Enter is for the menus only
        e.preventDefault();
        if (key === ' ' && !e.repeat) fireFrom('key', true);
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
    }
});

document.addEventListener('keyup', (e) => {
    const key = keyName(e);
    if (key === ' ') fireFrom('key', false);
    held.delete(key);
    if (MOVES[key]) keys[MOVES[key]] = [...held].some((k) => MOVES[k] === MOVES[key]);
});

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// A finger, or the mouse with its button down, on the field: the pot goes under
// it and puffs until it is lifted. Only the first finger counts.
let pointer = null;

function aimAt(e) {
    const box = canvas.getBoundingClientRect();
    aimX = ((e.clientX - box.left) / box.width) * WIDTH;
}

function dropPointer() {
    pointer = aimX = null;
    fireFrom('pointer', false);
}

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    aimAt(e);
    fireFrom('pointer', true);
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerId === pointer) aimAt(e); });
for (const end of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(end, (e) => { if (e.pointerId === pointer) dropPointer(); });
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 200;
const MAX_BOARD_W = 900;

/**
 * Gives the board, a square, the largest size the window has room for. On a phone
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
    let size = MAX_BOARD_W;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        size = Math.max(MIN_BOARD_W, Math.floor(Math.min(size, roomW, free)));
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
    const dt = lastTime ? Math.min(50, now - lastTime) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
