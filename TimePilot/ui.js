// Honey out of the Rock: HUD, menus, input, fitting the screen and the main loop.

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

/** Changes text only when it differs: this runs every frame, and the touch layer watches for changes. */
function setText(el, text) {
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText(byId('score'), score);
    setText(byId('meadow'), `${meadow + 1}/${MEADOWS.length}`);
    setText(byId('left'), MEADOWS[meadow].quota - driven);
    setText(byId('lives'), lives);
    setText(byId('best'), Math.max(best, score));
}

/** The meadow's name and verse, below the board. */
function showMeadow() {
    setText(byId('verse').querySelector('strong'), MEADOWS[meadow].name);
    setText(byId('verse').querySelector('span'), quote(MEADOWS[meadow]));
    if (state === 'running') announce(`${MEADOWS[meadow].name}. Send ${MEADOWS[meadow].quota} away to fly on.`);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached - 1;   // the meadow chosen on the menu, from 0
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

function announce(text) { byId('live').textContent = text; }
function quote({ verse, ref }) { return `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`; }

function screenText(name) {
    const spec = MEADOWS[meadow];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${meadow + 1}. ${spec.name}`, quote(spec), 'Resume'];
    case 'over': return ['Back to the hive', total, `You came to meadow ${meadow + 1} of ${MEADOWS.length}, ${spec.name}. ${quote({ verse: 'My son, eat thou honey, because it is good.', ref: 'Proverbs 24:13' })}`, 'Try Again'];
    case 'won': return ['Honey from every meadow', total, quote({ verse: 'How sweet are thy words unto my taste! yea, sweeter than honey to my mouth!', ref: 'Psalm 119:103' }), 'Play Again'];
    default: return ['Honey out of the Rock', '', quote({ verse: 'With honey out of the rock should I have satisfied thee.', ref: 'Psalm 81:16' }), 'Start Game', 'Fly a honeybee over twelve meadows. Throw pollen to send wasps and other foes away, and bring the lost young bees home.'];
    }
}

const HELP = { menu: 'Press Space to start', paused: 'Press P to resume' };

function showScreen(name) {
    screen = name;
    const [title, line, sub, action, goal = ''] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = goal;
    byId('overlay-help').textContent = HELP[name] || '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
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
    overlay.scrollTop = 0;
    announce([title, line, sub, goal].filter(Boolean).join('. '));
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
    pick = Math.max(0, Math.min(reached - 1, pick));
    byId('pick-name').textContent = `${pick + 1}. ${MEADOWS[pick].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 0);
    btnNext.setAttribute('aria-disabled', pick === reached - 1);
    if (state === 'idle') enterMeadow(pick); // the meadow behind the menu
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.meadow]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const rank = addScore(name, score, meadow + 1);
    best = loadBest();
    return rank;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'running' || state === 'paused') signScore(store.get(NAME_KEY)); // left before its end
    if (state === 'won') pick = 0;
    else if (state !== 'idle') pick = meadow;
    state = 'idle';
    score = 0;
    lives = LIVES;
    clearField();
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (screen === 'scores') goHome();
    // After losing, the same meadow again; after the last, the first.
    else startGame({ idle: pick, over: meadow, won: 0 }[state]);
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

const TURNS = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const held = new Set();   // the keys now down: turns, and ' ' for pollen
let pointer = null;       // the finger or mouse button held on the board

function readKeys() {
    const ways = new Set([...held].map((key) => TURNS[key] || 0));
    steer.turn = (ways.has(1) ? 1 : 0) - (ways.has(-1) ? 1 : 0);
    steer.pollen = held.has(' ') || pointer !== null;
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (key === ' ' && state === 'running') {
        e.preventDefault();
        if (e.repeat) return; // held from before, or already throwing
        held.add(key);
        readKeys();
        throwPollen(); // now, in case the key is up again before the next step
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'running') proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (TURNS[key]) {
        if (state === 'idle' && !picker.hidden) {
            e.preventDefault();
            if (!e.repeat) (TURNS[key] < 0 ? btnPrev : btnNext).click();
            return;
        }
        held.add(key);
        readKeys();
    }
    if (state === 'running' && key.startsWith('Arrow')) e.preventDefault(); // or the page may scroll
});

document.addEventListener('keyup', (e) => { if (held.delete(keyName(e))) readKeys(); });

/** The bee is in the middle of the board: a finger anywhere else shows it a way to go. */
const NEAR = 14; // a finger this close to the middle shows no way in particular
function aimAt(e) {
    const box = canvas.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2];
    if (Math.hypot(x, y) > NEAR) steer.aim = Math.atan2(y, x);
}

function letGoOfBoard() {
    pointer = null;
    steer.aim = null;
    readKeys();
}

// A finger steers and throws pollen; the mouse only throws, as it always has.
canvas.addEventListener('pointerdown', (e) => {
    if (pointer !== null || e.button !== 0 || state !== 'running') return;
    e.preventDefault();
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer); // so that letting go outside the board is noticed
    if (e.pointerType !== 'mouse') aimAt(e);
    readKeys();
    throwPollen();
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerId === pointer && e.pointerType !== 'mouse') aimAt(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => { if (e.pointerId === pointer) letGoOfBoard(); });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // a long hold is play

function leave() {
    held.clear();
    letGoOfBoard();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD = 140;    // CSS pixels
const MAX_BOARD = 1000;
const SHORT_SIDE = 560;   // units of the world in view across the shorter side
const MAX_SHAPE = 1.5;    // how much longer the other side may be

/**
 * Gives the board the largest size the window has room for, in the window's own
 * shape within reason. On a phone held upright the touch buttons get a strip along
 * the bottom; held sideways the board goes between them.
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
    let height = MAX_BOARD;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        height = Math.max(MIN_BOARD, Math.floor(Math.min(height, free, roomW * MAX_SHAPE)));
        width = Math.max(MIN_BOARD, Math.floor(Math.min(width, roomW, height * MAX_SHAPE)));
        game.style.setProperty('--view', `${width}px`);
        game.style.setProperty('--view-h', `${height}px`);
    }
    const unit = SHORT_SIDE / Math.min(width, height);
    view.w = width * unit;
    view.h = height * unit;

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

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = performance.now();
let owed = 0;         // seconds of play not yet stepped through

function frame(now) {
    // A slow frame, or a return to the page, is not made up for in one leap.
    if (autoStep) owed += Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    for (; owed >= DT; owed -= DT) step(DT);
    updateHud();
    maybeFit();
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
