// Land of Inheritance: the figures, the menus, and what the player does.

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

let cursor = { r: 0, c: 0 };
let byKeys = false;    // the cursor shows only once the keys are used
let corner = null;     // the first corner of a field, when corners are set one at a time
let press = null;      // the pointer that is down on the land: { id, from, to }
let note = '';         // what the last move or hint had to say, until the next
let screen = 'menu';
let pick = 1;          // the land chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and land
// ---------------------------------------------------------------------------

const REFUSED = {
    outside: 'That is off the land.',
    small: 'A field needs two squares or more.',
    taken: 'Some of that ground has been given already.',
    none: 'Every field needs a stone in it.',
    many: 'A field can have only one stone in it.',
};

const townName = (i) => LANDS[land - 1].towns[i] || `A family of ${LANDS[land - 1].name}`;
const squares = (n) => `${n} square${n === 1 ? '' : 's'}`;

/** The field being marked, by dragging or from a corner: { from, field }, or null. */
function choosing() {
    if (press) return { from: press.from, field: between(press.from, press.to) };
    return corner && { from: corner, field: between(corner, cursor) };
}

function choiceText(field) {
    const why = whyNot(field);
    if (why === 'small') return onTouch() ? 'Now tap the far corner, or this one again to let go.' : 'Now the far corner.';
    const count = squares(areaOf(field));
    if (why === 'none') return `${count}, and no stone.`;
    if (why) return `${count}. ${REFUSED[why]}`;
    return `${count}. The stone asks for ${stones[stoneIn(field)].n}.`;
}

function statusText() {
    const choice = choosing();
    if (choice) return choiceText(choice.field);
    if (note) return note;
    return onTouch()
        ? 'Drag from corner to corner, or tap each corner. Every field needs one stone, and as many squares as its number.'
        : 'Give every stone a field with as many squares as its number. No field may have two stones, and no square may be left.';
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

let drawing = 0;
function redraw() {
    if (drawing) return;
    drawing = requestAnimationFrame(() => {
        drawing = 0;
        sharpen(); // the pixel ratio can change with nothing to tell of it
        draw();
    });
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('score').textContent = score;
    byId('level').textContent = `${land}/${LANDS.length}`;
    byId('count').textContent = `${exactCount()}/${stones.length}`;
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
    draw(); // now, as changing the size has wiped it
}

new ResizeObserver(sharpen).observe(canvas);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const MENU_VERSE = { verse: 'There Joshua divided the land unto the children of Israel according to their divisions.', ref: 'Joshua 18:10' };
const GOAL = 'Divide the land into fields. Each has one stone in it, and as many squares as the number on the stone.';

function paidText() {
    const { ground, care, corrections: cost } = earned;
    return `${ground} for the ground, ${care} for care${cost ? `, less ${cost} for wrong fields taken away` : ''}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = LANDS[land - 1];
    const points = `${score} points`;
    switch (name) {
    case 'cleared': return [`The land of ${here.name} is divided`, points, quote(here), paidText(), `On to ${LANDS[land].name}`];
    case 'over': return won
        ? ['The whole land is divided', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, land ${land} of ${LANDS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Land of Inheritance', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
    }
}

function showScreen(name) {
    screen = name;
    heldOver = true;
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

    // The finished land is seen for a moment before the card covers it.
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
    note = '';
    cursor = { r: 0, c: 0 };
    byKeys = false;
    letGo();
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const paid = loadBests()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${LANDS[pick - 1].name}`;
    byId('pick-best').textContent = paid === null ? 'not finished yet' : `best ${paid}`;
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
        for (const text of [i + 1, s.name, s.score, s.land]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, land);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'cleared') layOut(land + 1, nextSeed); // as it was saved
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
    if (screen === 'cleared') nextLand();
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

/** Drops a field that is only half marked. */
function letGo() {
    corner = null;
    press = null;
}

/** Makes a move, if it can be made. What the move before it had to say no longer holds. */
function use(move) {
    letGo();
    if (move()) note = '';
    refresh();
    describe();
}

/** Marks a field, and tells how that went. */
function mark(field) {
    letGo();
    const why = whyNot(field);
    if (why) note = REFUSED[why];
    else if (markField(field)) {
        const i = stoneIn(field);
        const count = squares(areaOf(field));
        note = isExact(field) ? `${townName(i)} has its ${count}.` : `${count} is the wrong size: the stone asks for ${stones[i].n}.`;
    }
    refresh();
    describe();
}

function clearAt({ r, c }) {
    letGo();
    const field = fieldAt(r, c);
    if (clearField(r, c)) note = 'The field is cleared.';
    else if (field && field.fixed) note = 'That field was set by a hint, so it stays.';
    refresh();
    describe();
}

function hintText({ kind, count, stone, field, r, c }) {
    if (kind === 'wrong') {
        return count === 1 ? 'A field was not right, and has been taken away.' : `${count} fields were not right, and have been taken away.`;
    }
    const town = townName(stone);
    return r === undefined
        ? `${town}: this is the only field of ${areaOf(field)} that fits its stone.`
        : `${town}: nothing else can reach row ${r + 1}, column ${c + 1}.`;
}

function hint() {
    letGo();
    const done = giveHint();
    if (done && state === 'playing') {
        note = hintText(done);
        if (done.kind === 'field') cursor = { r: stones[done.stone].r, c: stones[done.stone].c };
    }
    refresh();
}

const TOOLS = {
    'btn-undo': () => use(undo),
    'btn-hint': hint,
    'btn-restart': () => use(restartLand),
    'btn-new-land': () => use(newLand),
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

// After a click the land has the focus again, so that Enter does not press the button twice.
document.querySelector('.foot').addEventListener('click', (e) => {
    if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true });
});

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/** Sets a corner or, if there is one already, marks the field between the two. */
function setCorner(square) {
    const from = corner;
    if (from && !isSameSquare(from, square)) return mark(between(from, square));
    letGo();
    note = '';
    if (!from) corner = { ...square };
    refresh();
    describe();
}

