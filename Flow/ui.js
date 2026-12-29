// Streams in the Desert: the figures, the menus, and what the player does.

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

let marker = null;     // the keyboard's square { r, c }, once keys are used
let pointer = null;    // the finger or mouse that is drawing: { id, x, y }
let note = '';         // said below the board until the next stroke
let screen = 'menu';
let pick = 1;          // the place chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

function statusText() {
    if (note) return note;
    const dry = size * size - filledCount();
    if (!dragging && allJoined() && dry) {
        return `Every pair is joined, but ${dry} square${dry === 1 ? ' is' : 's are'} still dry.`;
    }
    return 'Join each pair of springs, and water every square.';
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

let drawing = 0;
function redraw() {
    if (!drawing) drawing = requestAnimationFrame(() => { drawing = 0; draw(marker); });
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('score').textContent = score;
    byId('level').textContent = `${place}/${PLACES.length}`;
    byId('moves').textContent = moves;
    byId('pipe').textContent = `${pipePercent()}%`;
    byId('best').textContent = Math.max(score, best);
    // Written only when it changes, or a screen reader would say it at every square.
    if (byId('status').textContent !== statusText()) byId('status').textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    redraw();
}

new ResizeObserver(() => {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.max(1, Math.round(canvas.clientWidth * ratio));
    if (canvas.width === pixels) return;
    canvas.width = pixels;
    canvas.height = pixels;
    draw(marker); // now, as changing the size has wiped it
}).observe(canvas);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const MENU_VERSE = { verse: 'The desert shall rejoice, and blossom as the rose.', ref: 'Isaiah 35:1' };
const GOAL = 'Draw a stream from each spring to the other of its colour. Streams never cross, and every square must be watered.';

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = PLACES[place - 1];
    switch (name) {
    case 'cleared': return [`${here.name} is watered`, `${score} points`, quote(here), paidText(), `On to ${PLACES[place].name}`];
    case 'over': return won
        ? ['The desert blossoms!', `${score} points`, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', `${score} points`, `You came as far as ${here.name}, place ${place} of ${PLACES.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Streams in the Desert', underway ? `${here.name}, ${score} points so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
    }
}

const paidText = () => `${earned.squares} for the squares you watered, ${earned.care} for care. Strokes: ${moves}.`;

function showScreen(name) {
    screen = name;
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

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    play.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !document.documentElement.classList.contains('tc-touch')) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function hideOverlay() {
    readBest(); // a journey left behind may have just been added
    overlay.classList.remove('visible');
    play.inert = false;
    note = '';
    pointer = null;
    marker = null; // the board may be a smaller one now
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const fewest = loadFewest(pick);
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('pick-best').textContent = fewest ? `fewest strokes ${fewest}` : pick < reached ? 'cleared with hints' : 'not yet cleared';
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
    endPath(); // it may be the last stroke of the journey, with a score to keep
    keepUnsignedScore();
    if (state === 'cleared') loadPlace(place + 1); // as it was saved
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
    if (screen === 'cleared') nextPlace();
    else if (screen === 'menu' && underway) resumeJourney();
    else if (screen === 'over') { pick = 1; newJourney(); } else newJourney();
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

window.addEventListener('pagehide', () => {
    endPath(); // a stroke in hand is kept with the journey
    keepUnsignedScore();
});

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

/** Runs one of the tools below the board, then shows what it had to say. */
function use(tool) {
    note = '';
    note = tool() || '';
    refresh();
}

function hint() {
    const color = giveHint();
    return color && state === 'playing' ? `The ${LOOK[color].name} stream is laid for you. It pays no points.` : '';
}

const TOOLS = {
    'btn-undo': () => use(undo),
    'btn-restart': () => use(restartPlace),
    'btn-hint': () => use(hint),
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) {
    byId(id).addEventListener('click', (e) => {
        run();
        if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true }); // Space draws again
    });
}

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/** The square at a point of the board, or the nearest one to it. x and y are fractions of its size. */
function cellFromXY(x, y) {
    const index = (f) => Math.min(size - 1, Math.max(0, Math.floor(f * size)));
    return [index(y), index(x)];
}

function pointOn(e) {
    const box = canvas.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointer) return;
    endPath(); // one begun with the keyboard
    marker = null;
    const { x, y } = pointOn(e);
    if (!startPath(...cellFromXY(x, y))) return redraw();
    pointer = { id: e.pointerId, x, y };
    note = '';
    refresh();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the pointer has already gone */ }
});

canvas.addEventListener('pointermove', (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    // A fast drag reports only some of the squares it crosses, so walk the line between.
    const to = pointOn(e);
    const steps = Math.min(200, Math.ceil(Math.hypot(to.x - pointer.x, to.y - pointer.y) * size * 4));
    for (let i = 1; i <= steps; i++) {
        dragTo(...cellFromXY(pointer.x + ((to.x - pointer.x) * i) / steps, pointer.y + ((to.y - pointer.y) * i) / steps));
    }
    Object.assign(pointer, to);
    if (isSolved()) letGo(e);
});

function letGo(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    pointer = null;
    endPath();
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, letGo);

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const LETTERS = { u: 'btn-undo', r: 'btn-restart', h: 'btn-hint', m: 'btn-menu', Escape: 'btn-menu' };

function describeMarker() {
    const { r, c } = marker;
    const color = board[r][c];
    const what = !color ? 'dry' : `${LOOK[color].name} ${endpointColor[r][c] ? 'spring' : 'stream'}`;
    byId('live').textContent = `Row ${r + 1}, column ${c + 1}: ${what}${dragging ? ', drawing' : ''}`;
}

function moveMarker([dr, dc]) {
    if (!marker) marker = { r: 0, c: 0 };
    const [r, c] = [marker.r + dr, marker.c + dc];
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    if (dragging && !extendPath(r, c)) return;
    marker = { r, c };
    if (dragging && isConnected(active)) endPath();
}

function pressMarker() {
    if (!marker) marker = { r: 0, c: 0 };
    else if (dragging) endPath();
    else if (startPath(marker.r, marker.c)) note = '';
}

document.addEventListener('keydown', (e) => {
    if (e.target === nameInput || state !== 'playing' || pointer) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else if (LETTERS[key]) {
        if (!e.repeat) TOOLS[LETTERS[key]]();
    } else if (ARROWS[key] || ((key === ' ' || key === 'Enter') && !(e.target instanceof HTMLButtonElement))) {
        if (ARROWS[key]) moveMarker(ARROWS[key]);
        else if (!e.repeat) pressMarker();
        if (state === 'playing') {
            describeMarker();
            refresh();
        }
    } else return;
    e.preventDefault();
});

// A key still held from play must not press the button of the screen that follows.
overlay.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
});

// ---------------------------------------------------------------------------

loadPlace(1);
restoreJourney();
showScreen('menu');
refresh();
