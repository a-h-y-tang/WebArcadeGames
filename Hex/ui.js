// Hex: the words around the board, the menus, input and fitting the screen.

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
    blue: 'Blue is thinking…',
    swapped: 'Blue took your stone, turned over the long diagonal. Your move.',
    marked: 'Tap Place, or the same cell again, to play there.',
    tap: 'Your turn. Tap a cell to mark it.',
    turn: 'Your turn.',
    won: 'You have joined your two sides!',
    lost: 'Blue has joined its two sides.',
};

// Between two players, by side.
const DUO_TIPS = {
    [RED]: { turn: 'Red to play: join top to bottom.', swap: 'Red may press Swap to take the stone, or play on.', won: 'Red has joined top to bottom!' },
    [BLUE]: { turn: 'Blue to play: join left to right.', swap: 'Blue may press Swap to take Red’s stone, or play on.', won: 'Blue has joined left to right!' },
};

// By the keys of reasonFor() in think.js.
const HINTS = {
    win: 'The ringed cell joins your two sides.',
    block: 'Block the ringed cell, or the other side wins there.',
    bridge: 'The ringed cell makes a bridge: two ways to join, so one is always left.',
    strong: 'The ringed cell is a strong one.',
    swap: 'The first stone is a strong one. Press Swap to take it.',
};

function tipText() {
    const { table } = game;
    if (game.state === 'idle') return '';
    if (game.state === 'over') return duo ? DUO_TIPS[result.winner].won : TIPS[result.kind];
    if (!isYours(table.turn)) return TIPS.blue;
    if (game.notice) return TIPS[game.notice];
    if (marksFirst() && marked >= 0) return TIPS.marked;
    if (game.hint) return HINTS[game.hint.why];
    if (duo) return isFresh() ? DUO.tip : DUO_TIPS[table.turn][table.canSwap ? 'swap' : 'turn'];
    if (isFresh()) return placeNow().tip;
    if (table.moves.length === 2 && table.moves[1] === SWAP) return TIPS.swapped;
    return marksFirst() ? TIPS.tap : TIPS.turn;
}

function render() {
    // Once a game is over the journey has moved on; show the place just played.
    const { place = pick, score = 0, tries = TRIES } = (duo ? null : result || journey) || {};
    const { table } = game;
    for (const el of document.querySelectorAll('.solo')) el.hidden = duo;
    const turn = byId('turn');
    turn.textContent = game.state === 'over' ? '–' : duo ? sideName(table.turn) : table.turn === RED ? 'You' : 'Blue';
    turn.className = game.state === 'over' ? '' : sideName(table.turn).toLowerCase();
    byId('moves').textContent = table.stones;
    byId('place').textContent = `${place}/${PLACES.length}`;
    byId('score').textContent = score;
    byId('tries').textContent = tries;
    byId('place-name').textContent = duo ? DUO.name : PLACES[place - 1].name;

    byId('tip').textContent = tipText();
    btnPlace.disabled = !yourTurn() || marked < 0;
    byId('btn-swap').disabled = !yourTurn() || !table.canSwap;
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
        return ['How to play', '', 'You are Red. Take turns with Blue to put a stone on any empty cell. '
            + 'Join the red top to the red bottom with an unbroken chain and you win. '
            + 'Blue wins by joining left to right. One side always can, so there are no draws. '
            + 'Going first is a big help, so the other side may answer the very first stone by taking it with Swap. '
            + 'It is then turned over the long diagonal, where it is worth just as much to its new owner. '
            + 'Win a place to go on to the next; you have three tries to lose. '
            + 'Fewer stones win more points, and each hint, undo or restart costs a few.', ''];
    }
    if (name === 'result') return resultText();
    return ['Hex', quote(PLACES[(journey ? journey.place : pick) - 1]),
        'Find a way across the six-sided cells, from top to bottom, before Blue crosses from left to right. Twelve crossings from the Bible, or two players on one screen.',
        journey ? `Continue place ${journey.place}` : 'Begin'];
}

