// Four Anchors: the words around the board, the menus, input and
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
    if (game.state === 'gameover') return game.winner === 'draw' ? 'It’s a draw!' : `${WINNER[game.winner]} wins!`;
    if (game.state !== 'playing') return '';
    if (game.hint >= 0) return `Column ${game.hint + 1} is a strong cast.`;
    if (twoPlayers) return `${sideName(game.pos.turn)} to cast.`;
    if (game.pos.turn === YELLOW) return 'Yellow is choosing…';
    return untouched() ? PLACES[voyage.place - 1].tip : 'Your turn: cast a red anchor.';
}

const WINNER = { red: 'Red', yellow: 'Yellow' };

/** The place on show: once a game is over the voyage has moved on, so the one just played. */
const placeShown = () => ({ place: pick, score: 0, tries: TRIES, ...voyage, ...result });

function render() {
    const playing = game.state === 'playing';
    const tally = twoPlayers ? sitting : loadRecord();
    byId('red-wins').textContent = tally.red;
    byId('yellow-wins').textContent = tally.yellow;
    byId('chip-red').classList.toggle('active', playing && game.pos.turn === RED);
    byId('chip-yellow').classList.toggle('active', playing && game.pos.turn === YELLOW);

    const from = twoPlayers ? null : placeShown();
    byId('place').textContent = from ? `${from.place}/${PLACES.length}` : '—';
    byId('score').textContent = from ? from.score : '—';
    byId('tries').textContent = from ? from.tries : '—';
    byId('place-name').textContent = from ? `${PLACES[from.place - 1].name} · ${PLACES[from.place - 1].ref}` : 'Two players';

    byId('tip').textContent = tipText();
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = !playing || untouched();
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
let pick = 1;          // the place chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', scoresText(), ''];
    if (name === 'help') {
        return ['How to play', '', 'You cast red anchors and Yellow casts its own, turn about. An anchor sinks to the lowest free place '
            + 'in its column. Get four of yours in a line, across, up or slanting, before Yellow does. '
            + 'Rocks belong to nobody. Win to sail on to the next place; the fewer anchors it takes, the more you score. '
            + 'You have three tries to lose. Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Four Anchors', '“…they cast four anchors out of the stern, and wished for the day.” Acts 27:29',
        'Sail with Paul from Adramyttium to safe land. At each place, be first to set four anchors in a line.',
        voyage ? `Continue at place ${voyage.place}` : 'Set sail'];
}

function scoresText() {
    const { red, yellow, draws } = loadRecord();
    const record = red + yellow + draws ? `Your games: ${red} won, ${draws} drawn, ${yellow} lost.` : '';
    return loadScores().length ? record : `No scores yet. Yours could be the first! ${record}`;
}

function resultText() {
    const { kind, free, place, points, score, tries, ended, finished } = result;
    if (result.twoPlayers) return [kind === 'draw' ? 'A draw' : `${WINNER[kind]} wins`, '', '', 'Play again'];
    const { name } = PLACES[place - 1];
    const won = `Red wins with ${plural(free, 'place')} to spare.`;
    if (finished) return [name, quote(PLACES[place - 1]), `${won} Your score is ${score}.`, 'New voyage'];
    if (ended) return ['The voyage ends', '', `You reached place ${place}, ${name}. Your score is ${score}.`, `Set sail from place ${place}`];
    if (kind === 'red') return [name, quote(PLACES[place - 1]), `${won} ${points} points.`, `Sail on to place ${place + 1}`];
    if (kind === 'yellow') return ['Yellow wins this one', '', `${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', 'It costs you nothing.', 'Play it again'];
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
    byId('btn-end').hidden = !menu || !voyage;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(voyage) || loadReached() < 2;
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
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    // Not `disabled`, which would drop the focus.
    byId('btn-prev').setAttribute('aria-disabled', pick === 1);
    byId('btn-next').setAttribute('aria-disabled', pick === loadReached());
}

/** Chooses the place to begin from. */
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
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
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
    if (screen === 'result' && result && result.place) pick = Math.min(result.place, loadReached());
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
    else if (screen === 'result' && result.ended) newVoyage(result.finished ? 1 : result.place);
    else if (!voyage) newVoyage(pick);
    else if (canResume() && !twoPlayers) resume();
    else playHere();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-undo').addEventListener('click', undo);
byId('btn-hint').addEventListener('click', showHint);
byId('btn-restart').addEventListener('click', restart);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endVoyage);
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

/** The column at a pointer, or -1 off the board. */
function columnUnder(e) {
    const box = canvas.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    return x >= 0 && x < 1 && y >= 0 && y < 1 ? Math.floor(x * COLS) : -1;
}

/** Notes the column under the mouse or a pressing finger. */
function point(col) {
    if (col === pointed && !(col >= 0 && cursor >= 0)) return;
    if (col >= 0) cursor = -1;
    pointed = col;
    draw();
}

// The cast is made when the press ends, so it can slide to another column first,
// or off the board to call it off.
let pressing = false;
canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pressing = true;
    canvas.setPointerCapture(e.pointerId);
    point(columnUnder(e));
});
canvas.addEventListener('pointermove', (e) => { if (e.isPrimary) point(columnUnder(e)); });
canvas.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !pressing) return;
    pressing = false;
    const col = columnUnder(e);
    point(e.pointerType === 'mouse' ? col : -1); // a lifted finger points at nothing
    if (col >= 0) choose(col);
});
canvas.addEventListener('pointercancel', () => { pressing = false; point(-1); });
canvas.addEventListener('pointerleave', () => { if (!pressing) point(-1); });

/** Moves the keyboard cursor one column, from the middle at first. */
function moveCursor(by) {
    cursor = Math.max(0, Math.min(COLS - 1, (cursor < 0 ? 3 : cursor) + by));
    const at = landingCell(game.pos, cursor);
    say(`Column ${cursor + 1}, ${at < 0 ? 'full' : `level ${ROWS - Math.floor(at / COLS)}`}.`);
    draw();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by && yourTurn()) {
        e.preventDefault();
        moveCursor(by);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from the last move
        return;
    }
    if (/^[1-7]$/.test(e.key)) {
        choose(Number(e.key) - 1);
    } else if ((e.key === 'ArrowDown' || ((e.key === 'Enter' || e.key === ' ') && !onButton)) && cursor >= 0 && yourTurn()) {
        e.preventDefault();
        choose(cursor);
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
const MAX_VIEW = 760;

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

restoreVoyage();
pick = loadReached();
if (voyage) game.pos = voyage.cells ? savedPosition(voyage) : startPosition(); // seen behind the menu
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
