// Kakuro: the figures, the menus, and what the player does.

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
let banked = null;     // that score, if it has been kept already in case the page is lost
let heldOver = false;  // a key may still be down from before the screen opened

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Figures and board
// ---------------------------------------------------------------------------

const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
/** What a run is called, such as "16 across". */
const nameOf = ({ sum, down }) => `${sum} ${down ? 'down' : 'across'}`;

/** What a run asks for, and what is left to find once it has numbers in it. */
function runText(run) {
    const empty = emptyIn(run.squares);
    const made = totalOf(run);
    if (!empty) return `${nameOf(run)} is full.`;
    return `${nameOf(run)} in ${run.squares.length} squares${made ? `, ${run.sum - made} to go in ${empty}` : ''}.`;
}

function statusText() {
    if (note) return note;
    if (numbers.some((_, i) => isRepeated(i))) return 'A number is repeated in a run.';
    const broken = map.runs.find(isBroken);
    if (broken) return `The run of ${nameOf(broken)} adds up to ${totalOf(broken)}.`;
    const how = onTouch() && !numbers.some(Boolean) ? 'Tap a white square, then a number. ' : '';
    return how + runsOf(selected).map(runText).join(' ');
}

byId('pad').append(...listBits(EVERY).map((v) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = v;
    return button;
}));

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
    if (!isSquare(selected)) selected = map.squares[0]; // the board has changed
    byId('score').textContent = score;
    byId('level').textContent = `${board}/${BOARDS.length}`;
    byId('time').textContent = formatTime(elapsed);
    byId('best').textContent = Math.max(score, best);
    byId('status').textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !undos.length);
    byId('btn-notes').setAttribute('aria-pressed', noting);
    byId('pad').classList.toggle('noting', noting);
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
const MENU_VERSE = { verse: 'Behold, this have I found, saith the preacher, counting one by one, to find out the account.', ref: 'Ecclesiastes 7:27' };
const GOAL = 'Fill the white squares with the numbers 1 to 9. Each run of squares adds up to the sum in the black cell before it, and never holds a number twice. A sum above the slant is for the run to its right, and one below it for the run beneath.';

function paidText() {
    const { fill, care, hints: cost, record } = earned;
    const time = `Time ${formatTime(elapsed)}${record ? ', your fastest yet' : ''}.`;
    return `${fill} for the squares, ${care} for care${cost ? `, less ${cost} for hints` : ''}. ${time}`;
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
    default: return ['Kakuro', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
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
    ask(null);
    btnNew.hidden = !(menu && underway);
    btnEnd.hidden = !(menu && underway && score > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu;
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
    selected = map.squares.find((i) => !numbers[i]) || map.squares[0];
    describe();
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), reached);
    const paid = loadRecords(POINTS_KEY)[pick - 1];
    const fastest = loadRecords(TIMES_KEY)[pick - 1];
    const records = [paid === null ? [] : `best ${paid}`, fastest === null ? [] : `fastest ${formatTime(fastest)}`].flat();
    byId('pick-name').textContent = `${pick}. ${BOARDS[pick - 1].name}`;
    byId('pick-best').textContent = records.join(', ') || 'not finished yet';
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
    unbank();
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, board);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** Takes the banked score off the list, so that it can go back on with its name. */
function unbank() {
    if (banked) dropScore(banked);
    banked = null;
}

/** The page may never come back once it is hidden, so nothing may be left unsaved. */
function keepAll() {
    if (state === 'playing') saveJourney();
    if (!signing) return;
    unbank();
    banked = { name: cleanName(nameInput.value.trim() || store.get(NAME_KEY)), score, board };
    addScore(banked.name, score, board);
}