const scoresText = () => (loadScores().length ? '' : 'No scores yet. Yours could be the first!');

function resultText() {
    const { kind, place, points, score, tries, ended, finished, winner, stones } = result;
    if (kind === 'duo') return [`${sideName(winner)} wins`, '', `${DUO_TIPS[winner].won} ${stones} stones played.`, 'Play again'];
    const { name } = PLACES[place - 1];
    if (finished) return ['All twelve crossings', quote(PLACES[place - 1]), `You found a way through them all. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `${kind === 'lost' ? 'Blue got across first. ' : ''}You reached place ${place}, ${name}. Your score is ${score}.`, `Begin at place ${place}`];
    if (kind === 'won') return ['You are across', quote(PLACES[place - 1]), `${name}: ${points} points.`, `On to place ${place + 1}`];
    return ['Blue got across first', '', `${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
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
    byId('btn-duo').hidden = !menu;
    byId('btn-duo').textContent = loadDuo().length ? 'Two players: continue' : 'Two players';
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
    if (screen === 'result' && result.place) pick = Math.min(result.place, loadReached());
    showScreen('menu');
}

const canResume = () => game.state === 'playing' && paused;

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitBlue();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.kind === 'duo') startDuo();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.place);
    else if (!journey) newJourney(pick);
    else if (canResume() && !duo) resume();
    else playPlace();
}

function playDuo() {
    keepUnsignedScore();
    if (canResume() && duo) resume(); else startDuo();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-duo').addEventListener('click', playDuo);
byId('btn-swap').addEventListener('click', swap);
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

const FINGER = 40; // CSS pixels: cells narrower than this are easy to miss

/** Whether a tap only marks a cell, to be played with Place or a second tap. */
function marksFirst() {
    const { size } = game.table;
    return onTouch() && ROOT3 * Math.min(innerWidth / boardWidth(size), innerHeight / boardHeight(size)) < FINGER;
}

let pressed = null; // while a finger or button is down: { marked }, as it was before

function cellUnder(e) {
    const box = canvas.getBoundingClientRect();
    return cellNear(e.clientX - box.left, e.clientY - box.top);
}

/** Shows which cell will be chosen. */
function aim(e) {
    const i = cellUnder(e);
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
    const i = cellUnder(e);
    if (i < 0) {
        render();
    } else if (marksFirst() && e.pointerType !== 'mouse' && i !== before) {
        if (mayPlay(i)) mark(i);
        render();
    } else {
        choose(i);
    }
});

function mark(i) {
    marked = i;
    const what = ['empty', 'red stone', 'blue stone'][game.table.cells[i]];
    say(`${cellName(i)}, ${what}.`);
}

/** Plays on the marked cell. The keys stay where they are; a finger starts afresh. */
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
    const { size } = game.table;
    let next = Math.floor(size / 2) * (size + 1); // the first press only shows where the keys are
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
    const act = { u: undo, s: swap, h: showHint, r: restart, m: toggleMenu }[e.key.toLowerCase()];
    if (act) act();
});

function toggleMenu() {
    if (screen === 'menu' && canResume()) resume(); else showMenu();
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_WIDTH = 200;
const MAX_WIDTH = 1100;

/**
 * Makes the board as large as the window has room for. In a short, wide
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
    const { size } = game.table;
    const shape = boardHeight(size) / boardWidth(size);
    view.w = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.floor(Math.min(roomW, roomH / shape))));
    view.h = Math.floor(view.w * shape);
    view.r = view.w / boardWidth(size);
    wrap.style.setProperty('--view', `${view.w}px`);
    canvas.style.height = `${view.h}px`;
    // Back the canvas with real device pixels so it stays sharp.
    const sharp = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(view.w * sharp);
    canvas.height = Math.round(view.h * sharp);
    draw();
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event, and boards differ in size: compare a cheap key
// and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className, game.table.size, duo].join();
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
