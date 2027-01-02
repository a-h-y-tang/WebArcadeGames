// Calcudoku: the figures, the menus, and what the player does.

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

let selected = 0;      // the square that is written on
let noting = false;    // numbers go in as notes
let note = '';         // what a hint had to say, until the next move or square
let screen = 'menu';
let pick = 1;          // the board chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let asked = null;      // the button that has asked to be pressed again
let signing = false;   // a top five score is waiting for a name
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

const SIGNS = { '+': '+', '-': '−', x: '×', '/': '÷', '': '' };
/** What is printed on a cage, such as 12×. */
const clueOf = ({ op, target }) => `${target}${SIGNS[op]}`;

/** What a cage asks for, in words. */
function cageText(cage) {
    const { squares, op, target } = cage;
    const asks = {
        '+': `these ${squares.length} squares add up to ${target}`,
        x: `these ${squares.length} squares multiply to ${target}`,
        '-': `one of these 2 squares is ${target} more than the other`,
        '/': `one of these 2 squares is ${target} times the other`,
    }[op];
    return asks ? `${clueOf(cage)} means that ${asks}.` : `This square is ${target}.`;
}

function statusText() {
    if (note) return note;
    if (numbers.some((_, i) => isRepeated(i))) return 'A number is repeated in a row or column.';
    const broken = map.cages.find(isBroken);
    if (broken) return broken.op ? `The cage marked ${clueOf(broken)} does not make ${broken.target}.` : `The square marked ${broken.target} is not ${broken.target}.`;
    const how = onTouch() && !numbers.some(Boolean) ? 'Tap a square, then a number. ' : '';
    return how + cageText(map.cageOf[selected]);
}

/** A button for each number of the board, made anew when the size changes. */
function showPad() {
    const pad = byId('pad');
    pad.classList.toggle('noting', noting);
    if (pad.children.length === size) return;
    pad.replaceChildren(...Array.from({ length: size }, (_, k) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = k + 1;
        return button;
    }));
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
    byId('level').textContent = `${board}/${BOARDS.length}`;
    byId('left').textContent = leftCount();
    byId('best').textContent = Math.max(score, best);
    // Written only when it changes, or a screen reader would say it at every move.
    if (byId('status').textContent !== statusText()) byId('status').textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    byId('btn-notes').setAttribute('aria-pressed', noting);
    showPad();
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
const MENU_VERSE = { verse: 'So teach us to number our days, that we may apply our hearts unto wisdom.', ref: 'Psalm 90:12' };
const GOAL = 'Fill the board so that every row and column holds each number once, and the numbers in each outlined cage make the figure in its corner: 6+ by adding, 1− by taking away, 12× by multiplying, 2÷ by dividing.';

function paidText() {
    const { fill, care, hints: cost } = earned;
    return `${fill} for the squares, ${care} for care${cost ? `, less ${cost} for hints` : ''}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = BOARDS[board - 1];
    const points = `${score} points`;
    switch (name) {
    case 'cleared': return [`${here.name} is finished`, points, quote(here), paidText(), `On to ${BOARDS[board].name}`];
    case 'over': return won
        ? ['Every board is finished', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, board ${board} of ${BOARDS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Calcudoku', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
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
    asked = null;
    btnNew.textContent = reached < 2 ? 'New journey' : 'New journey here';
    btnEnd.textContent = 'End and keep score';
    btnNew.hidden = !(menu && underway);
    btnEnd.hidden = !(menu && underway && score > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || reached < 2;
    if (menu) showPick();

    signing = name === 'over' && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // The finished board is seen for a moment before the card covers it.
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
    selected = Math.max(0, numbers.indexOf(0));
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const paid = loadBests()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${BOARDS[pick - 1].name}`;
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
        for (const text of [i + 1, s.name, s.score, s.board]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, board);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'cleared') loadBoard(board + 1); // as it was saved
    if (state === 'over') restoreJourney(); // another tab may have begun one
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney() {
    keepUnsignedScore();
    if (state === 'over') restoreJourney();
    if (underway) signScore(store.get(NAME_KEY)); // the journey left behind
    startJourney(pick);
}

/** Runs a button that gives up the board in hand, at the second press if it has numbers. */
function giveUp(button, run) {
    return (e) => {
        if (asked === button ? e.detail > 1 : numbers.some((v, i) => v && isFree(i))) {
            asked = button;
            button.textContent = 'Press again to drop this board';
        } else run();
    };
}

