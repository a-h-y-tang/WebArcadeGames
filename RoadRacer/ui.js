// Abundance of Rain: the figures, the menus, the input and the frame loop.

const $ = (selector) => document.querySelector(selector);

const btnStart = $('#btn-start');
const btnPrev = $('#btn-prev');
const btnNext = $('#btn-next');
const nameInput = $('#name-input');

const SETTLE_MS = 500; // how long the card at the end of a run takes no answer

let screen = 'menu';    // the card that is up, or was last: menu, scores, paused or over
let picked = 1;         // the place chosen on the menu, from 1
let best = 0;           // the best score kept when this run began
let signing = false;    // the score of this run is in the top five, and may be given a name
let typing = false;     // a key has been pressed afresh in the name box
let settled = 0;        // the moment from which the card takes answers

/** Writes only what has changed: this runs at every step. */
function setText(selector, text) {
    const el = $(selector);
    if (el.textContent !== String(text)) el.textContent = text;
}

function say(text) { $('#live').textContent = text; }

function updateHud() {
    setText('#score', score);
    setText('#place', `${level}/${PLACES.length}`);
    setText('#best', Math.max(score, best));
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

/** A verse and where it is from, which is never split over two lines. */
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const MENU_VERSE = quote({ verse: 'there is a sound of abundance of rain.', ref: '1 Kings 18:41' });
const GOAL = 'After three years without rain, a storm is coming in from the sea. Run with Elijah from Carmel to Jezreel, and keep clear of everyone you overtake. The first knock ends the run.';

/** What each card says: its title, the line in large type, the text and the small print. */
function cardText(name) {
    const here = PLACES[level - 1];
    switch (name) {
    case 'scores':
        return { title: 'High scores', text: loadScores().length ? '' : 'No scores yet.' };
    case 'paused':
        return { title: 'Paused', line: `${level}. ${here.name}`, text: quote(here), action: 'Go on' };
    case 'over':
        return level === PLACES.length
            ? { title: 'You came to Jezreel', line: `${score} points`, text: quote(here), action: 'Play again' }
            : { title: 'The rain has caught you up', line: `${score} points`, text: `You came as far as ${here.name}, place ${level} of ${PLACES.length}.`, action: 'Play again' };
    default:
        return { title: 'Abundance of Rain', text: MENU_VERSE, small: GOAL, action: 'Start game' };
    }
}

/** `row` is where the run that has just ended stands in the top five, or -1. */
function showScreen(name, row = -1) {
    screen = name;
    const { title, line = '', text = '', small = '', action = '' } = cardText(name);
    $('#overlay-title').textContent = title;
    $('#overlay-score').textContent = line;
    $('#overlay-sub').textContent = text;
    $('#overlay-goal').textContent = small;
    btnStart.textContent = action;
    btnStart.hidden = !action;
    $('#btn-scores').hidden = name !== 'menu';
    $('#btn-home').hidden = name === 'menu';
    $('#picker').hidden = name !== 'menu' || loadReached() < 2;
    if (name === 'menu') choose(picked);

    signing = row >= 0;
    typing = false;
    $('#name-form').hidden = !signing;
    nameInput.value = signing ? lastName() : '';
    showScores(name === 'scores' || (name === 'over' && !signing));

    settled = name === 'over' ? performance.now() + SETTLE_MS : 0;
    best = loadBest();
    updateHud();
    $('#game').inert = true;
    $('#overlay').hidden = false;
    $('#overlay').scrollTop = 0;
    // On a phone the name box would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : $('#btn-home')).focus();
}

function hideOverlay() {
    best = loadBest();
    updateHud();
    document.activeElement?.blur(); // at once, or a quick Space would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
}

function showScores(visible, mine = -1) {
    const list = visible ? loadScores() : [];
    $('#scores').hidden = !list.length;
    $('#scores tbody').replaceChildren(...list.map((s, i) => {
        const tr = document.createElement('tr');
        tr.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.place]) tr.insertCell().textContent = text;
        return tr;
    }));
}

/** Chooses the place to start from, and shows its road behind the menu. */
function choose(n) {
    const reached = loadReached();
    picked = clamp(n, 1, reached);
    $('#pick-name').textContent = `${picked}. ${PLACES[picked - 1].name}`;
    // Not `disabled`: that would drop the focus.
    btnPrev.setAttribute('aria-disabled', picked === 1);
    btnNext.setAttribute('aria-disabled', picked === reached);
    layRoad(picked);
    updateHud();
}

// ---------------------------------------------------------------------------
// Going from one card to another
// ---------------------------------------------------------------------------

