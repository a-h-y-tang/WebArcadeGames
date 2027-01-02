// Nonogram: the figures, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const play = byId('play');
const overlay = byId('overlay');
const thumb = byId('thumb');
const btnStart = byId('btn-start');
const btnEnd = byId('btn-end');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnCross = byId('btn-cross');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const HOLD_MS = 420;   // a finger held this long crosses a square out
const SLIDE = 9;       // how far a finger must go, in pixels, before it is a slide

let marker = null;     // the keyboard's square, once keys are used
let hover = null;      // the square under the mouse or the finger
let press = null;      // the finger or mouse that is down: { id, square, tool, x, y, timer, painting }
let crossing = false;  // the ✕ tool is on
let note = '';         // what a hint had to say, until the next move
let ringed = [];       // the squares it set
let screen = 'menu';
let pick = 1;          // the picture chosen on the menu
let best = 0;          // the best saved score, and the pictures found: both
let found = new Set(); // read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

function statusText() {
    if (note) return note;
    if (onTouch()) {
        return crossing
            ? 'Tap or slide to cross squares out. Tap ✕ again to fill.'
            : 'Tap or slide to fill squares. Hold first to cross them out.';
    }
    return crossing
        ? 'Click or drag to cross squares out. Press ✕ again to fill.'
        : 'Each number is a run of filled squares, in order.';
}

function readSaved() {
    const [first] = loadScores();
    best = first ? first.score : 0;
    found = loadFound();
}

let drawing = 0;
function redraw() {
    if (drawing) return;
    drawing = requestAnimationFrame(() => {
        drawing = 0;
        sharpen(); // the pixel ratio can change with nothing to tell of it
        draw(marker === null ? hover : marker, marker, ringed);
    });
}

/** Shapes the canvas for the picture on it: the board, with room for its clues. */
function shapeBoard() {
    Object.assign(map, clueRoom(map));
    canvas.style.setProperty('--wide', map.size + map.left);
    canvas.style.setProperty('--tall', map.size + map.top);
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    if (map.left === undefined) shapeBoard();
    byId('score').textContent = score();
    byId('level').textContent = `${picture}/${PICTURES.length}`;
    byId('mistakes').textContent = mistakes();
    byId('solved').textContent = `${found.size}/${PICTURES.length}`;
    byId('best').textContent = Math.max(score(), best);
    // Written only when it changes, or a screen reader would say it at every move.
    if (byId('status').textContent !== statusText()) byId('status').textContent = statusText();
    btnCross.setAttribute('aria-pressed', crossing);
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    redraw();
}

/** Gives the canvas as many pixels as the screen has under it. */
function sharpen() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const wide = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const tall = Math.max(1, Math.round((wide * (map.size + map.top)) / (map.size + map.left)));
    if (canvas.width === wide && canvas.height === tall) return;
    canvas.width = wide;
    canvas.height = tall;
}

new ResizeObserver(() => {
    sharpen();
    draw(marker === null ? hover : marker, marker, ringed); // now, as a new size wipes it
}).observe(canvas);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const GOAL = 'The numbers beside each row and column are its runs of filled squares, in order, with a gap between runs. Work out every line to find the picture.';

