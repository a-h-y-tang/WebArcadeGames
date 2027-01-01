// Feast of Booths: the figures, the menus, and what the player does.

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

const HOLD_MS = 420;   // a finger held this long does what a right-click does

let marker = null;     // the keyboard's square, [row, column], once keys are used
let press = null;      // the finger or mouse that is down: { id, spot, timer }
let note = '';         // what a hint had to say, until the next move
let why = null;        // the hint itself, whose reason is ringed
let screen = 'menu';
let pick = 1;          // the camp chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function statusText() {
    if (note) return note;
    const touching = touchingBooths(marks).size;
    const { rows, cols } = clueTrouble(puzzle, marks);
    const pitched = cellsWith(marks, BOOTH).length;
    if (touching) return `${touching} booths touch. Give each one room.`;
    if (violations(puzzle, marks).size) return 'A booth must stand beside a palm.';
    if (rows.size + cols.size) return 'Too many booths for the number of a row or column.';
    if (pitched === boothTotal() && state === 'playing') return 'Every number is right, but a palm has no booth of its own.';
    if (pitched) return `${pitched} of ${boothTotal()} booths pitched.`;
    return onTouch()
        ? 'Tap a square for a booth, and again for sand, where none can go. Tap a number to sweep its line.'
        : `${mode === 'fresh' ? 'A fresh camp' : CAMPS[camp - 1].name}: pitch a booth beside every palm.`;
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
        draw(marker, why);
    });
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    const fresh = mode === 'fresh';
    byId('score').textContent = fresh ? '–' : score;
    byId('level').textContent = fresh ? LEVELS[level].name : `${camp}/${CAMPS.length}`;
    byId('booths-left').textContent = Math.max(0, boothTotal() - cellsWith(marks, BOOTH).length);
    byId('best').textContent = fresh ? best : Math.max(score, best);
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
    draw(marker, why); // now, as changing the size has wiped it
}

new ResizeObserver(sharpen).observe(canvas);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref.replace(' ', '\u00a0')}`;
const MENU_VERSE = {
    verse: 'Ye shall dwell in booths seven days; all that are Israelites born shall dwell in booths.',
    ref: 'Leviticus 23:42',
};
const GOAL = 'Give every palm a booth of its own, right above, below, left or right of it. No two booths may touch, not even at a corner. The numbers count the booths in each row and column.';

function paidText() {
    const { pitch, care, hints: cost } = earned;
    return `${pitch} for the booths, ${care} for care${cost ? `, less ${cost} for hints` : ''}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = CAMPS[camp - 1];
    const points = `${score} points`;
    switch (name) {
    case 'cleared': return [`${here.name} is ready for the feast`, points, quote(here), paidText(), `On to ${CAMPS[camp].name}`];
    case 'fresh': return ['The camp is ready for the feast', '', `${boothTotal()} booths beside ${boothTotal()} palms${hints ? `, with ${plural(hints, 'hint')}` : ''}.`, '', 'Another Camp'];
    case 'over': return won
        ? ['Very great gladness', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, camp ${camp} of ${CAMPS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Feast of Booths', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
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
    byId('fresh').hidden = !menu;
    if (menu) showPick();

    signing = name === 'over' && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // The finished camp is seen for a moment before the card covers it.
    overlay.classList.toggle('late', name === 'cleared' || name === 'fresh' || (name === 'over' && won));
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
    marker = null; // the camp may be a smaller one now
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const paid = loadBests()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${CAMPS[pick - 1].name}`;
    byId('pick-best').textContent = paid === null ? 'not yet kept' : `best ${paid}`;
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
        for (const text of [i + 1, s.name, s.score, s.camp]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, camp);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    backToJourney();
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
    if (screen === 'cleared') nextCamp();
    else if (screen === 'fresh') startFresh(level);
    else if (screen === 'menu' && underway) resumePlay();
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

LEVELS.forEach(({ name, size: side }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${name} ${side}×${side}`;
    button.addEventListener('click', () => startFresh(i));
    byId('fresh').querySelector('.actions').append(button);
});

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

const rowColumn = ([r, c]) => `Row ${r + 1}, column ${c + 1}`;
const lineName = ({ row, index }) => `${row ? 'Row' : 'Column'} ${index + 1}`;

function clearNote() {
    note = '';
    why = null;
}

/** Makes a move. If it changes the board, what a hint said no longer holds. */
function use(move, ...args) {
    if (move(...args)) clearNote();
    refresh();
}

function hintText(found) {
    if (found.kind === 'wrong') return 'Something was not right, and has been taken away.';
    const reasons = {
        line: () => `${lineName(found.line).toLowerCase()} needs a booth on every square it has left.`,
        palm: () => 'the ringed palm has no other square left.',
        match: () => 'without a booth here, there could not be one for every palm.',
    };
    return `${rowColumn(found.at)}: ${reasons[found.kind]()}`;
}

function hint() {
    clearNote();
    const found = giveHint();
    if (found && state === 'playing') {
        note = hintText(found);
        why = found;
    }
    refresh();
}

/** A number was pressed: sweep its line, or say why not. */
function useNumber(line) {
    const wanted = boothsWanted(line);
    use(sweepLines, line);
    if (!wanted) return;
    clearNote();
    note = wanted > 0
        ? `${lineName(line)} still needs ${plural(wanted, 'booth')}.`
        : `${lineName(line)} has ${plural(-wanted, 'booth')} too many.`;
    refresh();
}

const TOOLS = {
    'btn-undo': () => use(undo),
    'btn-restart': () => use(restartCamp),
    'btn-hint': hint,
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) {
    byId(id).addEventListener('click', (e) => {
        run();
        if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true }); // Space pitches again
    });
}

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

