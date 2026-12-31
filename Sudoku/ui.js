// Sudoku: the figures, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const play = byId('play');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let selected = 0;      // the square that is written on
let noting = false;    // numbers go in as notes
let note = '';         // what a hint had to say, until the next move
let screen = 'menu';
let pick = loadLevel(); // the puzzle chosen on the menu
let best = null;       // the most this puzzle has paid, read as it is begun
let signing = false;   // a top five score is waiting for a name
let losing = false;    // New game has been pressed once
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');
const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

function statusText() {
    if (note) return note;
    if (numbers.some((_, i) => isWrong(i))) return 'A number is repeated in a row, column or box.';
    return `${onTouch() ? 'Tap a square, then a number. ' : ''}Every row, column and box needs 1 to 9.`;
}

const padButtons = DIGITS.map((v) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = v;
    return button;
});
byId('pad').append(...padButtons);

let drawing = 0;
function redraw() {
    if (drawing) return;
    drawing = requestAnimationFrame(() => {
        drawing = 0;
        sharpen(); // the pixel ratio can change with nothing to tell of it
        draw();
    });
}

function showTime() {
    byId('time').textContent = formatTime(elapsed);
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('level').textContent = levelName(level);
    byId('left').textContent = leftCount();
    byId('best').textContent = best === null ? '–' : best;
    showTime();
    // Written only when it changes, or a screen reader would say it at every move.
    if (byId('status').textContent !== statusText()) byId('status').textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    byId('btn-notes').setAttribute('aria-pressed', noting);
    byId('pad').classList.toggle('noting', noting);
    padButtons.forEach((button, k) => button.classList.toggle('done', numbers.filter((v) => v === k + 1).length >= 9));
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

setInterval(() => {
    if (document.hidden) return;
    tick();
    showTime();
}, 1000);

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref.replace(/ /g, '\u00a0')}`;
const MENU_VERSE = { verse: 'Let all things be done decently and in order.', ref: '1 Corinthians 14:40' };
const GOAL = 'Fill the board so that every row, every column and every 3×3 box holds each number from 1 to 9 once.';

const levelButtons = PUZZLES.map((_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => { pick = i + 1; showPick(); });
    return button;
});
byId('levels').append(...GRADES.map(({ name }, g) => {
    const row = document.createElement('div');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    const label = document.createElement('span');
    label.textContent = name;
    row.append(label, ...levelButtons.slice(g * PER_GRADE, (g + 1) * PER_GRADE));
    return row;
}));

/** A puzzle already begun is only given up at a second press. */
function askToLose(asking) {
    losing = asking;
    btnNew.textContent = asking ? 'Lose this one?' : 'New game';
}

/** Shows how each puzzle stands, and what can be done with the one chosen. */
function showPick() {
    const [bests, games] = [loadBests(), loadGames()];
    levelButtons.forEach((button, i) => {
        const [begun, solved] = [Boolean(games[i + 1]), bests[i] !== null];
        button.textContent = `${(i % PER_GRADE) + 1}${solved ? ' ✓' : ''}${begun ? ' …' : ''}`;
        button.setAttribute('aria-label', `${levelName(i + 1)}${solved ? ', solved' : ''}${begun ? ', begun' : ''}`);
        button.setAttribute('aria-pressed', i + 1 === pick);
    });
    const paid = bests[pick - 1];
    byId('pick').textContent = `${levelName(pick)}: ${paid === null ? 'not solved yet' : `best ${paid}`}`;
    btnStart.textContent = games[pick] ? 'Continue' : 'Start';
    btnNew.hidden = !games[pick];
    askToLose(false);
}

function paidText() {
    const { worth, speed, extra, hints: cost } = earned;
    const parts = [`${worth} for the puzzle`];
    if (speed) parts.push(`${speed} for speed`);
    if (extra) parts.push(`less ${extra} for numbers tried`);
    if (cost) parts.push(`less ${cost} for hints`);
    return `${parts.join(', ')}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    switch (name) {
    case 'solved': return ['Solved!', `${earned.total} points in ${formatTime(elapsed)}`, quote(PUZZLES[level - 1]), paidText(),
        level < PUZZLES.length ? `On to ${levelName(level + 1)}` : `${levelName(level)} again`];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Sudoku', '', quote(MENU_VERSE), GOAL, 'Start'];
    }
}

function showScreen(name) {
    screen = name;
    overlay.dataset.screen = name; // for style.css
    heldOver = true;
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnNew.hidden = true;
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('levels').hidden = !menu;
    byId('pick').hidden = !menu;
    if (menu) showPick();

    signing = name === 'solved' && rankOf(earned.total) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'solved' && !signing));

    // The finished board is seen for a moment before the card covers it.
    overlay.classList.toggle('late', name === 'solved');
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    play.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !onTouch()) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function hideOverlay() {
    overlay.classList.remove('visible');
    play.inert = false;
    note = '';
    selected = Math.max(0, numbers.indexOf(0));
    best = loadBests()[level - 1];
    canvas.focus({ preventScroll: true });
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, levelName(s.level), formatTime(s.time)]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore({ name, score: earned.total, level, time: elapsed });
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    saveGame();
    if (screen !== 'scores') pick = level;
    state = 'menu';
    showScreen('menu');
    refresh();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'solved') pick = Math.min(level + 1, PUZZLES.length);
    continueLevel(pick);
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', () => {
    if (losing) startLevel(pick);
    else askToLose(true);
});
btnHome.addEventListener('click', goHome);
btnScores.addEventListener('click', () => showScreen('scores'));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

