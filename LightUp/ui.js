// Light Up: the figures, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const play = byId('play');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnEnd = byId('btn-end');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const HOLD_MS = 420;   // a finger held this long sets a mark

let marker = null;     // the keyboard's square, once keys are used
let press = null;      // the finger or mouse that is down: { id, square, timer }
let note = '';         // what a hint had to say, until the next move
let pointedAt = null;  // the square it spoke of
let screen = 'menu';
let pick = 1;          // the room chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

function statusText() {
    if (note) return note;
    if (anyClash()) return 'Two lamps shine on each other.';
    if (anyStone('over')) return 'A numbered stone has too many lamps.';
    if (!darkCount() && anyStone('short')) return 'Every square is lit, but a numbered stone has too few lamps.';
    return onTouch()
        ? 'Tap to set a lamp. Tap and hold to mark a square ✗, where no lamp can go.'
        : 'Light every square. Each number counts the lamps beside it.';
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

let drawing = 0;
function redraw() {
    if (!drawing) drawing = requestAnimationFrame(() => { drawing = 0; draw(marker, pointedAt); });
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('score').textContent = score;
    byId('level').textContent = `${room}/${ROOMS.length}`;
    byId('lamps').textContent = lamps.size;
    byId('dark').textContent = darkCount();
    byId('best').textContent = Math.max(score, best);
    // Written only when it changes, or a screen reader would say it at every move.
    if (byId('status').textContent !== statusText()) byId('status').textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    redraw();
}

/** Gives the canvas as many pixels as the screen has under it. */
function sharpen() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.max(1, Math.round(canvas.clientWidth * ratio));
    if (canvas.width === pixels) return;
    canvas.width = pixels;
    canvas.height = pixels;
    draw(marker, pointedAt); // now, as changing the size has wiped it
}

// Counting device pixels also notices when only their ratio changes, as when the
// window moves to another monitor. Browsers that cannot do that watch the size alone.
const sizes = new ResizeObserver(sharpen);
try { sizes.observe(canvas, { box: 'device-pixel-content-box' }); } catch (_) { sizes.observe(canvas); }

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const MENU_VERSE = {
    verse: 'Neither do men light a candle, and put it under a bushel, but on a candlestick; and it giveth light unto all that are in the house.',
    ref: 'Matthew 5:15',
};
const GOAL = 'Set lamps to light every square. Light runs along rows and columns until a stone stops it. No lamp may shine on another, and a numbered stone needs that many lamps beside it.';

function paidText() {
    const { light, care, hints: cost } = earned;
    return `${light} for the light, ${care} for care${cost ? `, less ${cost} for hints` : ''}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = ROOMS[room - 1];
    const points = `${score} points`;
    switch (name) {
    case 'cleared': return [`${here.name} is full of light`, points, quote(here), paidText(), `On to ${ROOMS[room].name}`];
    case 'over': return won
        ? ['The Lamb is the light thereof', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, room ${room} of ${ROOMS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Light Up', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
    }
}

function showScreen(name) {
    screen = name;
    heldOver = true;
    dropPress();
    readBest();
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnNew.hidden = !(menu && underway);
    btnEnd.hidden = !(menu && underway && score > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || reached < 2;
    if (menu) showPick();

    signing = name === 'over' && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // The lit room is seen for a moment before the card covers it.
    overlay.classList.toggle('late', name === 'cleared' || (name === 'over' && won));
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    play.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !onTouch()) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function hideOverlay() {
    readBest(); // a journey left behind may have just been added
    overlay.classList.remove('visible');
    play.inert = false;
    clearNote();
    marker = null; // the room may be a smaller one now
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const paid = loadBests()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${ROOMS[pick - 1].name}`;
    byId('pick-best').textContent = paid === null ? 'not yet lit' : `best ${paid}`;
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.room]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, room);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'cleared') loadRoom(room + 1); // as it was saved
    if (!underway) score = 0;
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney() {
    keepUnsignedScore();
    if (underway) signScore(store.get(NAME_KEY)); // the journey left behind
    startJourney(pick);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') nextRoom();
    else if (screen === 'menu' && underway) resumeJourney();
    else {
        if (screen === 'over') pick = 1;
        newJourney();
    }
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', newJourney);
btnEnd.addEventListener('click', endJourney);
btnHome.addEventListener('click', goHome);
btnScores.addEventListener('click', () => showScreen('scores'));
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

window.addEventListener('pagehide', keepUnsignedScore);

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const rowColumn = (i) => `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`;

function clearNote() {
    note = '';
    pointedAt = null;
}

/** Makes a move. If it changes the board, what a hint said no longer holds. */
function use(move, square) {
    if (move(square)) clearNote();
    refresh();
}

function hintText({ kind, lamp, from }) {
    if (kind === 'wrong') return 'Something was not right, and has been taken away.';
    const why = {
        stone: () => `the ringed ${map.stones[from]} (${rowColumn(from).toLowerCase()}) needs a lamp on every square it has left.`,
        only: () => (from === lamp ? 'no other lamp could light this square.' : `only a lamp here can light the ringed square (${rowColumn(from).toLowerCase()}).`),
        suppose: () => 'without a lamp here, the rest could not come right.',
    }[kind]();
    return `${rowColumn(lamp)}: ${why}`;
}

function hint() {
    clearNote();
    const found = giveHint();
    if (found && state === 'playing') {
        note = hintText(found);
        if (found.kind !== 'wrong') pointedAt = found.from;
    }
    refresh();
}

const TOOLS = {
    'btn-undo': () => use(undo),
    'btn-restart': () => use(restartRoom),
    'btn-hint': hint,
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) {
    byId(id).addEventListener('click', (e) => {
        run();
        if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true }); // Space sets lamps again
    });
}

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/** The square under a pointer, or -1. */
function squareAt(e) {
    const box = canvas.getBoundingClientRect();
    const c = Math.floor(((e.clientX - box.left) / box.width) * size);
    const r = Math.floor(((e.clientY - box.top) / box.height) * size);
    return r >= 0 && c >= 0 && r < size && c < size ? r * size + c : -1;
}

