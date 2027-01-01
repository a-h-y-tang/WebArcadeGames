// On His Way Rejoicing: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnAgain = byId('btn-again');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnPause = byId('btn-pause');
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
    setText('level', `${level}/${PLACES.length}`);
    setText('lives', lives);
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the stretch chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;
const playing = () => state === 'playing';

/** A verse and where it is from, which is never split over two lines. */
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const TITLE_VERSE = quote({ verse: 'and he went on his way rejoicing.', ref: 'Acts 8:39' });
const GOAL = 'The queen of Ethiopia’s treasurer has heard the good news and been baptized on the desert road. Drive his chariot home, from Gaza up the Nile, and steer between the travellers coming the other way. Each knock costs a wheel, and you have three.';

/** The title, two lines and the main button of each card. */
function screenText(name) {
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${place().name}`, 'Press P to resume', 'Resume'];
    case 'over': return ['Game Over', total, `Your last wheel went at ${place().name}, stretch ${level} of ${PLACES.length}.`, 'Try Again'];
    case 'won': return ['Home, rejoicing!', total, quote(place()), 'Play Again'];
    default: return ['On His Way Rejoicing', best ? `Best: ${best} pts` : '', TITLE_VERSE, 'Start Game'];
    }
}

/** The small print of each card. */
function goalText(name) {
    if (name === 'menu') return GOAL;
    if (name === 'paused') return quote(place());
    if (name === 'won') return `${WHEEL_BONUS * lives} of it for the ${lives === 1 ? 'wheel' : `${lives} wheels`} still whole.`;
    return '';
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = goalText(name);
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space to start' : '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnAgain.hidden = name !== 'paused';
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended) shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    btnPause.disabled = true; // the card covers it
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
    btnPause.disabled = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    layRoad(pick); // the road behind the menu
    note = null;
    updateHud();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    keepPending(null);
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, level);
}

/** Keeps the score of a drive that is being left, under the last name used if nobody signs. */
function leaveDrive() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
    if (state === 'playing' || state === 'paused') { // before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
}

function goHome() {
    leaveDrive();
    if (state !== 'idle') pick = won ? 1 : level;
    state = 'idle';
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling() || playing()) return;
    if (state === 'paused') {
        resumeGame();
        return;
    }
    leaveDrive();
    if (screen === 'scores') goHome();
    else if (state === 'idle') startGame(pick);
    else startGame(won ? 1 : level); // lost: the same stretch again
}

/** Starts this drive again from where it began. */
function startAgain() {
    if (settling() || state === 'idle') return;
    leaveDrive();
    startGame(startedAt);
}

btnStart.addEventListener('click', proceed);
btnAgain.addEventListener('click', startAgain);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });
// Let go of first: once disabled it would swallow the keys.
btnPause.addEventListener('click', () => { btnPause.blur(); pauseGame(); });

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

const STEERING = { ArrowLeft: 'left', ArrowRight: 'right', a: 'left', d: 'right' };
const GO = new Set([' ', 'Enter', 'ArrowUp', 'w']);
const held = new Set(); // two keys can mean the same thing, so each is counted
let pointer = null;     // the id of the finger or mouse that steers, if one does

function letGo() {
    held.clear();
    keys.left = false;
    keys.right = false;
    pointer = null;
    steer = null;
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

function steeringKey(e, key) {
    e.preventDefault();
    const way = STEERING[key];
    held.add(key);
    keys[way] = true;
    if (screen === 'menu' && state === 'idle') {
        if (!e.repeat) (way === 'left' ? btnPrev : btnNext).click();
    }
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (signing && !settling() && !e.repeat && key.length === 1 && key !== ' ') {
        nameInput.focus(); // a name, begun outside its box: the letter lands in it
        return;
    }
    if (STEERING[key]) {
        steeringKey(e, key);
    } else if (GO.has(key)) {
        if ((key === ' ' || key === 'Enter') && e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (key === 'r' && !e.repeat) {
        startAgain();
    }
});

document.addEventListener('keyup', (e) => {
    const key = keyName(e);
    held.delete(key);
    const way = STEERING[key];
    if (way) keys[way] = [...held].some((k) => STEERING[k] === way);
});

/** Where on the board a point of the page is. */
function boardX(clientX) {
    const r = canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * W;
}

canvas.addEventListener('pointerdown', (e) => {
    if (pointer !== null || !playing() || e.button > 0) return;
    pointer = e.pointerId;
    steer = boardX(e.clientX);
    // So that it is still followed past the edge of the board, and let go there too.
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* it is already gone */ }
});
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointer) steer = boardX(e.clientX);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        steer = null;
    });
}

function leave() {
    letGo();
    pauseGame();
    // A phone may throw a hidden page away without another word.
    if (state === 'paused' || signing) keepPending({ score, place: level });
    if (state !== 'idle') keepBest();
    updateHud();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_H = 160;
const MAX_BOARD_H = 960;

/**
 * Gives the board the largest size the window has room for. On a phone held upright the
 * touch buttons get a strip along the bottom; held sideways the board goes between them.
 */
function fitBoard() {
    // Read once: a page that is too wide for a moment makes a phone report a wider window.
    const { innerWidth, innerHeight } = window;
    const bar = byId('tc-bar');
    const upright = innerWidth <= innerHeight;
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar && upright) {
        pad.bottom = bar.offsetHeight;
    } else if (bar) {
        const groups = [...bar.children].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
        for (const r of groups) {
            if (r.left + r.right < innerWidth) pad.left = Math.max(pad.left, r.right + 6);
            else pad.right = Math.max(pad.right, innerWidth - r.left + 6);
        }
    }
    const { style } = document.body;
    style.paddingBottom = pad.bottom ? `${Math.ceil(pad.bottom)}px` : '';
    style.paddingLeft = pad.left ? `${Math.ceil(pad.left)}px` : '';
    style.paddingRight = pad.right ? `${Math.ceil(pad.right)}px` : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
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

const STEP = 1000 / 120;
let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;
let owed = 0;        // time that has gone by and not yet been played

function frame(now) {
    const dt = lastTime ? clamp(now - lastTime, 0, 50) : 0;
    lastTime = now;
    owed = autoStep && playing() ? owed + dt : 0;
    for (; owed >= STEP; owed -= STEP) step(STEP);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