function keepAll() {
    keepUnsignedScore();
    saveGame();
}
window.addEventListener('pagehide', keepAll);
// A phone may close a hidden page without another word.
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const rowColumn = (i) => `Row ${rowOf(i) + 1}, column ${columnOf(i) + 1}`;

/** Makes a move. If it changes the board, what a hint said no longer holds. */
function use(move, ...given) {
    if (move(...given)) note = '';
    refresh();
    describe();
}

function select(i) {
    selected = i;
    redraw();
    describe();
}

function setNoting(on) {
    noting = on;
    refresh();
}

/** Puts a number, or a note of one, on the chosen square. */
function enter(v, asNote = noting) {
    use(asNote ? toggleNote : writeNumber, selected, v);
}

const listed = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

const BOX_NAMES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
/** What to call one of the GROUPS in solver.js. */
function groupName(g) {
    if (g < 9) return `row ${g + 1}`;
    return g < 18 ? `column ${g - 8}` : `the ${BOX_NAMES[g - 18]} box`;
}

function stepText({ kind, value, from, to, group, values }) {
    return kind === 'locked'
        ? `In ${groupName(from)}, ${value} can only go in ${groupName(to)}.`
        : `In ${groupName(group)}, ${values.length === 2 ? 'two' : 'three'} squares share ${listed(values)}.`;
}

function hintText({ kind, count, square, value, group, steps }) {
    if (kind === 'wrong') {
        return count === 1 ? 'A number was not right, and has been rubbed out.' : `${count} numbers were not right, and have been rubbed out.`;
    }
    const where = `${rowColumn(square)} is ${value}: `;
    const only = group === undefined ? 'no other number is left for it.' : `it is the only place left for ${value} in ${groupName(group)}.`;
    if (steps.length) { // no more than two, to be short enough to read
        return `${steps.slice(0, 2).map(stepText).join(' ')} So ${where[0].toLowerCase()}${where.slice(1)}${only}`;
    }
    return `${where}${group === undefined ? 'every other number is in its row, column or box.' : only}`;
}

function hint() {
    const found = giveHint();
    if (found && state === 'playing') {
        note = hintText(found);
        if (found.kind !== 'wrong') selected = found.square;
    }
    refresh();
}

const TOOLS = {
    'btn-notes': () => setNoting(!noting),
    'btn-erase': () => use(erase, selected),
    'btn-undo': () => use(undo),
    'btn-hint': hint,
    'btn-restart': () => use(restartBoard),
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);
padButtons.forEach((button, k) => button.addEventListener('click', () => enter(k + 1)));

// After a click the board has the focus again, so that Enter does not press the button twice.
document.querySelector('.foot').addEventListener('click', (e) => {
    if (e.detail > 0 && state === 'playing') canvas.focus({ preventScroll: true });
});

// ---------------------------------------------------------------------------
// Pointer and keyboard
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || e.button !== 0 || !e.isPrimary) return;
    const box = canvas.getBoundingClientRect();
    const along = (at, length) => Math.min(8, Math.max(0, Math.floor((at / length) * 9)));
    select(along(e.clientY - box.top, box.height) * 9 + along(e.clientX - box.left, box.width));
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const KEYS = {
    n: 'btn-notes', u: 'btn-undo', h: 'btn-hint', r: 'btn-restart', m: 'btn-menu', Escape: 'btn-menu',
    0: 'btn-erase', Backspace: 'btn-erase', Delete: 'btn-erase',
};

/** Tells a screen reader about the chosen square. */
function describe() {
    const what = numbers[selected]
        ? `${numbers[selected]}${givens[selected] ? ', given' : ''}${isWrong(selected) ? ', wrong' : ''}`
        : `empty${notes[selected] ? `, notes ${listed(listBits(notes[selected]))}` : ''}`;
    byId('live').textContent = `${rowColumn(selected)}: ${what}.`;
}

function moveSelected([dr, dc]) {
    const [r, c] = [rowOf(selected) + dr, columnOf(selected) + dc];
    if (r >= 0 && c >= 0 && r < 9 && c < 9) select(r * 9 + c);
}

/**
 * The number a key stands for, and whether Shift makes a note of it. On some
 * keyboards the numbers themselves need Shift, so there it does not.
 */
function readDigit(e) {
    if (/^[1-9]$/.test(e.key)) return { value: Number(e.key), asNote: noting };
    const [, digit] = /^Digit([1-9])$/.exec(e.code) || [];
    return digit ? { value: Number(digit), asNote: noting || e.shiftKey } : null;
}

document.addEventListener('keydown', (e) => {
    if (state !== 'playing') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else {
        const digit = readDigit(e);
        if (digit) {
            if (!e.repeat) enter(digit.value, digit.asNote);
        } else if (KEYS[key]) {
            if (!e.repeat) TOOLS[KEYS[key]]();
        } else if (ARROWS[key]) {
            moveSelected(ARROWS[key]);
        } else if (!e.repeat || (key !== 'Enter' && key !== ' ')) return; // held on a button, these would press it again
    }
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

{
    const squares = readSquares(PUZZLES[pick - 1].squares); // a board to see behind the menu
    if (!restoreGame(pick)) setBoard(pick, squares, solveBoard(squares));
}
best = loadBests()[level - 1];
showScreen('menu');
refresh();
