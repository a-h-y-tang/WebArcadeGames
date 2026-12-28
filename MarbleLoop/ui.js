// Prepare the Way: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/** Sets text only when it changes: this runs every frame. */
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
    if (backTimer > 0) return 'Turned back! The stones roll away from the gate';
    if (restTimer > 0) return 'A rest: the stones stand still for a moment';
    if (danger() > 0.75) return 'The stones are nearly at the gate!';
    if (chain.some((m) => m.mark)) return 'Clear a ringed stone: ❚❚ is a rest, ◀◀ turns them back';
    return root.classList.contains('tc-touch')
        ? 'Drag to aim, lift your finger to throw'
        : 'Aim with the mouse and click to throw. S swaps stones';
}

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${ROADS.length}`);
    setText('remaining', spawnQueue + chain.length);
    setText('lives', lives);
    setText('best', best);
    setText('tip', tipText());
    byId('tip').classList.toggle('danger', state === 'running' && danger() > 0.75);
}

function showBanner() {
    banner.text = `${level}. ${roadAt(level).name}`;
    banner.left = BANNER_TIME;
    announce(`Road ${level}, ${roadAt(level).name}`);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let pick = reached;       // the road chosen on the menu
let screen = 'menu';
let shownAt = -Infinity;  // when play last stopped by itself
let typing = false;       // a key has been pressed afresh in the name box
let signing = false;      // a top five score is waiting for a name

// Play can stop between a click and the click landing. Presses in the first
// moment after it are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

function screenText(name) {
    const road = roadAt(level);
    const total = `Score ${score} · Road ${level} of ${ROADS.length}`;
    return {
        menu: ['Prepare the Way', 'Throw stones to join three alike and clear the road before they block the gate.', 'Press Space or click Start to play', 'Start'],
        scores: ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''],
        paused: ['Paused', road.name, '', 'Resume'],
        lost: ['The gate is blocked', `Lives left: ${lives}`, `Clear ${road.name} again from the start.`, 'Try again'],
        cleared: [`${road.name} is clear`, `Score ${score}`, `${road.note}. (${road.ref})`, `On to ${roadAt(level + 1).name}`],
        over: ['The gate is blocked', total, 'The road can still be cleared. Will you try again?', 'Play again'],
        won: ['The way is prepared!', total, `${road.note}. (${road.ref})`, 'Play again'],
    }[name];
}

function showScreen(name) {
    screen = name;
    dropTouch();
    const [title, line, sub, action] = screenText(name);
    setText('overlay-title', title);
    setText('overlay-score', line);
    setText('overlay-sub', sub);
    btnStart.textContent = action;
    btnStart.hidden = !action;
    byId('picker').hidden = name !== 'menu' || reached < 2;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared' || name === 'lost') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    typing = false;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    announce([title, line, sub].filter(Boolean).join('. '));
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // Space must reach the game
}

function showPick() {
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${roadAt(pick).name}`;
    byId('pick-note').textContent = roadAt(pick).ref;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') loadRoad(pick); // the board behind the menu shows it
    updateHud();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.road]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    return addScore(name, score, level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    // So is the score of a run left for the menu before it ended.
    if (['paused', 'cleared', 'lost'].includes(state)) {
        saveBest();
        signScore(store.get(NAME_KEY));
    }
    if (state !== 'idle') pick = level + (state === 'cleared' ? 1 : 0);
    state = 'idle';
    score = 0;
    lives = LIVES;
    spawnQueue = 0;
    banner.left = 0;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') togglePause();
    else if (state === 'cleared') nextRoad();
    else if (state === 'lost') retryRoad();
    else if (screen === 'scores') goHome();
    else startGame({ idle: pick, over: level, won: 1 }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    if (nameInput.value.trim()) store.set(NAME_KEY, cleanName(nameInput.value));
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

window.addEventListener('pagehide', keepUnsignedScore);

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const TURNS = { arrowleft: -1, a: -1, arrowright: 1, d: 1 };
const heldKeys = new Set();

function refreshAimDir() {
    const dirs = new Set([...heldKeys].map((k) => TURNS[k]));
    aimDir = (dirs.has(1) ? 1 : 0) - (dirs.has(-1) ? 1 : 0);
}

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from play when the run ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.toLowerCase(); // A and a are the same key, with Shift or without
    if (key === ' ' || key === 'enter') {
        if (e.target instanceof HTMLButtonElement) return; // the button answers itself
        e.preventDefault();
        if (state === 'running') shoot();
        else if (!e.repeat) proceed();
    } else if (TURNS[key]) {
        if (state !== 'running') return;
        e.preventDefault();
        heldKeys.add(key);
        refreshAimDir();
    } else if (!e.repeat) {
        if (key === 'p') togglePause();
        else if (key === 's' && state === 'running') swapMarble();
    }
});

