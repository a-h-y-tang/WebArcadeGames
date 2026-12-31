// Dew of Hermon: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const root = document.documentElement;
const game = byId('game');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const behind = game.querySelectorAll('.info, .side, .notes'); // out of Tab's reach under a menu

const onTouch = () => root.classList.contains('tc-touch');

/** Sets text only when it changes, so the page is laid out no more than need be. */
function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

/** Tells a screen reader; sighted players see the board. */
function announce(text) {
    const live = byId('live');
    // The same words twice running are only read out again if the text differs.
    live.textContent = live.textContent === text ? `${text}\u00A0` : text;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function tipText() {
    if (state === 'idle') return '';
    if (level < 4) {
        return onTouch() ? 'Join four alike. Drag to move, tap to turn' : 'Join four alike, side to side';
    }
    if (grid.flat().includes(GROUND)) return 'Gather dew beside dry ground to water it';
    return onTouch() ? 'Drag to move, tap to turn' : 'One gathering that sets off another is a chain';
}

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${PLACES.length}`);
    setText('left', dewLeft());
    setText('lives', lives);
    setText('best', best);
    setText('tip', tipText());
}

function showBanner() {
    banner.text = `${level}. ${placeAt(level).name}`;
    banner.left = BANNER_TIME;
    announce(`Place ${level}, ${placeAt(level).name}`);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let pick = reached;       // the place chosen on the menu
let screen = 'menu';
let closedAt = -Infinity; // when a menu last closed
let shownAt = -Infinity;  // when play last stopped by itself
let typing = false;       // a key has been pressed afresh in the name box
let signing = false;      // a top five score is waiting for a name

// Play can stop just as a key goes down. Presses in the first moment after it
// are left over from play, so they are ignored.
const STOPPED_MS = 500;
const justStopped = () => performance.now() - shownAt < STOPPED_MS;

function screenText(name) {
    const place = placeAt(level);
    const verse = `“${place.verse}” ${place.ref}`;
    const total = `Score ${score} · Place ${level} of ${PLACES.length}`;
    return {
        menu: ['Dew of Hermon', 'Join four drops alike to gather them.', 'Press Space or click Start to play', 'Start'],
        scores: ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''],
        paused: ['Paused', place.name, '', 'Resume'],
        lost: ['Full to the top', `Lives left: ${lives}`, `There was no room for more dew. ${place.name} starts again.`, 'Try again'],
        cleared: ['All gathered!', `${place.name} · Score ${score}`, verse, 'Next place'],
        over: ['Full to the top', total, 'The dew comes again every morning. Will you?', 'Play again'],
        won: ['From Hermon to Zion!', total, verse, 'Play again'],
    }[name];
}

function showScreen(name) {
    screen = name;
    drag = null;
    const [title, line, sub, action] = screenText(name);
    setText('overlay-title', title);
    setText('overlay-score', line);
    setText('overlay-sub', sub);
    btnStart.textContent = action;
    btnStart.hidden = !action;
    byId('picker').hidden = name !== 'menu' || reached < 2;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    byId('home-verse').hidden = name !== 'menu'; // the other screens have a verse of their own, or need the room
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared' || name === 'lost') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    typing = false;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    for (const el of behind) el.inert = true;
    // Not a button: a key still held from play would press it.
    overlay.focus({ preventScroll: true });
    announce([title, line, sub].filter(Boolean).join('. '));
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!onTouch()) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    closedAt = performance.now();
    for (const el of behind) el.inert = false;
    if (document.activeElement) document.activeElement.blur(); // Space must reach the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    setText('pick-name', `${pick}. ${placeAt(pick).name}`);
    setText('pick-note', placeAt(pick).ref);
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    loadPlace(pick); // the board behind the menu shows it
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

/** Adds the score under the name typed, or else the last one used. */
function signScore(typed = '') {
    signing = false;
    nameForm.hidden = true;
    if (typed.trim()) store.set(NAME_KEY, cleanName(typed));
    return addScore(store.get(NAME_KEY), score, level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value);
}

/** Keeps the score of a run that is being left before its end. */
function keepRun() {
    keepUnsignedScore();
    if (!['playing', 'paused', 'cleared', 'lost'].includes(state)) return;
    saveBest();
    signScore();
}

function goHome() {
    keepRun();
    if (state !== 'idle') pick = level + (state === 'cleared' ? 1 : 0);
    state = 'idle';
    score = 0;
    lives = LIVES;
    banner.left = 0;
    clearEffects();
    showScreen('menu');
}

function restart() {
    if (state === 'idle' || justStopped()) return;
    keepRun();
    startGame(firstPlace);
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (justStopped()) return;
    keepUnsignedScore();
    if (state === 'paused') togglePause();
    else if (state === 'cleared') startPlace(level + 1);
    else if (state === 'lost') startPlace(level);
    else if (screen === 'scores') goHome();
    else startGame({ idle: pick, over: level, won: 1 }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!justStopped()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });
for (const [button, by] of [[btnPrev, -1], [btnNext, 1]]) {
    button.addEventListener('click', (e) => {
        pick += by;
        showPick();
        // After a click Space should start the game; from the keyboard (detail
        // is 0) the arrow keeps the focus, to be pressed again.
        if (e.detail > 0) btnStart.focus();
    });
}
byId('btn-pause').addEventListener('click', togglePause);

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || justStopped()) return;
    showScores(true, signScore(nameInput.value.trim() || DEFAULT_NAME));
    btnStart.focus();
});

// Going home as well means that a page brought back by the Back button does not
// carry on with a run whose score is already in the list.
window.addEventListener('pagehide', () => { if (state !== 'idle') goHome(); });

// ---------------------------------------------------------------------------
// Keyboard (the touch buttons send the same keys)
// ---------------------------------------------------------------------------

const SIDEWAYS = { arrowleft: -1, a: -1, arrowright: 1, d: 1 };
const DOWN = ['arrowdown', 's'];
const TURN = { arrowup: 1, w: 1, x: 1, z: -1 };
let heldSideways = []; // in the order pressed: the latest one steers

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from play when the run ended are not part of a name.
    if (justStopped() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

window.addEventListener('keydown', (e) => {
    if (!e.key || e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.toLowerCase(); // A and a are the same key, with Shift or without
    if (key === ' ' || key === 'enter') {
        if (e.repeat) { // a held Enter would press whatever button comes up next
            e.preventDefault();
            return;
        }
        if (e.target instanceof HTMLButtonElement) return; // the button answers itself
        e.preventDefault();
        if (state !== 'playing') proceed();
        else if (key === ' ') hardDrop();
        return;
    }
    if (key === 'p') {
        if (!e.repeat) togglePause();
        return;
    }
    if (key === 'r') {
        if (!e.repeat) restart();
        return;
    }
    if (state !== 'playing') return;
    if (SIDEWAYS[key]) {
        e.preventDefault();
        if (e.repeat) return;
        heldSideways = [...heldSideways.filter((k) => k !== key), key];
        pressDir(SIDEWAYS[key]);
    } else if (DOWN.includes(key)) {
        e.preventDefault();
        if (!e.repeat) pressDown();
    } else if (TURN[key]) {
        e.preventDefault();
        if (!e.repeat) rotate(TURN[key]);
    }
});

window.addEventListener('keyup', (e) => {
    if (!e.key) return; // autofill can send these
    const key = e.key.toLowerCase();
    if (DOWN.includes(key)) keys.down = false;
    if (!heldSideways.includes(key)) return;
    heldSideways = heldSideways.filter((k) => k !== key);
    const dir = heldSideways.length ? SIDEWAYS[heldSideways.at(-1)] : 0;
    if (dir !== keys.dir) {
        keys.dir = dir;
        keys.dirTimer = FIRST_REPEAT;
    }
});

function lookAway() {
    heldSideways = [];
    releaseKeys();
    if (state === 'playing') togglePause();
}
window.addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });

// ---------------------------------------------------------------------------
// On the board, with a finger or a mouse: drag to move, tap to turn
// ---------------------------------------------------------------------------

const TAP_MS = 400;
const GUARD_MS = 300; // the second half of a double-click on Start is not for the board

// { id, colors, x, y, col, last, rows, moved, since } while a pointer is down. Each
// new pair has its own colors array, which tells whether it is still the same
// pair: a drag ends with the one it began on. Begun between two pairs, it has no
// colors yet and takes up the next one.
let drag = null;

/** Ties the drag to the falling pair, measured from where the pointer is now. */
function takeUp(e) {
    Object.assign(drag, { colors: pair.colors, x: e.clientX, y: e.clientY, col: pair.c, last: pair.c, rows: 0 });
}

canvas.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0 || e.ctrlKey || state !== 'playing') return; // Ctrl-click is a Mac's right-click
    if (performance.now() - closedAt < GUARD_MS) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, colors: null, moved: false, since: performance.now() };
    if (canSteer()) takeUp(e);
});

canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || !canSteer()) return;
    if (!drag.colors) takeUp(e);
    const mine = () => canSteer() && pair.colors === drag.colors;
    if (!mine()) return;
    drag.col += pair.c - drag.last; // the keys, or a turn, have moved it meanwhile
    const cell = canvas.clientWidth / COLS;
    const cols = Math.round((e.clientX - drag.x) / cell);
    const down = Math.floor((e.clientY - drag.y) / cell);
    if (cols || down > 0) drag.moved = true;
    while (pair.c !== drag.col + cols && move(Math.sign(drag.col + cols - pair.c))) { /* one column at a time */ }
    drag.last = pair.c;
    while (mine() && drag.rows < down) {
        drag.rows++;
        lower();
    }
});

canvas.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const tapped = !drag.moved && performance.now() - drag.since < TAP_MS && canSteer() && pair.colors === drag.colors;
    drag = null;
    if (tapped) rotate(1);
});
canvas.addEventListener('pointercancel', (e) => { if (drag && drag.id === e.pointerId) drag = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 60;
const MAX_VIEW = 560;
const MIN_SIDE = 118;
const MAX_SIDE = 220;

/**
 * Gives the board the most room it can have: with the HUD above it, or, if that
 * makes it larger, with a column on either side. The touch buttons take a strip
 * along the bottom in the first case and the bottom corners in the second.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    document.body.style.paddingBottom = '';
    const pad = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - num(pad.paddingLeft) - num(pad.paddingRight);
    const roomH = window.innerHeight - num(pad.paddingTop);

    let corner = 0; // how far in from the edge the wider group of buttons comes
    if (bar) {
        const left = bar.querySelector('.tc-left').getBoundingClientRect().right;
        const right = window.innerWidth - bar.querySelector('.tc-right').getBoundingClientRect().left;
        corner = Math.max(left, right) + 6;
    }
    const gap = 16;
    const beside = Math.max(corner - num(pad.paddingLeft), MIN_SIDE + gap);
    const wideView = Math.min((roomH - num(pad.paddingBottom)) / 2, roomW - 2 * beside);

    game.classList.remove('wide');
    const below = bar ? Math.ceil(bar.offsetHeight) + 2 : num(pad.paddingBottom);
    const chrome = game.offsetHeight - byId('board-wrap').offsetHeight;
    const tallView = Math.min((roomH - below - chrome) / 2, roomW);

    const wide = wideView > tallView;
    const view = Math.floor(clamp(wide ? wideView : tallView, MIN_VIEW, MAX_VIEW));
    game.classList.toggle('wide', wide);
    game.style.setProperty('--view', `${view}px`);
    game.style.setProperty('--side', `${Math.floor(clamp((roomW - view) / 2 - gap, MIN_SIDE, MAX_SIDE))}px`);
    if (bar && !wide) document.body.style.paddingBottom = `${below}px`;

    // Back each canvas with real device pixels so that it stays sharp.
    const density = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(view * density);
    canvas.height = canvas.width * 2;
    nextCanvas.width = Math.round(nextCanvas.clientWidth * density);
    nextCanvas.height = nextCanvas.width * 2;
    nextDrawn = ''; // sizing a canvas wipes it, even to the size it had
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const bar = byId('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastTime = 0;

function frame(now) {
    requestAnimationFrame(frame); // first, so that one bad frame cannot stop the game
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    if (state !== 'paused') updateEffects(dt);
    maybeFit();
    draw();
}

setSeed(Date.now());
showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
