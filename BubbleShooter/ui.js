// Clusters of Eshcol: figures, cards, input, fitting the screen and the main loop.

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
    byId('level').textContent = `${place}/${PLACES.length}`;
    byId('lives').textContent = lives;
    byId('sag').textContent = here().sagEvery - misses;
    byId('sag').classList.toggle('soon', here().sagEvery - misses === 1);
    byId('best').textContent = best;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the place chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored. The card takes
// about as long to appear (see .late in style.css), so the last fruit is seen to fall.
const SETTLE_MS = 700;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const STOPPED = ['cleared', 'spilled', 'lost', 'won']; // cards that play brings up itself

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
/** A place's name as it reads inside a sentence. */
const inText = ({ name }) => name.replace(/^The /, 'the ');
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const GOAL = 'Twelve men went to see the land and brought home its fruit. Toss fruit up to the vine: three alike come down, and so does all that hung from them. Miss too often and the branch sags; keep the fruit above the line.';

/** What a card says: its title, its large line, its text and its main button. */
function screenText(name) {
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${place}. ${here().name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return [`${here().name}: picked bare`, total, quote(here()), `On to ${inText(PLACES[place])}`];
    case 'spilled': return ['The branch hangs too low', `${count(lives, 'try', 'tries')} left`, 'Fruit came down past the line. Keep it above, and pick from high up when you can.', 'Try Again'];
    case 'lost': return ['Game Over', total, `You came as far as ${inText(here())}, place ${place} of ${PLACES.length}.`, 'Try Again'];
    case 'won': return ['Home with the fruit!', total, quote(HOME), 'Play Again'];
    default: return ['Clusters of Eshcol', '', quote(PLACES[0]), 'Start Game'];
    }
}

/** What the last place paid, under its card. */
function clearedNote() {
    const bonus = tossBonus ? `, ${tossBonus} for ${count(tossBonus / TOSS_POINTS, 'toss', 'tosses')} under ${here().par}` : '';
    const life = place % EXTRA_LIFE_EVERY === 0 ? ' You have a try more.' : '';
    return `${CLEAR_POINTS} for the bare vine${bonus}.${life}`;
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

    const late = STOPPED.includes(name);
    if (late) shownAt = performance.now();
    overlay.classList.toggle('late', late);
    const ended = name === 'lost' || name === 'won';
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    letGo();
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
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    loadPlace(pick); // the vine behind the menu
    updateHud();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        if (i === mine) row.className = 'mine';
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, place);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    const ended = state === 'lost' || state === 'won';
    if (state !== 'idle' && !ended) { // a game left before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = place + 1;
    else if (state !== 'idle') pick = place;
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    showScreen('menu');
}

/** The main button of whichever card is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextPlace();
    else if (state === 'spilled') retryPlace();
    else if (state === 'lost') startGame(place);
    else if (state === 'won') startGame(1);
    else if (screen === 'scores') goHome();
    else startGame(pick);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });
byId('btn-pause').addEventListener('click', (e) => {
    e.currentTarget.blur(); // it would keep Space to itself behind the card
    pauseGame();
});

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
// Mouse and touch
// ---------------------------------------------------------------------------

function boardPoint(e) {
    const box = canvas.getBoundingClientRect();
    return { x: ((e.clientX - box.left) * W) / box.width, y: ((e.clientY - box.top) * H) / box.height };
}

const playing = () => state === 'ready' || state === 'firing';
/** Too low to toss from: just above the fruit in hand, down to the foot of the board. */
const isLow = (p) => p.y > SHOOTER_Y - R - 6;
const atBasket = (p) => isLow(p) && p.x > SHOOTER_X - 55 && p.x < SHOOTER_X + 100;

function aimAt(p) {
    if (playing() && !isLow(p)) aim(Math.atan2(p.y - SHOOTER_Y, p.x - SHOOTER_X));
}

let press = null; // the finger or button now down on the board: { id, basket }

canvas.addEventListener('pointerdown', (e) => {
    if (press || e.button !== 0 || !playing()) return;
    const p = boardPoint(e);
    press = { id: e.pointerId, basket: atBasket(p) };
    canvas.setPointerCapture(e.pointerId);
    aimAt(p);
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || press.id === e.pointerId) aimAt(boardPoint(e));
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return;
    const { basket } = press;
    press = null;
    const p = boardPoint(e);
    if (!isLow(p)) {
        aimAt(p);
        fire();
    } else if (basket && atBasket(p)) {
        swapFruit();
    } // else pulled back down: no toss
});

canvas.addEventListener('pointercancel', () => { press = null; });

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

const TURNS = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };
const held = []; // arrows now down, the latest last

function letGo() {
    held.length = 0;
    turning = 0;
    press = null;
}

function turn() {
    turning = held.length ? TURNS[held[held.length - 1]] : 0;
    turnTime = 0;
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
        if (playing()) fire();
        else proceed();
    } else if (key === 'p' || key === 'Escape') {
        if (e.repeat) return;
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (TURNS[key]) {
        if (!playing() && screen !== 'menu') return;
        e.preventDefault();
        if (e.repeat) return;
        if (playing()) {
            aim(shooter.angle + TURNS[key] * NUDGE);
            held.push(key);
            turn();
        } else if (!picker.hidden) {
            (TURNS[key] < 0 ? btnPrev : btnNext).click();
        }
    } else if ((key === 'ArrowDown' || key === 's') && playing()) {
        e.preventDefault();
        if (!e.repeat) swapFruit();
    }
});

document.addEventListener('keyup', (e) => {
    const at = held.indexOf(keyName(e));
    if (at < 0) return;
    held.splice(at, 1);
    turn();
});

window.addEventListener('blur', letGo);

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_BOARD_W = 160;
const MAX_BOARD_W = 640;

/** Gives the board the largest size the window has room for. */
function fitBoard() {
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The hint below the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let width = MAX_BOARD_W;
    for (let pass = 0; pass < 4; pass++) {
        const free = roomH - (game.offsetHeight - boardWrap.offsetHeight);
        width = Math.max(MIN_BOARD_W, Math.floor(Math.min(width, roomW, (free * W) / H)));
        game.style.setProperty('--view', `${width}px`);
        game.style.setProperty('--view-h', `${Math.floor((width * H) / W)}px`);
    }
    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round((canvas.width * H) / W);
}

// The touch hint appears, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and fit again when it changes.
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