/** The journey was changed in another tab, or while this page was away: take it from there. */
function catchUp() {
    if (state === 'over') return; // goHome and newJourney will
    const back = state === 'menu' ? screen : 'menu';
    state = 'menu';
    restoreJourney();
    showScreen(back);
    refresh();
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') nextBoard();
    else if (screen === 'menu' && underway) resumeJourney();
    else {
        if (screen === 'over') pick = 1;
        newJourney();
    }
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', giveUp(btnNew, newJourney));
btnEnd.addEventListener('click', giveUp(btnEnd, endJourney));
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
window.addEventListener('pageshow', (e) => { if (e.persisted) catchUp(); });
window.addEventListener('storage', (e) => { if (e.key === JOURNEY_KEY || e.key === null) catchUp(); });

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const rowColumn = (i) => `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`;

/** Makes a move. If it changes the board, what a hint said no longer holds. */
function use(move, ...given) {
    if (move(...given)) note = '';
    refresh();
    describe();
}

function select(i) {
    if (i !== selected) note = '';
    selected = i;
    refresh();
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

function listed(words) {
    return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** Why a number has one place left in a line, naming the squares that only look open. */
function placeText(square, value, line, cage, other) {
    const inRow = line < size;
    const where = inRow ? `row ${line + 1}` : `column ${line - size + 1}`;
    if (!cage.length && !other.length) return `${rowColumn(square)} is ${value}: it is the only place left for ${value} in ${where}.`;
    const places = (list) => `${inRow ? 'column' : 'row'}${list.length > 1 ? 's' : ''} ${listed(list.map((i) => (inRow ? i % size : Math.floor(i / size)) + 1))}`;
    const why = [];
    if (cage.length) why.push(`cages rule out ${places(cage)}`);
    if (other.length) why.push(`${places(other)} would go wrong later`);
    return `${rowColumn(square)} is ${value}, as no other square of ${where} can be: ${why.join(', and ')}.`;
}

function hintText({ kind, squares, square, value, line, seen, cage, other }) {
    if (kind === 'wrong') {
        return squares.length === 1 ? `${rowColumn(squares[0])} was not right, and has been rubbed out.` : `${squares.length} numbers were not right, and have been rubbed out.`;
    }
    if (line !== undefined) return placeText(square, value, line, cage, other);
    const found = `${rowColumn(square)} is ${value}: `;
    const its = map.cageOf[square];
    if (!its.op) return `${found}its clue says so.`;
    const why = [];
    if (seen.length) why.push(`${listed(seen)} ${seen.length > 1 ? 'are' : 'is'} in its row or column`);
    if (cage.length) why.push(`its cage, ${clueOf(its)}, rules out ${listed(cage)}`);
    if (other.length) why.push(`${listed(other)} would go wrong later`);
    // Commas between the reasons, as there may be an "and" inside them.
    return `${found}${why.length < 2 ? why.join('') : `${why.slice(0, -1).join(', ')}, and ${why.at(-1)}`}.`;
}

function hint() {
    const found = giveHint();
    if (found && state === 'playing') {
        note = hintText(found);
        selected = found.kind === 'wrong' ? found.squares[0] : found.square;
    }
    refresh();
    describe();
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

byId('pad').addEventListener('click', (e) => {
    if (e.target instanceof HTMLButtonElement) enter(Number(e.target.textContent));
});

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
    const along = (at, length) => Math.min(size - 1, Math.max(0, Math.floor((at / length) * size)));
    select(along(e.clientY - box.top, box.height) * size + along(e.clientX - box.left, box.width));
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const LETTERS = {
    n: 'btn-notes', u: 'btn-undo', h: 'btn-hint', r: 'btn-restart', m: 'btn-menu', Escape: 'btn-menu',
    0: 'btn-erase', Backspace: 'btn-erase', Delete: 'btn-erase',
};

/** Tells a screen reader about the chosen square. */
function describe() {
    const what = numbers[selected]
        ? `${numbers[selected]}${fixed.has(selected) ? ', set by a hint' : ''}${isWrong(selected) ? ', wrong' : ''}`
        : `empty${notes[selected] ? `, notes ${listed(listBits(notes[selected]))}` : ''}`;
    const cage = map.cageOf[selected];
    const rest = cage.squares.filter((i) => i !== selected).map((i) => rowColumn(i).toLowerCase());
    byId('live').textContent = `${rowColumn(selected)}: ${what}. Cage ${clueOf(cage)}${rest.length ? `, with ${rest.join('; ')}` : ''}.`;
}

function moveSelected([dr, dc]) {
    const [r, c] = [Math.floor(selected / size) + dr, (selected % size) + dc];
    if (r >= 0 && c >= 0 && r < size && c < size) select(r * size + c);
}

/**
 * The number a key stands for, and whether Shift makes a note of it. On some
 * keyboards the numbers above the letters need Shift, so there it does not.
 */
function readDigit(e) {
    if (/^[1-9]$/.test(e.key)) return { value: Number(e.key), asNote: noting || (e.shiftKey && e.code.startsWith('Numpad')) };
    const [, digit] = /^Digit([1-9])$/.exec(e.code) || [];
    return digit ? { value: Number(digit), asNote: noting || e.shiftKey } : null;
}

document.addEventListener('keydown', (e) => {
    if (state !== 'playing') return;
    const key = e.code === 'Digit0' ? '0' : e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        TOOLS['btn-undo']();
    } else {
        const digit = readDigit(e);
        if (digit) {
            if (!e.repeat) enter(digit.value, digit.asNote);
        } else if (LETTERS[key]) {
            if (!e.repeat) TOOLS[LETTERS[key]]();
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

loadBoard(1);
restoreJourney();
showScreen('menu');
refresh();
