// Checkers: the words around the board, the menus, input and fitting
// the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Around the board
// ---------------------------------------------------------------------------

/** The table on show. Once a game is over the run has moved on, but the board has not. */
const shownTable = () => (result || run || { table: pick }).table;

function tipText() {
    if (game.state !== 'playing') return '';
    if (game.notice) return game.notice;
    if (game.pos.turn === BLACK) return 'Black is thinking…';
    if (game.hint) return 'The ringed move is a strong one.';
    if (game.draft) return 'Keep jumping: choose which way to go.';
    const left = QUIET_LIMIT - quietTurns(game.pos);
    if (left <= 20) return `Without a jump the game is a draw in ${plural(left, 'turn')}.`;
    if (game.selected >= 0) return 'Now choose where it goes.';
    if (isFresh()) return TABLES[shownTable() - 1].tip;
    if (jumpers().length) return 'You must jump, with a ringed piece.';
    return 'Your turn: choose a red piece.';
}

function render() {
    const cells = shownCells();
    for (const [side, name] of [[RED, 'red'], [BLACK, 'black']]) {
        const kings = kingsLeft(cells, side);
        byId(`${name}-left`).textContent = piecesLeft(cells, side);
        byId(`${name}-kings`).textContent = kings ? plural(kings, 'king') : '';
        byId(`chip-${name}`).classList.toggle('active', game.state === 'playing' && game.pos.turn === side);
    }

    const { score = 0, tries = TRIES } = result || run || {};
    byId('table').textContent = `${shownTable()}/${TABLES.length}`;
    byId('score').textContent = score;
    byId('tries').textContent = tries;
    byId('table-name').textContent = TABLES[shownTable() - 1].name;

    byId('tip').textContent = tipText();
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = game.state !== 'playing' || isFresh();
    draw();
}

// Everything said in one go is read out together.
let spoken = [];
function say(text) {
    if (!spoken.length) {
        queueMicrotask(() => {
            byId('live').textContent = spoken.join(' ');
            spoken = [];
        });
    }
    spoken.push(text);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help', or '' over a game
let pick = 1;          // the table chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const WHY = {
    won: { taken: 'You took every black piece.', stuck: 'Black has no move left.' },
    lost: { taken: 'Your last piece was taken.', stuck: 'You have no move left.' },
    draw: {
        repeat: 'The same position came up three times.',
        quiet: 'There were 40 moves each without a jump or a man moved.',
    },
};

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'You play red. Men move one square diagonally forward. Jump a black piece next to you '
            + 'to take it, when the square beyond is empty. If you can jump you must, and you keep jumping as long as you can. '
            + 'Reach the far row and your man is a king, which can go backward too. '
            + 'Take every black piece, or leave Black without a move, to win. '
            + 'Each win opens the next table. You have three tries to lose; a draw uses none. '
            + 'Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Checkers', quote(TABLES[(run ? run.table : pick) - 1]),
        'Twelve tables are set out around the church, and the player at each is a little better than the last.',
        run ? `Continue table ${run.table}` : 'Begin'];
}

