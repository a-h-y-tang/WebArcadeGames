// Vineyard Keeper: HUD, menus, input, fitting the screen and the main loop.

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
    setText('best', Math.max(best, score));
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the vineyard chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const GOAL = 'Caterpillars are winding down through the vines. Flick pebbles to send them off, and save what grapes you can.';

function screenText(name) {
    const here = field();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${here.name} is kept`, total, quote(here), `On to ${FIELDS[level].name}`];
    case 'over': return ['Game Over', total, `You reached vineyard ${level} of ${FIELDS.length}, ${here.name}.`, 'Try Again'];
    case 'won': return ['The vineyards are safe!', total, quote(here), 'Play Again'];
    default: return ['Vineyard Keeper', '', quote(PROMISE), 'Start Game'];
    }
}

const NEWS = {
    3: 'grasshoppers, which leap across and eat what they land on.',
    6: 'snails. A cluster one has spoiled sends a caterpillar straight down.',
    9: 'two caterpillars at once.',
};

/** What the vineyard paid, and what is new in the next one, under the card. */
function clearedNote() {
    const good = goodGrapes();
    const life = level % EXTRA_LIFE_EVERY === 0 ? ' You have a life more.' : '';
    const news = NEWS[level + 1] ? ` Next: ${NEWS[level + 1]}` : '';
    return `${FIELD_POINTS * level} for the vineyard, ${GRAPE_POINTS * good} for ${good} good ${good === 1 ? 'cluster' : 'clusters'}.${life}${news}`;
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
        loadField(pick); // the vineyard behind the menu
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
    // Lost, the same vineyard again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', (e) => {
    if (e.detail > 1) return; // the second click of two on Menu, which was here before
    showScreen('scores');
    btnHome.focus();
});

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
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
};
const held = new Set(); // two keys can mean the same way, so each is counted

// The key and a finger can both hold the flick; it stops when neither does.
const firing = new Set();
function fireFrom(source, on) {
    if (on) firing.add(source);
    else firing.delete(source);
    holdFire(firing.size > 0);
}

function letGo() {
    held.clear();
    for (const way of new Set(Object.values(MOVES))) holdWay(way, false);
    tap = null;
    dropPointer();
    fireFrom('key', false);
    asked = false; // an early tap is not kept through a pause
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.key === 'Meta') letGo(); // a Mac does not say when a key is let go with Cmd down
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
        if (state === 'running') e.preventDefault(); // otherwise the arrows may scroll a long card
        const way = MOVES[key];
        if (screen === 'menu' && state === 'idle') {
            if (!e.repeat && way === 'left') btnPrev.click();
            if (!e.repeat && way === 'right') btnNext.click();
            return;
        }
        held.add(key);
        holdWay(way, true);
    }
});

document.addEventListener('keyup', (e) => {
    const key = keyName(e);
    if (key === ' ') fireFrom('key', false);
    held.delete(key);
    if (MOVES[key]) holdWay(MOVES[key], [...held].some((k) => MOVES[k] === MOVES[key]));
});

function leave() {
    letGo();
    if (state === 'running') keepBest(); // a phone may close a page it has put away
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// A finger, or the mouse with its button down, on the vineyard: the keeper goes
// there and flicks until it is lifted. The first finger down counts, and when it
// is lifted the next takes over.
const pointers = new Map(); // id to the cell it wants, oldest first
const FINGER_LIFT = 2;      // cells the keeper stays above a finger, to be seen

function cellAt(e) {
    const box = canvas.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * COLS;
    const y = ((e.clientY - box.top) / box.height) * ROWS;
    // Less at the bottom, so that the last row can be reached.
    const lift = e.pointerType === 'touch' ? clamp((ROWS - y) / 2, 0, FINGER_LIFT) : 0;
    return { x: clamp(Math.floor(x), 0, COLS - 1), y: clamp(Math.floor(y - lift), BAND_TOP, ROWS - 1) };
}

function followPointer() {
    [aim = null] = pointers.values();
    fireFrom('pointer', pointers.size > 0);
}

function dropPointer() {
    pointers.clear();
    followPointer();
}

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, cellAt(e));
    followPointer();
});
canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, cellAt(e));
    followPointer();
});
for (const end of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(end, (e) => { if (pointers.delete(e.pointerId)) followPointer(); });
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 100;
const MAX_BOARD_W = 800;
const TALL = ROWS / COLS;
const HUD_ROOM = 50; // about what the figures take above the board

/** The room the touch buttons need: a strip along the bottom, or a column at each side, whichever leaves the bigger board. */
function buttonRoom() {
    const room = { bottom: 0, left: 0, right: 0 };
    const bar = byId('tc-bar');
    if (!bar) return room;
    const { innerWidth: w, innerHeight: h } = window;
    for (const el of bar.children) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left + r.right < w) room.left = Math.max(room.left, r.right + 6);
        else room.right = Math.max(room.right, w - r.left + 6);
    }
    const strip = bar.offsetHeight;
    const above = Math.min(w, (h - strip - HUD_ROOM) / TALL);
    const amid = Math.min(w - room.left - room.right, h / TALL);
    return above >= amid ? { bottom: strip, left: 0, right: 0 } : room;
}

/** Gives the board the largest size there is room for. */
function fitBoard() {
    const pad = buttonRoom();
    root.classList.toggle('beside', pad.left > 0);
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
        size = Math.max(MIN_BOARD_W, Math.floor(Math.min(size, roomW, free / TALL)));
        game.style.setProperty('--view', `${size}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels) {
        canvas.width = pixels;
        canvas.height = Math.round(pixels * TALL);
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