function goHome() {
    keepUnsignedScore();
    if (state === 'playing') saveJourney(); // for the time since the last move
    if (state === 'cleared') loadBoard(board + 1); // as it was saved
    if (state === 'over') restoreJourney(); // another tab may have begun one
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney() {
    if (state === 'over') {
        goHome();
        if (underway) return; // another tab has begun one: ask, do not drop it
    }
    if (underway) signScore(store.get(NAME_KEY)); // the journey left behind
    startJourney(pick);
}

/** Has one button ask to be pressed again, or none. */
function ask(button) {
    asked = button;
    btnNew.textContent = 'New journey here';
    btnEnd.textContent = 'End and keep score';
    if (button) button.textContent = 'Press again to drop this board';
}

/** Runs a button that gives up the board in hand, at the second press if anything is on it. */
function giveUp(button, run) {
    return (e) => {
        if (asked === button ? e.detail > 1 : numbers.some((v, i) => isFree(i) && (v || notes[i]))) ask(button);
        else run();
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

window.addEventListener('pagehide', keepAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepAll(); });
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
    byId('live').textContent = `Notes ${on ? 'on' : 'off'}.`;
}

/** Puts a number, or a note of one, on the chosen square. */
function enter(v, asNote = noting) {
    use(asNote ? toggleNote : writeNumber, selected, v);
}

/** Numbers in words: "1, 2 and 9", or "1 to 4 or 9" for a run of three or more. */
function listed(values, last = 'and') {
    const words = [];
    for (let k = 0; k < values.length;) {
        let end = k;
        while (values[end + 1] === values[end] + 1) end++;
        if (end - k < 2) end = k;
        words.push(end > k ? `${values[k]} to ${values[end]}` : values[k]);
        k = end + 1;
    }
    return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`;
}

function hintText({ kind, squares, square, value, across, down, other }) {
    if (kind === 'wrong') {
        return squares.length === 1 ? `${rowColumn(squares[0])} was not right, and has been rubbed out.` : `${squares.length} numbers were not right, and have been rubbed out.`;
    }
    const found = `${rowColumn(square)} is ${value}: `;
    const left = [across, down].map((bits, k) => ({ bits, run: nameOf(runsOf(square)[k]) }));
    const sure = left.find(({ bits }) => isOne(bits));
    if (sure) return `${found}${sure.run} leaves nothing else.`;
    const why = left.filter(({ bits }) => bits !== EVERY).map(({ bits, run }) => `${run} leaves ${listed(listBits(bits), 'or')}`);
    if (other) why.push(`${listed(listBits(other))} would go wrong further on`);
    return `${found}${why.join('; ')}.`;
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

/** Undoes, and goes to the square that changed if it is another. */
function undoMove() {
    const [before, noted] = [numbers, notes];
    const changed = undo() ? map.squares.filter((i) => numbers[i] !== before[i] || notes[i] !== noted[i]) : [];
    if (changed.length) {
        note = '';
        if (!changed.includes(selected)) [selected] = changed;
    }
    refresh();
    describe();
}

const TOOLS = {
    'btn-notes': () => setNoting(!noting),
    'btn-erase': () => use(erase, selected),
    'btn-undo': undoMove,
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
    const along = (at, length) => Math.floor((at / length) * size);
    const i = along(e.clientY - box.top, box.height) * size + along(e.clientX - box.left, box.width);
    if (isSquare(i)) select(i);
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const LETTERS = {
    n: 'btn-notes', u: 'btn-undo', h: 'btn-hint', r: 'btn-restart', m: 'btn-menu', Escape: 'btn-menu',
    0: 'btn-erase', Backspace: 'btn-erase', Delete: 'btn-erase',
};

/** Tells a screen reader about the chosen square, and what the line under the board says. */
function describe() {
    const what = numbers[selected]
        ? `${numbers[selected]}${fixed.has(selected) ? ', set by a hint' : ''}${isWrong(selected) ? ', wrong' : ''}`
        : `empty${notes[selected] ? `, notes ${listed(listBits(notes[selected]))}` : ''}`;
    byId('live').textContent = `${rowColumn(selected)}: ${what}. ${statusText()}`;
}

/** Goes to the next white square that way, over any black cells. */
function moveSelected([dr, dc]) {
    let [r, c] = [Math.floor(selected / size) + dr, (selected % size) + dc];
    for (; r >= 0 && c >= 0 && r < size && c < size; r += dr, c += dc) {
        if (isSquare(r * size + c)) return select(r * size + c);
    }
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

/** The key pressed: a letter by its place on the keyboard if that types no Latin one. */
function readKey({ key, code }) {
    if (code === 'Digit0') return '0';
    if (/^[^\x00-\x7f]$/.test(key) && /^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    return key.length === 1 ? key.toLowerCase() : key;
}

document.addEventListener('keydown', (e) => {
    if (state !== 'playing') return;
    const key = readKey(e);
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

setInterval(() => {
    if (document.hidden) return;
    tick(1);
    byId('time').textContent = formatTime(elapsed);
}, 1000);

// ---------------------------------------------------------------------------

loadBoard(1);
restoreJourney();
showScreen('menu');
refresh();