function paidText() {
    const { base, slips: lost, hints: cost, again } = earned;
    if (again) return 'Already paid for on this journey.';
    return `${base} for the picture${lost ? `, less ${lost} for slips` : ''}${cost ? `, less ${cost} for hints` : ''}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = PICTURES[picture - 1];
    const points = `${score()} points`;
    switch (name) {
    case 'cleared': return [here.name, points, quote(here), paidText(), `On to picture ${nextToFind()}`];
    case 'over': return won
        ? ['Every picture is found', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You found ${foundCount()} of the ${PICTURES.length} pictures.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Nonogram', underway ? `${points} so far` : '', quote(PICTURES[0]), GOAL, ''];
    }
}

function showScreen(name) {
    screen = name;
    heldOver = true;
    dropPress();
    readSaved();
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;

    const menu = name === 'menu';
    const showing = name === 'cleared' || (name === 'over' && won);
    btnStart.hidden = name === 'scores';
    btnEnd.hidden = !(menu && underway && score() > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu;
    thumb.hidden = !(menu || showing);
    if (menu) showPick(picture);
    else if (showing) drawThumb(thumb, PICTURES[picture - 1], true);

    signing = name === 'over' && rankOf(score()) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // The finished picture is seen for a moment before the card covers it.
    overlay.classList.toggle('late', showing);
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    play.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !onTouch()) nameInput.focus();
    else (btnStart.hidden ? btnHome : btnStart).focus({ preventScroll: true });
}

function hideOverlay() {
    readSaved(); // a score may have just been added
    overlay.classList.remove('visible');
    play.inert = false;
    clearNote();
    marker = null; // the board may be a smaller one now
    hover = null;
    canvas.focus({ preventScroll: true });
}

/** Shows a picture on the menu. Its name is kept back until it has been found. */
function showPick(n) {
    pick = wrap(n);
    const { name, rows } = PICTURES[pick - 1];
    const known = found.has(name);
    const bestPaid = loadBests()[name];
    let standing = pick in boards ? 'begun' : 'not yet found';
    if (known) standing = bestPaid === undefined ? 'found' : `best ${bestPaid}`;
    byId('pick-name').textContent = known ? `${pick}. ${name}` : `Picture ${pick}`;
    byId('pick-note').textContent = `${rows.length}×${rows.length}, ${standing}`;
    drawThumb(thumb, PICTURES[pick - 1], known);
    if (!underway) btnStart.textContent = 'Start Journey';
    else btnStart.textContent = pick === picture ? 'Continue' : `Go to picture ${pick}`;
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.found]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score(), foundCount());
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'cleared') loadPicture(nextToFind()); // as it was saved
    if (!underway) {
        paid = [];
        boards = {};
        loadPicture(picture); // the finished board is not one to go on with
    }
    state = 'menu';
    showScreen('menu');
    refresh();
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') goToPicture(nextToFind());
    else if (screen === 'menu' && underway) goToPicture(pick);
    else {
        keepUnsignedScore();
        startJourney(screen === 'menu' ? pick : 1);
    }
}

btnStart.addEventListener('click', proceed);
btnEnd.addEventListener('click', endJourney);
btnHome.addEventListener('click', goHome);
btnScores.addEventListener('click', () => showScreen('scores'));
byId('btn-prev').addEventListener('click', () => showPick(pick - 1));
byId('btn-next').addEventListener('click', () => showPick(pick + 1));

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

const rowColumn = (i) => `Row ${Math.floor(i / map.size) + 1}, column ${(i % map.size) + 1}`;
const lineName = (row, index) => `${row ? 'Row' : 'Column'} ${index + 1}`;

function clearNote() {
    note = '';
    ringed = [];
}

/** Makes a move. If it changes the board, what a hint said no longer holds. */
function use(move, ...args) {
    if (move(...args)) clearNote();
    refresh();
}

function hintText({ kind, row, index, whole }) {
    if (kind === 'wrong') return 'Something was not right, and has been taken away.';
    const clue = (row ? map.rows : map.cols)[index].join(' ');
    return `${lineName(row, index)} (${clue}): ${whole
        ? 'there is only one way to lay its runs.'
        : 'however its runs are laid, the ringed squares come out the same.'}`;
}

function hint() {
    clearNote();
    const told = giveHint();
    if (told && state === 'playing') {
        note = hintText(told);
        ringed = told.set || [];
    }
    refresh();
}

const TOOLS = {
    'btn-cross': () => { crossing = !crossing; refresh(); },
    'btn-undo': () => use(undo),
    'btn-restart': () => use(restartPicture),
    'btn-hint': hint,
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) {
    byId(id).addEventListener('click', (e) => {
        run();
        if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true }); // Space fills again
    });
}

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/** The square under a pointer, or null. With `near`, the closest square to it. */
function squareAt(e, near = false) {
    const box = canvas.getBoundingClientRect();
    const cell = box.width / (map.size + map.left);
    let c = Math.floor((e.clientX - box.left) / cell - map.left);
    let r = Math.floor((e.clientY - box.top) / cell - map.top);
    const last = map.size - 1;
    if (near) {
        c = Math.min(Math.max(c, 0), last);
        r = Math.min(Math.max(r, 0), last);
    }
    return r >= 0 && c >= 0 && r <= last && c <= last ? r * map.size + c : null;
}

function dropPress() {
    if (press) clearTimeout(press.timer);
    press = null;
    endStroke();
}

function beginPainting(tool) {
    clearTimeout(press.timer);
    press.painting = true;
    use(startStroke, press.square, tool);
}

canvas.addEventListener('pointerdown', (e) => {
    const square = squareAt(e);
    if (state !== 'playing') return;
    if (press) { // a second finger: neither of them means a square
        dropPress();
        return;
    }
    if (square === null || (e.button !== 0 && e.button !== 2)) return;
    marker = null;
    hover = square;
    const swap = e.button === 2 || e.ctrlKey;
    const tool = crossing || swap ? CROSSED : FILLED;
    press = { id: e.pointerId, square, tool, x: e.clientX, y: e.clientY, timer: 0, painting: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the pointer has already gone */ }
    if (e.pointerType === 'mouse') beginPainting(tool);
    else {
        // A finger may yet be held, slide, or be joined by another.
        press.timer = setTimeout(() => beginPainting(crossing ? FILLED : CROSSED), HOLD_MS);
        redraw();
    }
});

canvas.addEventListener('pointermove', (e) => {
    if (!press) {
        const square = e.pointerType === 'mouse' ? squareAt(e) : null;
        if (square !== hover) {
            hover = square;
            redraw();
        }
        return;
    }
    if (e.pointerId !== press.id) return;
    const square = squareAt(e, true);
    if (!press.painting) {
        if (square === press.square || Math.hypot(e.clientX - press.x, e.clientY - press.y) < SLIDE) return;
        beginPainting(press.tool);
    }
    hover = stroke ? stroke.last : square;
    use(extendStroke, square);
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.painting) beginPainting(press.tool);
    dropPress();
    if (e.pointerType !== 'mouse') hover = null;
    redraw();
});

canvas.addEventListener('pointerleave', () => {
    if (press) return;
    hover = null;
    redraw();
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

const MOVES = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
};
const LETTERS = { u: 'btn-undo', r: 'btn-restart', h: 'btn-hint', m: 'btn-menu', Escape: 'btn-menu' };
const PAGES = { n: 1, p: -1 };

function describe(i) {
    const [r, c] = [Math.floor(i / map.size), i % map.size];
    const what = ['empty', 'filled', 'crossed out'][cells[i]];
    byId('live').textContent = `${rowColumn(i)}: ${what}. Row clue ${map.rows[r].join(' ')}, column clue ${map.cols[c].join(' ')}.`;
}

/** Moves the keyboard's square. The first key only shows where it is. */
function moveMarker([dr, dc]) {
    if (marker === null) {
        marker = 0;
        return;
    }
    const last = map.size - 1;
    const r = Math.min(Math.max(Math.floor(marker / map.size) + dr, 0), last);
    const c = Math.min(Math.max((marker % map.size) + dc, 0), last);
    marker = r * map.size + c;
}

/** Fills or crosses the keyboard's square, which the first press only shows. */
function pressMarker(toggle) {
    if (marker === null) marker = 0;
    else use(toggle, marker);
}

document.addEventListener('keydown', (e) => {
    if (e.target === nameInput || press) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (state === 'cleared' && plain && key === 'n' && !e.repeat) return proceed();
    if (state !== 'playing') return;

    if (!plain) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else if (LETTERS[key]) {
        if (!e.repeat) TOOLS[LETTERS[key]]();
    } else if (PAGES[key]) {
        if (!e.repeat) goToPicture(wrap(picture + PAGES[key]));
    } else if (MOVES[key]) {
        moveMarker(MOVES[key]);
    } else if (key === 'x' || key === 'f' || ((key === ' ' || key === 'Enter') && !(e.target instanceof HTMLButtonElement))) {
        if (!e.repeat) pressMarker(key === 'x' ? toggleCross : toggleFill);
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

loadPicture(1);
restoreJourney();
showScreen('menu');
refresh();
