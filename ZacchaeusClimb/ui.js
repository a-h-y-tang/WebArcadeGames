// Zacchaeus Climb: HUD, menus, input, fitting the screen and the main loop.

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

function updateHud() {
    byId('score').textContent = score;
    byId('stage').textContent = `${stage + 1}/${STAGES.length}`;
    byId('lives').textContent = lives;
    byId('best').textContent = best;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached - 1;   // the bough chosen on the menu, from 0
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse.replace(/“/g, '‘').replace(/”/g, '’')}” ${ref}`;

function screenText(name) {
    const spec = STAGES[stage];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${stage + 1}. ${spec.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${spec.name} climbed`, total, quote(spec), `On to ${STAGES[stage + 1].name}`];
    case 'over': return ['Game Over', total, `You reached bough ${stage + 1} of ${STAGES.length}, ${spec.name}.`, 'Play Again'];
    case 'won': return ['You can see the road!', total, quote(spec), 'Play Again'];
    default: return ['Zacchaeus Climb', '', '“He ran ahead and climbed a sycamore-fig tree to see him, since Jesus was coming that way.” Luke 19:4', 'Start Game'];
    }
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space or an arrow key to start' : '';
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
    pick = Math.max(0, Math.min(reached - 1, pick));
    byId('pick-name').textContent = `${pick + 1}. ${STAGES[pick].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 0);
    btnNext.setAttribute('aria-disabled', pick === reached - 1);
    if (state === 'idle') {
        loadStage(pick); // the tree behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.stage]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, stage + 1);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (['running', 'paused', 'cleared'].includes(state)) { // a climb left before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = stage + 1;
    else if (state !== 'idle') pick = stage;
    state = 'idle';
    score = 0;
    lives = LIVES;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextStage();
    else if (screen === 'scores') goHome();
    // After a fall, the same bough again; from the top, the first.
    else startGame({ idle: pick, over: stage, won: 0 }[state]);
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
    // Keys still held from play when the climb ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

// Closing the page is leaving the climb: its score is kept. Should the browser
// bring the same page back, it is at the menu.
window.addEventListener('pagehide', () => { if (state !== 'idle') goHome(); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const keys = {};
const holds = new Map(); // fingers and mouse on the board: pointer id -> -1 or 1

/** -1, 0 or 1: the way he is being steered. */
function steering() {
    let dir = 0;
    if (keys.ArrowLeft || keys.a) dir--;
    if (keys.ArrowRight || keys.d) dir++;
    if (!dir && holds.size) dir = [...holds.values()].pop(); // the latest finger
    return dir;
}

function letGo() {
    for (const k of Object.keys(keys)) keys[k] = false;
    holds.clear();
}

const STEER_KEYS = ['ArrowLeft', 'ArrowRight', 'a', 'd'];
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
        if (state !== 'running' && !e.repeat) proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (STEER_KEYS.includes(key)) {
        e.preventDefault();
        if (picker.contains(e.target)) {
            if (!e.repeat) (key === 'ArrowLeft' || key === 'a' ? btnPrev : btnNext).click();
            return;
        }
        keys[key] = true;
        // Only from the menu: after a fall the key is often still held.
        if (screen === 'menu' && state === 'idle' && !e.repeat) proceed();
    }
});

document.addEventListener('keyup', (e) => { keys[keyName(e)] = false; });

function hold(e) {
    const box = canvas.getBoundingClientRect();
    holds.set(e.pointerId, e.clientX < box.left + box.width / 2 ? -1 : 1);
}
canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    hold(e);
});
canvas.addEventListener('pointermove', (e) => { if (holds.has(e.pointerId)) hold(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => holds.delete(e.pointerId));
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // a long hold is steering

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 140;
const MAX_VIEW = 800;

/**
 * Gives the board the largest size the window has room for. On a phone held
 * upright the touch buttons get a strip along the bottom; held sideways they sit
 * in the corners with the board between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    document.body.style.paddingBottom = bar && upright ? `${Math.ceil(bar.offsetHeight)}px` : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The hint below the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let width = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chrome = game.offsetHeight - boardWrap.offsetHeight;
        width = Math.max(MIN_VIEW, Math.floor(Math.min(width, roomW, ((roomH - chrome) * WIDTH) / HEIGHT)));
        game.style.setProperty('--view', `${width}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = Math.round((px * HEIGHT) / WIDTH);
    }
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

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(50, now - lastTime) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

seedRng(Date.now());
showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
