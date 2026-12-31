// Barrel Climb: figures, menus, input, fitting the screen and the main loop.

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

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${TOWERS.length}`);
    setText('lives', lives);
    setText('bonus', Math.round(bonus));
    setText('best', best);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached - 1;   // the tower chosen on the menu, from 0
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** What a card says: title, large line, text, main button, hint. */
function screenText(name) {
    const tower = TOWERS[level - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    case 'paused': return ['Paused', `${level}. ${tower.name}`, '', 'Resume', 'Press P or Space to go on'];
    case 'cleared': return [`${tower.name} climbed`, total, quote(tower), `On to ${TOWERS[level].name}`, ''];
    case 'over': return ['Game Over', total, `You reached tower ${level} of ${TOWERS.length}, ${tower.name}.`, 'Play Again', ''];
    case 'won': return ['Every trumpet has sounded!', total, quote(tower), 'Play Again', ''];
    default: return ['Barrel Climb', '',
        'Climb to the trumpet and warn the city (Ezekiel 33:3). The barrels of meal have broken loose: jump them!',
        'Start Game', 'Press Space to start'];
    }
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action, help] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-help').textContent = help;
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
    byId('pick-name').textContent = `${pick + 1}. ${TOWERS[pick].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 0);
    btnNext.setAttribute('aria-disabled', pick === reached - 1);
    if (state === 'idle') {
        enterTower(pick + 1); // the tower behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.tower]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    forgetHiddenGame();
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (unfinished()) { // a game left before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = level;
    else if (state !== 'idle') pick = level - 1;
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
    else if (state === 'cleared') nextTower();
    else if (screen === 'scores') goHome();
    // After a loss, the same tower again; after the last one, the first.
    else startGame({ idle: pick, over: level - 1, won: 0 }[state]);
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

const heldKeys = new Set();
const RUN_KEYS = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };
const CLIMB_KEYS = { ArrowUp: 1, w: 1, ArrowDown: -1, s: -1 };

function refreshKeys() {
    const sum = (map) => Math.sign(Object.keys(map).reduce((n, k) => n + (heldKeys.has(k) ? map[k] : 0), 0));
    movePlayer(sum(RUN_KEYS));
    climb(sum(CLIMB_KEYS));
}

function letGo() {
    heldKeys.clear();
    refreshKeys();
}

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
        if (e.repeat) return;
        if (state !== 'running') proceed();
        else if (key === ' ') jump();
    } else if (key === 'p' && !e.repeat) {
        togglePause();
    } else if (key in RUN_KEYS || key in CLIMB_KEYS) {
        if (overlay.classList.contains('visible')) {
            // Left and right choose a tower; up and down still scroll a long card.
            if (picker.contains(e.target) && !e.repeat && key in RUN_KEYS) (RUN_KEYS[key] < 0 ? btnPrev : btnNext).click();
        } else {
            e.preventDefault();
        }
        heldKeys.add(key);
        refreshKeys();
    }
});

document.addEventListener('keyup', (e) => {
    if (heldKeys.delete(keyName(e))) refreshKeys();
});

const unfinished = () => ['running', 'paused', 'cleared'].includes(state);

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        forgetHiddenGame();
        return;
    }
    leave();
    if (unfinished() || signing) noteHiddenGame(score, level);
});

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 160;
const MAX_VIEW = 1200;

/**
 * Gives the board the largest size the window has room for. On a phone held
 * upright the touch buttons get a strip along the bottom; held sideways they sit
 * on either side of it.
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
    // Sideways, the buttons need the same room on either side of the board.
    const groups = bar && !upright ? [...bar.querySelectorAll('.tc-group, .tc-pad')].map((g) => g.offsetWidth) : [];
    const sides = groups.length ? 2 * (Math.max(...groups) + 16) : 0;
    let width = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chrome = game.offsetHeight - boardWrap.offsetHeight;
        width = Math.max(MIN_VIEW, Math.floor(Math.min(width, roomW - sides, ((roomH - chrome) * CANVAS_W) / CANVAS_H)));
        game.style.setProperty('--view', `${width}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = Math.round((px * CANVAS_H) / CANVAS_W);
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
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) advance(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

setSeed(Date.now());
showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
