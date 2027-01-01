// Shepherd's Sling: HUD, menus, input, fitting the screen and the main loop.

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
    setText('level', `${level}/${FOLDS.length}`);
    setText('lives', lives);
    setText('best', best);
    setText('left', beastsLeft());
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the fold chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const TITLE_VERSE = '“He chose David also his servant, and took him from the sheepfolds.” Psalm 78:70';
const GOAL = 'Ride the basket to a beast’s height and sling a stone at its balloon before it reaches the fold. Keep clear of the rocks. Hit the boulder to drop it on every beast below.';

/** Why the last life went. */
const LAST = { rock: 'A rock found the basket', fold: 'A beast reached the fold' };

function screenText(name) {
    const here = fold();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', best ? `Best ${best}` : '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return ['The flock is safe', total, quote(here), `On to ${FOLDS[level].name}`];
    case 'over': return ['Game Over', total, `${LAST[hurtBy] || 'Your watch ended'} at ${here.name}, fold ${level} of ${FOLDS.length}.`, 'Try Again'];
    case 'won': return ['From the sheepfolds to Hebron!', total, quote(here), 'Play Again'];
    default: return ["Shepherd's Sling", '', TITLE_VERSE, 'Start Game'];
    }
}

/** What the last fold paid, and what the next one brings. */
function clearedNote() {
    const news = FOLDS[level]; // the next: level counts from 1
    const first = (key) => news[key] > 0 && !FOLDS.slice(0, level).some((f) => f[key] > 0);
    return [
        `${FOLD_POINTS} for keeping the fold${unhurt ? `, and ${UNHURT_POINTS} more for losing no life` : ''}.`,
        level % EXTRA_LIFE_EVERY === 0 ? 'You have a life more.' : '',
        first('bears') ? 'Next come bears. A bear has two balloons.' : '',
        first('lions') ? 'Next come lions. A lion is quick, and worth 200.' : '',
        first('sway') ? 'There is wind ahead: beasts will sway up and down.' : '',
    ].filter(Boolean).join(' ');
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
    byId('pick-name').textContent = `${pick}. ${FOLDS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadFold(pick); // the fold behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.fold]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    forgetPending();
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
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    won = false;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextFold();
    else if (screen === 'scores') goHome();
    // Lost, the same fold again; from Hebron, back to the first.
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

const MOVES = { ArrowUp: 'up', ArrowDown: 'down', w: 'up', s: 'down' };
const SLINGS = [' ', 'Enter'];
const held = new Set(); // keys, and 'pointer' for a mouse or finger. Two can mean the same thing.

/** Works out what is asked for from what is held. */
function readHeld() {
    keys.up = [...held].some((k) => MOVES[k] === 'up');
    keys.down = [...held].some((k) => MOVES[k] === 'down');
    keys.sling = held.has('pointer') || SLINGS.some((k) => held.has(k));
}

function letGo() {
    held.clear();
    aim = null;
    readHeld();
}

function hold(what) {
    held.add(what);
    readHeld();
}

function release(what) {
    held.delete(what);
    readHeld();
}

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (state === 'playing' && SLINGS.includes(key)) {
        e.preventDefault();
        if (e.repeat) return; // held from before, or already slinging
        hold(key);
        sling(); // now, in case the key is up again before the next step
    } else if (SLINGS.includes(key)) {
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
        if (state === 'playing') e.preventDefault(); // on a card they may scroll it
        hold(key);
    } else if (screen === 'menu' && !e.repeat) {
        if (key === 'ArrowLeft') btnPrev.click();
        if (key === 'ArrowRight') btnNext.click();
    }
});

document.addEventListener('keyup', (e) => release(keyName(e)));

// On the board itself, a mouse leads the basket and its button slings. A finger leads
// it while it is down, and slings too unless there is a Sling button for that.
let leader = null; // the pointerId of the finger leading

function lead(e) {
    const r = canvas.getBoundingClientRect();
    if (state === 'playing') aim = ((e.clientY - r.top) / r.height) * VIEW_H;
}

const isMouse = (e) => e.pointerType === 'mouse';

canvas.addEventListener('pointerdown', (e) => {
    if (!isMouse(e)) {
        if (leader !== null) return;
        leader = e.pointerId;
    }
    lead(e);
    if (isMouse(e) ? e.button !== 0 : root.classList.contains('tc-touch')) return;
    hold('pointer');
    sling();
});
canvas.addEventListener('pointermove', (e) => {
    if (isMouse(e) || e.pointerId === leader) lead(e);
});
const lift = (e) => {
    if (!isMouse(e)) {
        if (e.pointerId !== leader) return;
        leader = null;
        aim = null;
    }
    release('pointer');
};
window.addEventListener('pointerup', lift);
window.addEventListener('pointercancel', lift);

function leave() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
    const unsaved = signing || state === 'paused' || state === 'cleared';
    if (document.hidden && unsaved && score > 0) notePending(score, level);
    else forgetPending();
});

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 140;
const BAR_FONT = 16;         // the touch buttons are sized by it
const ROOMY_H = 440;         // in a shorter window than this they shrink
const MAX_BOARD_W = 1100;

/**
 * Gives the board the largest size the window has room for. On a phone held upright
 * the touch buttons get a strip along the bottom; held sideways the board goes
 * between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    const pad = { bottom: 0, left: 0, right: 0 };
    if (bar) bar.style.fontSize = `${upright ? clamp((BAR_FONT * window.innerHeight) / ROOMY_H, 11, BAR_FONT) : BAR_FONT}px`;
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
    let width = MAX_BOARD_W;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        width = Math.max(MIN_BOARD_W, Math.floor(Math.min(width, roomW, (free * VIEW_W) / VIEW_H)));
        game.style.setProperty('--view', `${width}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const size = [Math.round(width * ratio), Math.round((width * ratio * VIEW_H) / VIEW_W)];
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