const tooSoon = () => performance.now() < settled;
let early = false; // the last press began too soon, so letting go of it does not count either
const settling = () => early || tooSoon();
for (const type of ['keydown', 'pointerdown']) {
    document.addEventListener(type, (e) => { if (!e.repeat) early = tooSoon(); }, true);
}

/** Gives the run the name in the box. Returns its row in the top five. */
function sign() {
    signing = false;
    const name = cleanName(nameInput.value);
    if (nameInput.value.trim()) store.set(NAME_KEY, name);
    return record(name);
}

/** The main button of the card that is up. */
function proceed() {
    if (state === 'running' || settling()) return;
    if (state === 'paused') return resumeGame();
    if (signing) sign();
    if (screen === 'scores') return goHome();
    startGame(screen === 'over' ? startedAt : picked);
}

function goHome() {
    if (settling()) return;
    if (signing) sign();
    if (state !== 'idle') picked = startedAt;
    state = 'idle';
    showScreen('menu');
}

btnStart.addEventListener('click', proceed);
$('#btn-home').addEventListener('click', goHome);
$('#btn-scores').addEventListener('click', () => showScreen('scores'));
$('#btn-pause').addEventListener('click', pauseGame);
// A browser sends no click for a second finger while the first is down, steering.
$('#btn-pause').addEventListener('pointerdown', (e) => { if (!e.isPrimary) pauseGame(); });
btnPrev.addEventListener('click', () => choose(picked - 1));
btnNext.addEventListener('click', () => choose(picked + 1));

$('#name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    const row = sign();
    $('#name-form').hidden = true;
    showScores(true, row);
    best = loadBest();
    updateHud();
    btnStart.focus();
});

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from the road when the run ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const STEERING = { ArrowLeft: 'left', ArrowRight: 'right', a: 'left', d: 'right' };
const GO = new Set([' ', 'Enter', 'ArrowUp', 'w']);
const held = new Set(); // two keys can mean the same side, so each is counted
let pointer = null;     // the id of the finger or mouse that steers, if one does

/** The name of a key, small letters for large. An autofill sends events without any. */
const keyName = ({ key = '' }) => (key.length === 1 ? key.toLowerCase() : key);

function readHeld() {
    keys.left = [...held].some((k) => STEERING[k] === 'left');
    keys.right = [...held].some((k) => STEERING[k] === 'right');
}

function letGo() {
    held.clear();
    readHeld();
    pointer = null;
    steer = null;
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.target === nameInput) return;
    const key = keyName(e);
    if (STEERING[key]) {
        e.preventDefault();
        held.add(key);
        readHeld();
        if (state === 'idle' && screen === 'menu') choose(picked + (STEERING[key] === 'left' ? -1 : 1));
    } else if (GO.has(key)) {
        // A button answers to these two itself, but not to a key still held from before.
        const own = (key === ' ' || key === 'Enter') && e.target.closest('button');
        if (!own || e.repeat) e.preventDefault();
        if (!own && !e.repeat) proceed();
    } else if ((key === 'p' || key === 'Escape') && !e.repeat) {
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        else if (key === 'Escape') goHome();
    } else if (key === 'ArrowDown') {
        e.preventDefault(); // it would scroll the page
    }
});

document.addEventListener('keyup', (e) => {
    if (e.key === 'Meta') held.clear(); // a Mac does not tell of keys let go while it is down
    else held.delete(keyName(e));
    readHeld();
});

/** Where on the board a point of the page is. */
function boardX(clientX) {
    const r = canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * WIDTH;
}

canvas.addEventListener('pointerdown', (e) => {
    if (pointer !== null || state !== 'running' || e.button > 0) return;
    pointer = e.pointerId;
    steer = boardX(e.clientX);
    // So that it is still followed past the edge of the board, and let go there too.
    try { canvas.setPointerCapture(pointer); } catch (_) { /* it is already gone */ }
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

function lookAway() {
    letGo();
    pauseGame();
}
window.addEventListener('blur', lookAway);
window.addEventListener('pagehide', () => {
    lookAway();
    if (signing && nameInput.value.trim()) sign();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });

// ---------------------------------------------------------------------------
// The frame loop
// ---------------------------------------------------------------------------

const STEP = 1000 / 120;  // the run goes on in parts of this size, the same on any screen
const MAX_FRAME = 50;     // a slow frame counts for no more than this
let lastFrame = 0;
let owed = 0;             // time that has gone by and not yet been played

function frame(now) {
    requestAnimationFrame(frame);
    owed = state === 'running' ? owed + clamp(now - lastFrame, 0, MAX_FRAME) : 0;
    lastFrame = now;
    for (; owed >= STEP; owed -= STEP) step(STEP);
    draw();
}

recordOldBest();
showScreen('menu');
requestAnimationFrame(frame);
