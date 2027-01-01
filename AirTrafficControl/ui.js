// Doves to Their Windows: HUD, menus, input, fitting the screen and the main loop.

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
    setText('homed', `${homed}/${evening().goal}`);
    setText('level', `${level}/${EVENINGS.length}`);
    setText('lives', lives);
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the evening chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const GOAL = 'Evening is coming, and the birds are flying home. Draw each one a way to its own window or nest, and let no two of them meet.';

function screenText(name) {
    const here = evening();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return ['All home for the night', total, quote(here), 'Next evening'];
    case 'over': return ['Game Over', total, `Too many birds took fright on evening ${level} of ${EVENINGS.length}, ${here.name}.`, 'Try Again'];
    case 'won': return ['All home!', total, quote(here), 'Play Again'];
    default: return ['Doves to Their Windows', '', quote(EVENINGS[EVENINGS.length - 1]), 'Start Game'];
    }
}

/** What the last evening paid, and what comes next. */
function clearedNote() {
    const peace = bumps ? '' : `, and ${PEACE_POINTS} more because no bird took fright`;
    const life = level % EXTRA_LIFE_EVERY === 0 ? ' You have a life more.' : '';
    return `${EVENING_POINTS} for the evening${peace}.${life} Next: ${EVENINGS[level].name}.`;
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
    byId('pick-name').textContent = `${pick}. ${EVENINGS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadEvening(pick); // the land behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.evening]) row.insertCell().textContent = text;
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
    if (['playing', 'paused', 'cleared'].includes(state)) { // a game left before its end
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
    else if (state === 'cleared') nextEvening();
    else if (screen === 'scores') goHome();
    // The same evening again; after the last, back to the first.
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

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'playing') proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (screen === 'menu' && state === 'idle' && !e.repeat) {
        if (key === 'ArrowLeft') btnPrev.click();
        if (key === 'ArrowRight') btnNext.click();
    }
});

byId('btn-pause').addEventListener('click', pauseGame);

// One finger, or the left mouse button, draws. Others are ignored until it lifts.
let pen = null;

canvas.addEventListener('pointerdown', (e) => {
    if (pen !== null || e.button !== 0) return;
    const p = toField(e.clientX, e.clientY);
    if (!grab(p.x, p.y)) return;
    e.preventDefault();
    pen = e.pointerId;
    // Goes on past the edge of the board. Refused if the pointer has already gone.
    try { canvas.setPointerCapture(pen); } catch (_) { /* draws without it */ }
});

canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pen) return;
    // A quick stroke is several points to one event: use them all.
    const points = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const { clientX, clientY } of points.length ? points : [e]) {
        const p = toField(clientX, clientY);
        drag(p.x, p.y);
    }
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, (e) => { // wherever it lifts
        if (e.pointerId !== pen) return;
        pen = null;
        release();
    });
}

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD = 200;     // the least and the most for the board's longer side
const MAX_BOARD = 1500;
const FINGER = 30;         // how near a bird a finger must come, in CSS pixels
const POINTER = 22;

let upright = false;       // the field is shown standing on its end
let scale = 1;             // CSS pixels to one unit of the field

/** Gives the board the largest size the window has room for, on end in a tall one. */
function fitBoard() {
    upright = window.innerHeight > window.innerWidth;
    const [across, down] = upright ? [H, W] : [W, H];
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const beside = getComputedStyle(game).flexDirection === 'row'; // the figures, on a short screen

    // The hint below the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    scale = MAX_BOARD / W;
    for (let pass = 0; pass < 4; pass++) {
        const freeW = beside ? roomW - (game.offsetWidth - boardWrap.offsetWidth) : roomW;
        const freeH = beside ? roomH : roomH - (game.offsetHeight - boardWrap.offsetHeight);
        scale = Math.max(MIN_BOARD / W, Math.min(scale, freeW / across, freeH / down));
        game.style.setProperty('--view', `${Math.floor(across * scale)}px`);
        game.style.setProperty('--view-h', `${Math.floor(down * scale)}px`);
    }
    grabRadius = Math.max(MIN_GRAB, (root.classList.contains('tc-touch') ? FINGER : POINTER) / scale);

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const size = [Math.round(across * scale * ratio), Math.round(down * scale * ratio)];
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
}

/** From the page to the field, and back. */
function toField(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const across = (clientX - r.left) / r.width;
    const down = (clientY - r.top) / r.height;
    return upright ? { x: down * W, y: across * H } : { x: across * W, y: down * H };
}

function toPage(x, y) {
    const r = canvas.getBoundingClientRect();
    const [across, down] = upright ? [y / H, x / W] : [x / W, y / H];
    return { x: r.left + across * r.width, y: r.top + down * r.height };
}

// A phone's address bar slides away without a resize event. Compare a cheap key
// each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, root.className].join();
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
