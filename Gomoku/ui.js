// Gomoku: the words around the board, the menus, input and fitting the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const btnPlace = byId('btn-place');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

// ---------------------------------------------------------------------------
// Around the board
// ---------------------------------------------------------------------------

const TIPS = {
    taken: 'There is already a stone there.',
    white: 'White is thinking…',
    marked: 'Tap Place, or the same point again, to play there.',
    tap: 'Your turn. Tap a point to mark it.',
    turn: 'Your turn.',
    won: 'You have five in a row!',
    lost: 'White has five in a row.',
    draw: 'Neither side has room left for five.',
};

// By the keys of reasonFor() in rules.js.
const HINTS = {
    five: 'The ringed point makes five.',
    block: 'Block the ringed point, or White makes five there.',
    fours: 'The ringed point starts a run of fours that White cannot stop.',
    strong: 'The ringed point is a strong one.',
};

function tipText() {
    if (game.state === 'idle') return '';
    if (game.state === 'over') return TIPS[result.kind];
    if (game.table.turn === WHITE) return TIPS.white;
    if (game.notice) return TIPS[game.notice];
    if (marksFirst() && marked >= 0) return TIPS.marked;
    if (game.hint) return HINTS[game.hint.why];
    if (isFresh()) return placeNow().tip;
    return marksFirst() ? TIPS.tap : TIPS.turn;
}

function render() {
    // Once a game is over the journey has moved on; show the place just played.
    const { place = pick, score = 0, tries = TRIES } = result || journey || {};
    byId('turn').textContent = game.state === 'over' ? '–' : game.table.turn === BLACK ? 'You' : 'White';
    byId('moves').textContent = game.table.moves.length;
    byId('place').textContent = `${place}/${PLACES.length}`;
    byId('score').textContent = score;
    byId('tries').textContent = tries;
    byId('place-name').textContent = PLACES[place - 1].name;

    byId('tip').textContent = tipText();
    btnPlace.disabled = !yourTurn() || marked < 0;
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = game.state !== 'playing' || isFresh();
    maybeFit();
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
let pick = 1;          // the place chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', scoresText(), ''];
    if (name === 'help') {
        return ['How to play', '', 'You play black and White is the computer. Take turns putting a stone on any empty point. '
            + 'The first to get five in an unbroken row wins: across, down or on a slant. More than five wins too. '
            + 'If neither side has room left for five, it is a draw. '
            + 'Win a place to go on to the next; you have three tries to lose. '
            + 'Fewer stones win more points, and each hint, undo or restart costs a few.', ''];
    }
    if (name === 'result') return resultText();
    return ['Gomoku', quote(PLACES[(journey ? journey.place : pick) - 1]),
        'Get five stones in a row before White does. Follow David through twelve places, with a harder game at almost every one.',
        journey ? `Continue place ${journey.place}` : 'Begin'];
}

function scoresText() {
    const wins = loadWins();
    const won = wins ? `${wins} ${wins === 1 ? 'game' : 'games'} won so far.` : '';
    return loadScores().length ? won : `No scores yet. Yours could be the first! ${won}`.trim();
}

function resultText() {
    const { kind, place, points, score, tries, ended, finished } = result;
    const { name } = PLACES[place - 1];
    if (finished) return ['All twelve places', quote(PLACES[place - 1]), `Five in a row, all the way to ${name}. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `${kind === 'lost' ? 'White made five in a row. ' : ''}You reached place ${place}, ${name}. Your score is ${score}.`, `Begin at place ${place}`];
    if (kind === 'won') return [`${name} is yours`, quote(PLACES[place - 1]), `Five in a row! ${points} points.`, `On to place ${place + 1}`];
    if (kind === 'lost') return ['White has this one', '', `White made five in a row. ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', 'Neither side has room left for five. It costs you nothing.', 'Play it again'];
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
    byId('btn-end').hidden = !menu || !journey;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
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
    (signing && !onTouch() ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    showPick();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(PLACES[pick - 1]);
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
    if (game.state === 'over' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result') pick = Math.min(result.place, loadReached());
    showScreen('menu');
}

const canResume = () => game.state === 'playing' && paused;

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitWhite();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.place);
    else if (!journey) newJourney(pick);
    else if (canResume()) resume();
    else playPlace();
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

const onTouch = () => document.documentElement.classList.contains('tc-touch');

const FINGER = 40; // CSS pixels: points closer together than this are easy to miss

/** Whether a tap only marks a point, to be played with Place or a second tap. */
const marksFirst = () => onTouch() && Math.min(innerWidth, innerHeight) / game.table.size < FINGER;

let pressed = null; // while a finger or button is down: { marked }, as it was before

function pointUnder(e) {
    const box = canvas.getBoundingClientRect();
    return pointNear(e.clientX - box.left, e.clientY - box.top);
}

/** Shows which point will be chosen. */
function aim(e) {
    const i = pointUnder(e);
    if (e.pointerType === 'mouse') {
        if (hover === i) return;
        hover = i;
    } else if (pressed) {
        marked = i;
    }
    draw();
}

canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pressed = { marked };
    canvas.setPointerCapture(e.pointerId); // so that letting go off the board is noticed
    if (e.pointerType === 'mouse') marked = -1; // the mouse takes over from the keys
    aim(e);
});
canvas.addEventListener('pointermove', (e) => { if (e.isPrimary) aim(e); });
canvas.addEventListener('pointerleave', () => { hover = -1; draw(); });
canvas.addEventListener('pointercancel', () => {
    pressed = null;
    marked = -1;
    render();
});
canvas.addEventListener('pointerup', (e) => {
    if (!pressed || !e.isPrimary) return;
    const before = pressed.marked;
    pressed = null;
    marked = -1;
    const i = pointUnder(e);
    if (i < 0) {
        render();
    } else if (marksFirst() && e.pointerType !== 'mouse' && i !== before) {
        if (canPlay(i)) mark(i);
        render();
    } else {
        choose(i);
    }
});

function mark(i) {
    marked = i;
    const what = ['empty', 'your stone', 'white stone'][game.table.cells[i]];
    say(`${pointName(i)}, ${what}.`);
}

/** Plays on the marked point. The keys stay where they are; a finger starts afresh. */
function playMarked() {
    const i = marked;
    if (i < 0 || !yourTurn()) return;
    if (marksFirst()) marked = -1;
    choose(i);
}
btnPlace.addEventListener('click', playMarked);

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function moveMark([dx, dy]) {
    document.activeElement.blur(); // or Enter would press the last button clicked
    const { size, cells } = game.table;
    let next = (cells.length - 1) / 2; // the first press only shows where the keys are
    if (marked >= 0) {
        const clamp = (v) => Math.min(size - 1, Math.max(0, v));
        next = clamp(Math.floor(marked / size) + dy) * size + clamp(marked % size + dx);
    }
    mark(next);
    render();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    if (ARROWS[e.key] && yourTurn()) {
        e.preventDefault();
        moveMark(ARROWS[e.key]);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from the last move
        return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && marked >= 0 && yourTurn()) {
        e.preventDefault();
        playMarked();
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
    btnPlace.hidden = !marksFirst();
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
// help, without a resize event, and boards differ in size: compare a cheap key
// and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className, game.table.size].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

restoreJourney();
pick = loadReached();
const behind = PLACES[(journey ? journey.place : pick) - 1]; // the board behind the menu
game.table = new Table(behind.size, behind.first, journey ? journey.moves : []);
showScreen('menu');
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