function dropPress() {
    if (press) clearTimeout(press.timer);
    press = null;
}

canvas.addEventListener('pointerdown', (e) => {
    const square = squareAt(e);
    if (square < 0 || state !== 'playing') return;
    if (press) { // a second finger: neither of them means a square
        press.square = -1;
        clearTimeout(press.timer);
        return;
    }
    marker = null;
    redraw();
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return use(toggleMark, square);
    if (e.button !== 0) return;
    press = { id: e.pointerId, square, timer: 0 };
    if (e.pointerType !== 'mouse') {
        press.timer = setTimeout(() => {
            press.square = -1; // letting go does nothing more
            use(toggleMark, square);
        }, HOLD_MS);
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the pointer has already gone */ }
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id || squareAt(e) === press.square) return;
    press.square = -1;
    clearTimeout(press.timer);
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { square } = press;
    dropPress();
    if (square >= 0 && square === squareAt(e)) use(toggleLamp, square);
});

for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => { if (press && e.pointerId === press.id) dropPress(); });
}
// A finger on a tool is a second finger too.
document.querySelector('.tools').addEventListener('pointerdown', dropPress);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const LETTERS = { u: 'btn-undo', r: 'btn-restart', h: 'btn-hint', m: 'btn-menu', Escape: 'btn-menu' };

function describe(i) {
    let what;
    if (!isFloor(i)) what = map.stones[i] < 0 ? 'plain stone' : `stone ${map.stones[i]}, has ${lampsBeside(i)}`;
    else if (lamps.has(i)) what = clashes(i) ? 'lamp, shining on another' : 'lamp';
    else what = (isLit(i) ? 'lit' : 'dark') + (marks.has(i) ? ', marked' : '');
    byId('live').textContent = `${rowColumn(i)}: ${what}`;
}

/** Moves the keyboard's square. The first key only shows where it is. */
function moveMarker([dr, dc]) {
    if (marker === null) {
        marker = 0;
        return;
    }
    const from = marker;
    const [r, c] = [Math.floor(from / size) + dr, (from % size) + dc];
    marker = r < 0 || c < 0 || r >= size || c >= size ? from : r * size + c;
}

/** Sets a lamp or a mark on the keyboard's square, which the first press only shows. */
function pressMarker(toggle) {
    if (marker === null) marker = 0;
    else use(toggle, marker);
}

document.addEventListener('keydown', (e) => {
    if (e.target === nameInput || press) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (state === 'cleared' && plain && key === 'n' && !e.repeat) return nextRoom();
    if (state !== 'playing') return;

    if (!plain) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else if (LETTERS[key]) {
        if (!e.repeat) TOOLS[LETTERS[key]]();
    } else if (ARROWS[key]) {
        moveMarker(ARROWS[key]);
    } else if (key === 'x' || ((key === ' ' || key === 'Enter') && !(e.target instanceof HTMLButtonElement))) {
        if (!e.repeat) pressMarker(key === 'x' ? toggleMark : toggleLamp);
    } else return;
    e.preventDefault();
    if (state !== 'playing') return;
    if (marker !== null) describe(marker);
    redraw();
});

// A key still held from play must do nothing to the screen that follows, and the
// card cannot be pressed until it shows (see .late in style.css).
overlay.addEventListener('keydown', (e) => {
    if (!e.repeat) heldOver = false;
    const presses = e.key === 'Enter' || e.key === ' ';
    const hidden = getComputedStyle(overlay).pointerEvents === 'none';
    if ((e.repeat && (heldOver || presses)) || (presses && hidden)) e.preventDefault();
});

// ---------------------------------------------------------------------------

loadRoom(1);
restoreJourney();
showScreen('menu');
refresh();
