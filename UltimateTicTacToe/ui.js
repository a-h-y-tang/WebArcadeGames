// Ultimate Tic-Tac-Toe: the words around the board, the menus, input and
// fitting the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

// ---------------------------------------------------------------------------
// Around the board
// ---------------------------------------------------------------------------

function tipText() {
    if (game.state !== 'playing') return '';
    if (game.hint) return 'The ringed cell is a strong move.';
    const { turn, active } = game.pos;
    if (!twoPlayers && turn === O) return 'O is thinking…';
    if (!twoPlayers && untouched()) return ROUNDS[journey.round - 1].tip;
    const where = active === ANY ? 'any open board' : `the ${PLACES[active]} board`;
    return twoPlayers ? `${sideName(turn)} to play, in ${where}.` : `Your turn: play in ${where}.`;
}

function render() {
    const playing = game.state === 'playing';
    byId('x-boards').textContent = boardsWon(X);
    byId('o-boards').textContent = boardsWon(O);
    byId('chip-x').classList.toggle('active', playing && game.pos.turn === X);
    byId('chip-o').classList.toggle('active', playing && game.pos.turn === O);

    // Once a game is over the journey has moved on; show the round just played.
    const from = twoPlayers ? null : { round: pick, score: 0, tries: TRIES, ...journey, ...result };
    byId('round').textContent = from ? `${from.round}/${ROUNDS.length}` : '—';
    byId('score').textContent = from ? from.score : '—';
    byId('tries').textContent = from ? from.tries : '—';
    byId('round-name').textContent = from ? `${ROUNDS[from.round - 1].name} · ${ROUNDS[from.round - 1].ref}` : 'Two players';

    byId('tip').textContent = tipText();
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = !playing;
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

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help'
let pick = 1;          // the round chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', scoresText(), ''];
    if (name === 'help') {
        return ['How to play', '', 'You are X. Three in a row wins a small board, and three small boards in a row win the game. '
            + 'The cell you play sends O to the matching board: play a top right cell, and O must play in the top right board. '
            + 'O sends you in the same way. If that board is finished or closed, the next player may choose any open one. '
            + 'Win a round to go on to the next; you have three tries to lose. Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Ultimate Tic-Tac-Toe', '', 'Nine boards, and every move decides where the next one is played. Win three boards in a row.',
        journey ? `Continue round ${journey.round}` : 'Begin'];
}

function scoresText() {
    const { x, o, draws } = loadRecord();
    const record = x + o + draws ? `Your games: ${x} won, ${draws} drawn, ${o} lost.` : '';
    return loadScores().length ? record : `No scores yet. Yours could be the first! ${record}`;
}

function resultText() {
    const { kind, x, o, round, points, score, tries, ended, finished } = result;
    const boards = `${plural(x, 'board')} to ${o}.`;
    if (result.twoPlayers) return [kind === 'draw' ? 'A draw' : `${kind.toUpperCase()} wins`, '', boards, 'Play again'];
    if (finished) return ['All twelve rounds', quote(ROUNDS[round - 1]), `You win, ${boards} Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `You reached round ${round}, ${ROUNDS[round - 1].name}. Your score is ${score}.`, `Begin at round ${round}`];
    if (kind === 'x') return [ROUNDS[round - 1].name, quote(ROUNDS[round - 1]), `You win, ${boards} ${points} points.`, `On to round ${round + 1}`];
    if (kind === 'o') return ['O wins this one', '', `${boards} ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', `${boards} It costs you nothing.`, 'Play it again'];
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
    for (const id of ['btn-two', 'btn-scores', 'btn-help']) byId(id).hidden = !menu;
    byId('btn-two').textContent = twoPlayers && game.state === 'playing' ? 'Back to two players' : 'Two players';
    byId('btn-end').hidden = !menu || !journey;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended) && rankOf(result.score) >= 0;
    if (ended && !signing) signScore(null); // not a top score: only clears the save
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
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${ROUNDS[pick - 1].name}`;
    // Not `disabled`, which would drop the focus.
    byId('btn-prev').setAttribute('aria-disabled', pick === 1);
    byId('btn-next').setAttribute('aria-disabled', pick === loadReached());
}

/** Chooses the round to begin from. */
function changePick(by) {
    pick = Math.max(1, Math.min(loadReached(), pick + by));
    showPick();
    render();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.round]) row.insertCell().textContent = text;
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
    if (game.state === 'gameover' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result' && result && result.round) pick = Math.min(result.round, loadReached());
    if (game.state !== 'playing') result = null; // it has been seen
    showScreen('menu');
}

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitComputer();
    render();
}

const canResume = () => game.state === 'playing' && paused;

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.twoPlayers) playTwo();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.round);
    else if (!journey) newJourney(pick);
    else if (canResume() && !twoPlayers) resume();
    else playRound();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-undo').addEventListener('click', undo);
byId('btn-hint').addEventListener('click', showHint);
byId('btn-restart').addEventListener('click', restart);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endJourney);
byId('btn-two').addEventListener('click', () => {
    if (canResume() && twoPlayers) resume(); else playTwo();
});
byId('btn-prev').addEventListener('click', () => changePick(-1));
byId('btn-next').addEventListener('click', () => changePick(1));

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

function cellUnder(e) {
    const box = canvas.getBoundingClientRect();
    return cellAt(((e.clientX - box.left) * viewSize) / box.width, ((e.clientY - box.top) * viewSize) / box.height);
}

canvas.addEventListener('click', (e) => {
    const cell = cellUnder(e);
    cursor = null;
    if (cell) choose(...cell);
});

/** Notes the cell under the mouse. A finger points at nothing until it taps. */
function point(cell) {
    if (String(cell) === String(pointed) && !(cell && cursor)) return;
    if (cell) cursor = null;
    pointed = cell;
    draw();
}
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') point(cellUnder(e)); });
canvas.addEventListener('pointerleave', () => point(null));

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** Moves the keyboard cursor one cell, across all nine boards, from the middle at first. */
function moveCursor([down, right]) {
    const [b, c] = cursor || [4, 4];
    const clamp = (n) => Math.max(0, Math.min(8, n));
    const row = clamp(Math.floor(b / 3) * 3 + Math.floor(c / 3) + down);
    const col = clamp((b % 3) * 3 + (c % 3) + right);
    cursor = [Math.floor(row / 3) * 3 + Math.floor(col / 3), (row % 3) * 3 + (col % 3)];
    say(cursorText());
    draw();
}

function cursorText() {
    const mark = game.pos.cells[cellIndex(...cursor)];
    const what = mark ? sideName(mark) : canPlay(game.pos, ...cursor) ? 'you can play here' : 'not open';
    const targets = sendsTo();
    const sends = !targets.length ? '' : targets.length === 1
        ? `; sends ${sideName(other(game.pos.turn))} to the ${PLACES[targets[0]]} board` : '; gives a free choice';
    return `${cellName(...cursor)}, ${what}${sends}`;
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
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && cursor && yourTurn()) {
        e.preventDefault();
        choose(...cursor);
    } else if (e.key === 'Escape' && !overlay.hidden) {
        if (screen !== 'menu') showMenu();
        else if (canResume()) resume();
    }
    const act = { u: undo, h: showHint, r: restart, m: toggleMenu }[e.key.toLowerCase()];
    if (act) act();
});

function toggleMenu() {
    if (!overlay.hidden && screen === 'menu' && canResume()) resume(); else showMenu();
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

restoreJourney();
pick = loadReached();
if (journey) game.pos = journey.cells ? savedPosition(journey) : startPosition(); // seen behind the menu
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