window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.key.toLowerCase());
    refreshAimDir();
});

function lookAway() {
    heldKeys.clear();
    refreshAimDir();
    if (state === 'running') togglePause();
}
window.addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });

// ---------------------------------------------------------------------------
// Mouse and touch: a mouse throws on the press, a finger when it lifts
// ---------------------------------------------------------------------------

let touch = null; // { id, onStand } while a finger is aiming

function dropTouch() { touch = null; }

const onStand = (p) => Math.hypot(p.x - launcher.x, p.y - launcher.y) < LAUNCH_R + 14;

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.ctrlKey || state !== 'running') return; // Ctrl-click is a Mac's right-click
    const p = boardPoint(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
        if (touch) return; // one finger aims; another changes nothing
        canvas.setPointerCapture(e.pointerId);
        touch = { id: e.pointerId, onStand: onStand(p) };
        if (!touch.onStand) aimAt(p.x, p.y);
    } else if (onStand(p)) {
        swapMarble();
    } else {
        aimAt(p.x, p.y);
        shoot();
    }
});

canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && (!touch || touch.id !== e.pointerId)) return;
    const p = boardPoint(e.clientX, e.clientY);
    if (state === 'running' && !onStand(p)) aimAt(p.x, p.y);
});

canvas.addEventListener('pointerup', (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const p = boardPoint(e.clientX, e.clientY);
    const tapped = touch.onStand;
    dropTouch();
    if (state !== 'running') return;
    if (!onStand(p)) {
        aimAt(p.x, p.y);
        shoot();
    } else if (tapped) {
        swapMarble();
    } // else the finger was brought back to the launcher to think again
});

canvas.addEventListener('pointercancel', (e) => { if (touch && touch.id === e.pointerId) dropTouch(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 200;
const MAX_VIEW = 1200;

/** Sets the board's shape, and gives it the greatest width there is room for. */
function tryBoard(ratio, roomW, roomH) {
    game.style.setProperty('--ratio', ratio);
    // The text round the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let width = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chrome = game.offsetHeight - boardWrap.offsetHeight;
        width = Math.max(MIN_VIEW, Math.floor(Math.min(width, roomW, (roomH - chrome) * ratio)));
        game.style.setProperty('--view', `${width}px`);
    }
    return width;
}

/**
 * Fits the board to the window, turned a quarter if that makes it larger. On a
 * phone held upright the touch buttons get a strip along the bottom; held
 * sideways they sit in the corners with the board between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    let side = 0;
    let below = 0;
    if (bar && window.innerWidth > window.innerHeight) {
        side = window.innerWidth - bar.querySelector('.tc-right').getBoundingClientRect().left + 6;
    } else if (bar) {
        below = Math.ceil(bar.getBoundingClientRect().height);
    }
    document.body.style.paddingBottom = below ? `${below}px` : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - Math.max(2 * side, num(body.paddingLeft) + num(body.paddingRight));
    const wide = BOARD_W / BOARD_H;
    const across = tryBoard(wide, roomW, roomH);
    const turnedWidth = tryBoard(1 / wide, roomW, roomH);
    turned = turnedWidth * turnedWidth * wide > (across * across) / wide; // compare areas
    const width = turned ? turnedWidth : tryBoard(wide, roomW, roomH);

    // Back the canvas with real device pixels so it stays sharp.
    canvas.width = Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
    canvas.height = Math.round(canvas.width / (turned ? 1 / wide : wide));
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
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    if (state !== 'paused') {
        updateParticles(dt);
        banner.left -= dt;
    }
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

setSeed(Date.now());
loadRoad(pick);
showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
