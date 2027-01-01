// Stork in the Heaven: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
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
const banner = byId('banner');

/** Writes only what has changed: this runs every step. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

/** A figure against the most she may land with. Rounded so that what is too much never looks allowed. */
function setFigure(id, value, most, unit, scale) {
    const good = value <= most;
    const shown = good ? Math.floor(value * scale + 1e-9) : Math.ceil(value * scale - 1e-9);
    setText(id, `${shown}${unit} ${good ? '✓' : '✕'}`);
    byId(id).classList.toggle('bad', !good);
}

const DEGREES = 180 / Math.PI;

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${PLACES.length}`);
    setText('tries', tries);
    setText('best', Math.max(best, score));
    const strength = Math.ceil((stork.strength / STRENGTH) * 100);
    setText('strength', `${strength}%`);
    byId('strength').classList.toggle('bad', strength <= 20);
    setFigure('down', Math.max(0, stork.vy), MAX_DOWN, '', 1000);
    setFigure('across', Math.abs(stork.vx), MAX_ACROSS, '', 1000);
    setFigure('lean', Math.abs(stork.angle), MAX_LEAN, '°', DEGREES);
    updateBanner();
}

/** Tells a screen reader what has happened, each part a sentence. */
function say(...parts) {
    byId('live').textContent = parts.map((part) => (/[.!?]$/.test(part) ? part : `${part}.`)).join(' ');
}

/** The word over the sky before a flight and after it. */
function updateBanner() {
    const text = {
        ready: 'Ready',
        fly: hold > 0 ? 'Ready' : '',
        home: landing ? `Home! +${landing.points}` : '',
        tumble: MISHAPS[mishap],
    }[phase];
    const shown = state === 'playing' ? text : '';
    setText('banner', shown);
    banner.hidden = !shown;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the place chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const GOAL = 'Bring the stork down on a nest. Beating her wings lifts her and pushes her the way she leans, but it uses her strength. When Down, Across and Lean all show ✓, she is slow and upright enough to land.';

function screenText(name) {
    const here = place();
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`Home at ${here.name}`, total, quote(here), `On to ${PLACES[level].name}`];
    case 'over': return ['Game Over', total, `You reached ${here.name}, place ${level} of ${PLACES.length}.`, 'Try Again'];
    case 'won': return ['Home in the fir trees!', total, quote(here), 'Play Again'];
    default: return ['Stork in the Heaven', '', '', 'Start Game'];
    }
}

/** What the last landing was worth, part by part. */
function landingText() {
    const { place: base, strength, gentle, worth, points } = landing;
    const sum = `${base} for the place, ${strength} for strength left, ${gentle} for a soft landing`;
    return `${sum}${worth > 1 ? `, all × ${worth}` : ''}: ${points} points.`;
}

/** The line under the verse: how to play, how a landing went, or the old record. */
function goalText(name) {
    switch (name) {
    case 'menu': return GOAL;
    case 'scores': return oldBest ? `Your best in the first version of this game: ${oldBest}` : '';
    case 'cleared': return landingText();
    case 'won': return `${landingText()} And ${tries * TRY_POINTS} for the tries you had left.`;
    default: return '';
    }
}

/** The small print: what the next place brings, or how to begin. Once there are places to pick, showPick() writes the menu's. */
function helpText(name) {
    if (name === 'cleared') return PLACES[level].note;
    return name === 'menu' ? 'Press Space to start' : '';
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = goalText(name);
    byId('overlay-help').textContent = helpText(name);
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    byId('overlay-verse').hidden = name !== 'menu';
    updateBanner();
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    held.clear();
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    say(...[title, line, sub].filter(Boolean));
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
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('overlay-sub').textContent = reached > 1 ? quote(PLACES[pick - 1]) : '';
    if (reached > 1) byId('overlay-help').textContent = PLACES[pick - 1].note;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        openPlace(pick, false); // the place behind the menu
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
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const rank = addScore(name, score, level);
    best = loadBest();
    return rank;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** Keeps what a game was worth before it is put away, finished or not. */
function leaveGame() {
    keepUnsignedScore();
    if (['playing', 'paused', 'cleared'].includes(state)) {
        signScore(store.get(NAME_KEY));
    }
}

function goHome() {
    leaveGame();
    if (state !== 'idle') pick = phase === 'home' ? level + 1 : level;
    state = 'idle';
    score = 0;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextPlace();
    else if (screen === 'scores') goHome();
    // After a loss, the same place again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

/** A new game from this place. Not in flight: R is too near the keys she is flown with. */
function restart() {
    if (state === 'idle' || state === 'playing' || settling()) return;
    leaveGame();
    startGame(level);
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

/** What each key asks of her while it is held. */
const FLYING = {
    ArrowUp: 'beat', w: 'beat', ' ': 'beat',
    ArrowLeft: 'left', a: 'left',
    ArrowRight: 'right', d: 'right',
};
const PRESSES = [' ', 'Enter'];
const held = new Set(); // the keys that are down

const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

function readInput() {
    const asked = new Set([...held].map((key) => FLYING[key]));
    stork.beating = phase === 'fly' && hold <= 0 && asked.has('beat');
    leaning = asked.has('right') - asked.has('left');
}

/** On the menu the keys that lean her pick a place, and the one that beats starts. */
function menuKey(what) {
    if (what === 'beat') startGame(pick);
    else if (!picker.hidden) (what === 'left' ? btnPrev : btnNext).click();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (state === 'playing' && FLYING[key]) {
        e.preventDefault();
        held.add(key);
    } else if (PRESSES.includes(key)) {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (!e.repeat && state !== 'playing') proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (key === 'r' && !e.repeat) {
        restart();
    } else if (FLYING[key] && screen === 'menu' && state === 'idle') {
        e.preventDefault();
        if (!e.repeat) menuKey(FLYING[key]);
    }
});

document.addEventListener('keyup', (e) => held.delete(keyName(e)));

function letGo() {
    held.clear();
    pauseGame();
}

window.addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_WIDTH = 220;
const MAX_WIDTH = 1200;
const SHAPE = WIDTH / HEIGHT;

/**
 * Gives the sky the largest size the window has room for, always the same shape. On a
 * phone held upright the touch buttons get a strip along the bottom; held sideways
 * the sky goes between them.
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
    // The hint below the sky wraps differently at different widths, so its height
    // depends on the answer: settle in a few passes, only ever shrinking.
    let size = MAX_WIDTH;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        size = Math.max(MIN_WIDTH, Math.floor(Math.min(size, roomW, free * SHAPE)));
        game.style.setProperty('--view', `${size}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels) {
        canvas.width = pixels;
        canvas.height = Math.round(pixels / SHAPE);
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
    const dt = lastTime ? Math.min(100, now - lastTime) : 0;
    lastTime = now;
    if (autoStep) {
        readInput();
        step(dt);
    }
    maybeFit();
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