/** What is under a pointer: { cell: [r, c] }, { line } for a number, or null. `key` tells them apart. */
function spotAt(e) {
    const box = canvas.getBoundingClientRect();
    const index = (along) => Math.floor(along * (size + STRIP) - STRIP);
    const [r, c] = [index((e.clientY - box.top) / box.height), index((e.clientX - box.left) / box.width)];
    if (r < -1 || c < -1 || r >= size || c >= size || (r < 0 && c < 0)) return null;
    const key = `${r},${c}`;
    if (r < 0) return { key, line: { row: false, index: c } };
    if (c < 0) return { key, line: { row: true, index: r } };
    return { key, cell: [r, c] };
}

function useSpot({ cell, line }, backwards) {
    if (line) useNumber(line);
    else use(cycleCell, ...cell, backwards);
}

function dropPress() {
    if (press) clearTimeout(press.timer);
    press = null;
}

/** The press goes on, but means nothing when it is let go. */
function spoilPress() {
    clearTimeout(press.timer);
    press.spot = null;
}

canvas.addEventListener('pointerdown', (e) => {
    const spot = spotAt(e);
    if (state !== 'playing') return;
    if (press) return spoilPress(); // a second finger: neither of them means a square
    if (!spot) return;
    marker = null;
    redraw();
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return useSpot(spot, true);
    if (e.button !== 0) return;
    press = { id: e.pointerId, spot, timer: 0 };
    if (e.pointerType !== 'mouse') {
        press.timer = setTimeout(() => {
            spoilPress(); // letting go does nothing more
            useSpot(spot, true);
        }, HOLD_MS);
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the pointer has already gone */ }
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || !press.spot || e.pointerId !== press.id) return;
    if (spotAt(e)?.key !== press.spot.key) spoilPress();
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { spot } = press;
    dropPress();
    if (spot && spotAt(e)?.key === spot.key) useSpot(spot, false);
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

function describe([r, c]) {
    const what = puzzle.trees[r][c] ? 'palm' : ['open', 'booth', 'sand'][marks[r][c]];
    const wrong = violations(puzzle, marks).has(`${r},${c}`) ? ', out of place' : '';
    const counts = boothCounts(marks);
    byId('live').textContent = `${rowColumn([r, c])}: ${what}${wrong}. `
        + `Row has ${counts.rows[r]} of ${puzzle.rowClue[r]}, column ${counts.cols[c]} of ${puzzle.colClue[c]}.`;
}

/** Moves the keyboard's square. The first key only shows where it is. */
function moveMarker([dr, dc]) {
    if (!marker) {
        marker = [0, 0];
        return;
    }
    const to = [marker[0] + dr, marker[1] + dc];
    if (inBounds(...to, size)) marker = to;
}

/** What the keys do to the keyboard's square. The first one only shows it. */
const MARKER_KEYS = {
    ' ': () => use(cycleCell, ...marker),
    Enter: () => use(cycleCell, ...marker),
    x: () => use(cycleCell, ...marker, true),
    s: () => use(sweepLines, { row: true, index: marker[0] }, { row: false, index: marker[1] }),
};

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
    } else if (ARROWS[key]) {
        moveMarker(ARROWS[key]);
    } else if (MARKER_KEYS[key]) {
        const presses = key === ' ' || key === 'Enter';
        if (presses && e.target instanceof HTMLButtonElement) return;
        if (!marker) marker = [0, 0];
        else if (!e.repeat) MARKER_KEYS[key]();
    } else return;
    e.preventDefault();
    if (state !== 'playing') return;
    if (marker) describe(marker);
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

restoreJourney();
showScreen('menu');
refresh();
