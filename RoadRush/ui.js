// Riders in Haste: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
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
    setText('level', `${level}/${ROADS.length}`);
    setText('letters', `${delivered}/${road.letters.length}`);
    setText('lives', lives);
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the road chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const MENU_VERSE = {
    verse: 'So the posts that rode upon mules and camels went out, being hastened and pressed on by the king’s commandment',
    ref: 'Esther 8:14',
};
const GOAL = 'Ride with the king’s letters from Shushan to Ethiopia. Keep clear of what is on the road, and pass over each basket to leave a letter in it. There are 127, one for every province.';

function screenText(name) {
    const here = ROADS[level - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`Letters brought: ${here.name}`, total, quote(here), `On to ${inText(ROADS[level].name)}`];
    case 'over': return ['Game Over', total, `The ride ended on road ${level} of ${ROADS.length}, ${inText(here.name)}.`, 'Try Again'];
    case 'won': return ['You have reached Ethiopia!', total, quote(here), 'Ride Again'];
    default: return ['Riders in Haste', '', quote(MENU_VERSE), 'Start'];
    }
}

/** A road's name inside a sentence: "the River Ulai". */
const inText = (name) => name.replace(/^The /, 'the ');

const NEXT_NEW = {
    4: 'Next, a mule, and flocks that wander across.',
    7: 'Next, a camel, and long camel trains.',
    10: 'Next, a young dromedary, and chariots coming the other way.',
};

/** What the road paid, and what is new on the next one. */
function clearedNote() {
    const all = delivered === road.letters.length;
    const letters = all ? `Every letter delivered: ${EVERY_LETTER} more.` : `${delivered} of ${road.letters.length} letters delivered.`;
    const fresh = NEXT_NEW[level + 1] ? ` ${NEXT_NEW[level + 1]}${gained ? ' You have a life more.' : ''}` : '';
    return `${ROAD_POINTS * level} for the road. ${letters}${fresh}`;
}

function noteFor(name) {
    if (name === 'menu') return GOAL;
    if (name === 'cleared') return clearedNote();
    if (name === 'won') return `You delivered ${carried + delivered} of the 127 letters.`;
    return '';
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = noteFor(name);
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
    pointer = null; // a press from before the card is over, even if its release was lost
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = Math.min(reached, Math.max(1, pick));
    byId('pick-name').textContent = `${pick}. ${ROADS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadRoad(pick); // the road behind the menu, a little way along it
        dist = Math.min(FIRST_ROW - 150, road.length);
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
        for (const text of [i + 1, s.name, s.score, s.road]) row.insertCell().textContent = text;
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
        signScore(store.get(NAME_KEY));
        best = loadBest();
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
    else if (state === 'cleared') nextRoad();
    else if (screen === 'scores') goHome();
    // Lost, the same road again; from the last, back to the first.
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

const MOVES = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1 };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (key === ' ' || key === 'Enter') {
        if (state !== 'running' && e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (state !== 'running' && !e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (MOVES[key]) {
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'running') hop(MOVES[key]);
        else if (screen === 'menu') (MOVES[key] < 0 ? btnPrev : btnNext).click();
    }
});

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// On the road itself, a tap or click rides to that lane and a swipe or drag changes
// lanes, as soon as it has gone far enough to be one. Only the first finger counts.
const SWIPE_PX = 24;
let pointer = null; // { id, x, swiped }

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || pointer || e.button !== 0) return;
    pointer = { id: e.pointerId, x: e.clientX, swiped: false };
    canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const lane = (canvas.getBoundingClientRect().width * LANE_W) / W;
    const by = e.clientX - pointer.x;
    // A longer drag goes on lane by lane, in step with the finger.
    if (Math.abs(by) < (pointer.swiped ? lane : SWIPE_PX)) return;
    hop(Math.sign(by));
    pointer.x = e.clientX;
    pointer.swiped = true;
});
canvas.addEventListener('pointerup', (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    if (!pointer.swiped) {
        const box = canvas.getBoundingClientRect();
        headFor(Math.floor((((e.clientX - box.left) / box.width) * W - MARGIN) / LANE_W));
    }
    pointer = null;
});
canvas.addEventListener('pointercancel', (e) => { if (pointer && e.pointerId === pointer.id) pointer = null; });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 150;
const MAX_BOARD_W = 640;
const TALL = H / W;

/**
 * Gives the board the largest size the window has room for. On a phone held upright
 * the touch buttons get a strip along the bottom. In a short, wide window the HUD
 * stands beside the board, and the two of them go between the buttons.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    root.classList.toggle('sideways', !upright && window.innerHeight < 560);
    const sideways = root.classList.contains('sideways');
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar && !sideways) {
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
        const freeW = sideways ? roomW - (game.offsetWidth - canvas.offsetWidth) : roomW;
        const freeH = sideways ? roomH : roomH - (game.offsetHeight - canvas.offsetHeight);
        size = Math.max(MIN_BOARD_W, Math.floor(Math.min(size, freeW, freeH / TALL)));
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