const isSameSquare = (a, b) => a.r === b.r && a.c === b.c;

/** The square under the pointer, or the nearest to it. */
function squareAt(e) {
    const box = canvas.getBoundingClientRect();
    const along = (at, length) => Math.min(size - 1, Math.max(0, Math.floor((at / length) * size)));
    return { r: along(e.clientY - box.top, box.height), c: along(e.clientX - box.left, box.width) };
}

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId); // so that a drag may leave the land and come back
    byKeys = false;
    const square = squareAt(e);
    press = { id: e.pointerId, from: square, to: square };
    refresh();
});

canvas.addEventListener('pointermove', (e) => {
    const square = squareAt(e);
    if (press) {
        if (e.pointerId !== press.id || isSameSquare(square, press.to)) return;
        press.to = square;
    } else {
        // With one corner set, the field follows the mouse.
        if (!corner || e.pointerType !== 'mouse' || isSameSquare(square, cursor)) return;
        cursor = square;
    }
    refresh();
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { from } = press;
    const to = squareAt(e);
    press = null;
    cursor = to;
    if (!isSameSquare(from, to)) mark(between(from, to));
    else if (!corner && fieldAt(to.r, to.c)) clearAt(to);
    else setCorner(to);
});

// Also when the system takes the touch away, as for a call or a swipe home.
for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => {
        if (!press || e.pointerId !== press.id) return;
        press = null;
        refresh();
    });
}

canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!press && state === 'playing') clearAt(squareAt(e)); // a long touch comes here too, still pressed
});

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const ARROWS = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
};
const LETTERS = { u: 'btn-undo', h: 'btn-hint', r: 'btn-restart', n: 'btn-new-land', m: 'btn-menu' };

/** Tells a screen reader about the square under the cursor, or the field being marked. */
function describe() {
    const { r, c } = cursor;
    const stone = stones.find((s) => s.r === r && s.c === c);
    const field = fieldAt(r, c);
    const what = [`Row ${r + 1}, column ${c + 1}${stone ? `: a stone of ${stone.n}` : ''}.`];
    if (corner) what.push(choiceText(choosing().field));
    else if (!field) what.push('Free.');
    else what.push(`In a field of ${areaOf(field)}${isExact(field) ? '' : ', the wrong size'}.`);
    byId('live').textContent = what.join(' ');
}

function moveCursor([dr, dc]) {
    const within = (at) => Math.min(size - 1, Math.max(0, at));
    cursor = { r: within(cursor.r + dr), c: within(cursor.c + dc) };
    byKeys = true;
    refresh();
    describe();
}

function pressKey(key) {
    if (key === 'Enter' || key === ' ') {
        byKeys = true;
        setCorner(cursor);
    } else if (key === 'Backspace' || key === 'Delete') {
        byKeys = true;
        clearAt(cursor);
    } else if (key === 'Escape') {
        if (corner || press) use(() => true);
        else goHome();
    } else if (LETTERS[key]) TOOLS[LETTERS[key]]();
    else return false;
    return true;
}

document.addEventListener('keydown', (e) => {
    if (state !== 'playing') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else if (ARROWS[key]) {
        moveCursor(ARROWS[key]);
    } else if (e.repeat) {
        if (key !== 'Enter' && key !== ' ') return; // held on a button, these would press it again
    } else if ((key === 'Enter' || key === ' ') && e.target instanceof HTMLButtonElement) {
        return; // the button's own
    } else if (!pressKey(key)) return;
    e.preventDefault();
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

layOut(1, freshSeed());
restoreJourney();
showScreen('menu');
refresh();