function resultText() {
    const { kind, why, table, points, score, tries, ended, finished } = result;
    const { name } = TABLES[table - 1];
    const reason = kind === 'left' ? '' : `${WHY[kind][why]} `;
    if (finished) return ['All twelve tables!', quote(TABLES[table - 1]), `${reason}You have won at the last of them. Your score is ${score}.`, 'New run'];
    if (ended) return ['Well played', '', `${reason}You reached table ${table}, ${name}. Your score is ${score}.`, `Begin at table ${table}`];
    if (kind === 'won') return ['You win!', quote(TABLES[table - 1]), `${reason}${points} points.`, `On to table ${table + 1}`];
    if (kind === 'lost') return ['Black wins this one', '', `${reason}${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', `${reason}It costs you nothing.`, 'Play it again'];
}

function showScreen(name) {
    clearTimeout(timer);
    paused = true;
    screen = name;
    const [title, verse, text, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-verse').textContent = verse;
    byId('overlay-text').textContent = text;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    byId('btn-scores').hidden = !menu;
    byId('btn-help').hidden = !menu;
    byId('btn-end').hidden = !menu || !run;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(run) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended) && rankOf(result.score) >= 0;
    if (ended && !signing) signScore(''); // not a top score: only clears the save
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the name would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    result = null; // the last run is done with: the board behind shows this table
    showPick();
    render();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${TABLES[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(TABLES[pick - 1]);
    // Not `disabled`, which would drop the focus.
    byId('btn-prev').setAttribute('aria-disabled', pick === 1);
    byId('btn-next').setAttribute('aria-disabled', pick === loadReached());
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.table]) row.insertCell().textContent = text;
        return row;
    }));
}

/** A top five score left without signing is kept under the last name used. */
function keepUnsignedScore() {
    if (!signing) return;
    signing = false;
    signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function showMenu() {
    keepUnsignedScore();
    if (game.state === 'over' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result') pick = Math.min(result.table, loadReached());
    showScreen('menu');
}

const canResume = () => game.state === 'playing' && paused;

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitBlack();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.ended) newRun(result.finished ? 1 : result.table);
    else if (!run) newRun(pick);
    else if (canResume()) resume();
    else playTable();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-undo').addEventListener('click', undo);
byId('btn-hint').addEventListener('click', showHint);
byId('btn-restart').addEventListener('click', restart);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endRun);
byId('btn-prev').addEventListener('click', () => choosePick(pick - 1));
byId('btn-next').addEventListener('click', () => choosePick(pick + 1));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    signing = false;
    const name = nameInput.value.trim();
    if (name) store.set(NAME_KEY, cleanName(name));
    const rank = signScore(name);
    nameForm.hidden = true;
    showScores(true, rank);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    const i = squareNear(((e.clientX - box.left) * viewSize) / box.width, ((e.clientY - box.top) * viewSize) / box.height);
    cursor = -1;
    choose(i);
});

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The dark square that way: the next one along a row, or the one above or below. */
function squareToward(from, [dx, dy]) {
    const row = rowOf(from) + dy, place = (from & 3) + dx; // `place` counts the four dark squares of a row
    return row < 0 || row >= SIZE || place < 0 || place > 3 ? from : row * 4 + place;
}

const PIECE_NAMES = ['empty', 'your man', 'black man', 'your king', 'black king'];

function moveCursor(direction) {
    document.activeElement.blur(); // or Enter would press the last button clicked
    // The first press only shows where the keys are.
    cursor = cursor < 0 ? SQUARES - MEN + 1 : squareToward(cursor, direction);
    say(`${squareName(cursor)}, ${PIECE_NAMES[shownCells()[cursor]]}${targets().includes(cursor) ? ', you can go there' : ''}.`);
    draw();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    if (ARROWS[e.key] && yourTurn()) {
        e.preventDefault();
        moveCursor(ARROWS[e.key]);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from the last move
        return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && cursor >= 0 && yourTurn()) {
        e.preventDefault();
        choose(cursor);
    } else if (e.key === 'Escape' && screen) {
        if (screen !== 'menu') showMenu();
        else if (canResume()) resume();
    }
    const act = { u: undo, h: showHint, r: restart, m: toggleMenu }[e.key.toLowerCase()];
    if (act) act();
});

function toggleMenu() {
    if (screen === 'menu' && canResume()) resume(); else showMenu();
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 160;
const MAX_VIEW = 800;

/**
 * Makes the board the largest square the window has room for. In a short, wide
 * window, such as a phone on its side, everything else goes beside it.
 */
function fitBoard() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    wrap.classList.toggle('side', side);
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    let roomW = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let roomH = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (side) {
        roomW -= num(getComputedStyle(wrap).getPropertyValue('--column')) + num(getComputedStyle(wrap).columnGap);
    } else {
        for (const part of wrap.children) {
            if (part !== canvas && part.offsetHeight) roomH -= part.offsetHeight + num(getComputedStyle(wrap).rowGap);
        }
    }
    viewSize = Math.max(MIN_VIEW, Math.min(MAX_VIEW, Math.floor(Math.min(roomW, roomH))));
    wrap.style.setProperty('--view', `${viewSize}px`);
    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(viewSize * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    draw();
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event: compare a cheap key and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

restoreRun();
pick = loadReached();
game.pos = (run && run.pos) || opening(RED); // the board behind the menu
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
