// Led to Water: figures, menus, input and fitting the screen.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnEnd = byId('btn-end');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

function updateHud() {
    byId('level').textContent = `${level}/${STALLS.length}`;
    byId('score').textContent = score;
    byId('moves').textContent = moves;
    byId('aim').textContent = aim;
    byId('best').textContent = best;
    byId('btn-undo').setAttribute('aria-disabled', !trail.length);
    redraw();
}

const KINDS = { ox: 'The ox', rack: 'Hay rack', manger: 'Manger', lamb: 'Lamb' };
const say = (text) => { byId('live').textContent = text; };

/** For screen readers: the piece in hand, where it is and which way it can go. */
function tellPicked() {
    const piece = piecesOf(board).find((p) => p.id === picked);
    if (!piece) return;
    const ways = waysOf(board, picked).join(' or ') || 'nowhere';
    say(`${KINDS[kindOf(piece)]}, row ${piece.r + 1}, column ${piece.c + 1}. It can go ${ways}.`);
}

function tellHint() {
    const [from, to] = [board, hint.board].map((b) => piecesOf(b).find((p) => p.id === hint.id));
    say(`${KINDS[kindOf(from)]} at row ${from.r + 1}, column ${from.c + 1}: move it to row ${to.r + 1}, column ${to.c + 1}.`);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;      // the stall chosen on the menu, from 1
let halfway = null;      // a journey that can be gone on with
let signing = false;     // a top five score is waiting for a name
let shownAt = -Infinity; // when the last card came up
let cardTimer = 0;

const CARD_DELAY = 700; // time to see the finished stall before the card covers it
const SETTLE_MS = 400;  // presses this soon after a card were meant for what it covered
const settling = () => performance.now() - shownAt < SETTLE_MS;

const GOAL = 'Clear a way through the stall, and lead the ox out by the gate to drink.';
const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const count = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;
const DONE = 'The ox is at the water';

function screenText(name) {
    const here = STALLS[level - 1];
    const total = `${score} pts`;
    const how = `${count(moves, 'move')}. The shortest way is ${aim}. This stall paid ${earned} of ${worthOf(level)}.`;
    switch (name) {
    case 'scores': return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Your journey is saved. You can leave and come back to it.', 'Resume'];
    case 'cleared': return [DONE, total, quote(here), `On to ${STALLS[level].name}`, how];
    case 'won': return ['All twelve are at the water', total, quote(here), 'Play again', how];
    case 'over': return ['Journey ended', total, `You came as far as ${here.name}, stall ${level} of ${STALLS.length}.`, 'New journey'];
    default: return ['Led to Water', '', '“Doth not each one of you on the sabbath loose his ox … from the stall, and lead him away to watering?” Luke 13:15', halfway ? 'Continue' : 'Start', GOAL];
    }
}

function showScreen(name) {
    clearTimeout(cardTimer);
    const afterStall = name === 'cleared' || name === 'won';
    if (afterStall) {
        byId('live').textContent = DONE;
        cardTimer = setTimeout(() => openCard(name), CARD_DELAY);
    } else {
        openCard(name);
    }
}

function openCard(name) {
    screen = name;
    halfway = name === 'menu' ? loadJourney() : null;
    const [title, line, sub, action, note = ''] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-note').textContent = note;
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space to start' : '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnNew.hidden = !halfway;
    btnEnd.hidden = name !== 'paused';
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    if (ended && !signing) store.remove(JOURNEY_KEY); // nothing to enter
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    byId('tools').inert = true; // Tab stays on the card
    overlay.scrollTop = 0;
    byId('live').textContent = [title, line, sub].filter(Boolean).join('. ');
    if (signing) {
        typing = false;
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    clearTimeout(cardTimer);
    overlay.classList.remove('visible');
    byId('tools').inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    redraw();
}

const cardIsUp = () => overlay.classList.contains('visible');

/** The chosen stall, and behind the menu the way it should look. */
function showPick() {
    pick = Math.max(1, Math.min(reached, pick));
    byId('pick-name').textContent = `${pick}. ${STALLS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    setOut(pick);
    updateHud();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.stall]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const place = addScore(name, score, level);
    store.remove(JOURNEY_KEY);
    best = loadBest();
    updateHud();
    return place;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = moves = 0;
    openCard('menu');
}

/** A fresh journey from the chosen stall. The score of one left halfway is not lost. */
function newJourney() {
    const left = loadJourney(); // read again: another tab may have entered it already
    if (left) addScore(store.get(NAME_KEY), left.score, left.stall);
    best = loadBest();
    startJourney(pick);
}

/** The main button of whichever card is up; Space does the same. */
function proceed() {
    if (!cardIsUp() || settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextStall();
    else if (screen === 'menu' && halfway) resumeJourney(halfway);
    else if (screen === 'menu') newJourney();
    else goHome(); // from the end of a journey, or the high scores
}

const settled = (then) => () => { if (!settling()) then(); };
btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', settled(newJourney));
btnEnd.addEventListener('click', settled(endJourney));
btnHome.addEventListener('click', settled(goHome));
btnScores.addEventListener('click', settled(() => { openCard('scores'); btnHome.focus(); }));

function choose(e, by) {
    pick += by;
    showPick();
    if (e.detail > 0) btnStart.focus(); // a real click, not a key: Space now starts
}
btnPrev.addEventListener('click', (e) => choose(e, -1));
btnNext.addEventListener('click', (e) => choose(e, 1));

let typing = false; // a key has been pressed afresh in the name box
nameInput.addEventListener('keydown', (e) => {
    // Keys still going from play when the journey ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

// Closing the page on the name box is no reason to lose the score.
window.addEventListener('pagehide', keepUnsignedScore);

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const ARROWS = {
    ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left',
};
const ACTIONS = { h: askHint, u: undo, r: startOver, p: () => (state === 'paused' ? resumeGame() : pauseGame()) };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (cardIsUp()) proceed();
        else pickNext(e.shiftKey ? -1 : 1);
    } else if (ARROWS[key]) {
        e.preventDefault();
        if (screen === 'menu' && state === 'idle') {
            if (ARROWS[key] === 'left') btnPrev.click();
            if (ARROWS[key] === 'right') btnNext.click();
        } else {
            arrow(ARROWS[key]);
        }
    } else if (ACTIONS[key] && !e.repeat) {
        ACTIONS[key]();
    }
});

for (const [id, act] of [['btn-hint', askHint], ['btn-undo', undo], ['btn-over', startOver], ['btn-pause', pauseGame]]) {
    byId(id).addEventListener('click', (e) => {
        if (e.detail > 0) e.currentTarget.blur(); // a real click, not a key: Space goes back to the pieces
        act();
    });
}

// A piece follows the pointer a cell at a time. A press that goes nowhere is a tap,
// and a short flick sends the piece one cell.
const FLICK = 12; // CSS pixels
const PULL = 0.55; // cells: past the middle, so that a piece does not waver between two
let press = null; // { id, x, y, cell, piece, held, slid }, where held is the point it is held by

/** A point on the page as { r, c } in cells. */
function pointAt(e) {
    const area = canvas.getBoundingClientRect();
    return { r: (e.clientY - area.top) / cellSize - EDGE, c: (e.clientX - area.left) / cellSize - EDGE };
}

const whereIs = (id) => piecesOf(board).find((p) => p.id === id);

/** The ways towards a point `across` and `down` from here, the longer first. */
function towards(across, down) {
    const ways = [[Math.abs(across), across > 0 ? 'right' : 'left'], [Math.abs(down), down > 0 ? 'down' : 'up']];
    return ways.sort((a, b) => b[0] - a[0]);
}

canvas.addEventListener('pointerdown', (e) => {
    if (press || e.button !== 0 || state !== 'playing') return;
    const { r, c } = pointAt(e);
    const inside = r >= 0 && c >= 0 && r < ROWS && c < COLS;
    const cell = inside ? Math.floor(r) * COLS + Math.floor(c) : -1;
    const piece = isPiece(board[cell]) ? board[cell] : null;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, cell, piece, slid: false };
    if (piece) {
        const at = whereIs(piece);
        press.held = { r: r - at.r, c: c - at.c };
        pickUp(piece);
    }
    canvas.setPointerCapture(e.pointerId); // so that a drag off the board still ends
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || press.id !== e.pointerId || !press.piece) return;
    const { r, c } = pointAt(e);
    for (let steps = 0; steps < ROWS + COLS; steps++) {
        const at = whereIs(press.piece);
        const ways = towards(c - press.held.c - at.c, r - press.held.r - at.r);
        if (!ways.some(([far, dir]) => far > PULL && slidePiece(press.piece, dir))) break;
        press.slid = true;
    }
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return;
    const { x, y, cell, piece, slid } = press;
    press = null;
    if (slid) return;
    const [[far, dir]] = towards(e.clientX - x, e.clientY - y);
    if (far < FLICK) tapCell(cell);
    else if (piece) slidePiece(piece, dir);
});

canvas.addEventListener('pointercancel', (e) => { if (press && press.id === e.pointerId) press = null; });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_CELL = 150;
const MIN_CELL = 30;

/**
 * The window, in CSS pixels. A phone zooms out from a page that is too wide, and
 * then innerWidth and innerHeight grow with it; the root element does not.
 */
function windowSize() {
    return [Math.min(window.innerWidth, root.clientWidth), Math.min(window.innerHeight, root.clientHeight)];
}

/**
 * Gives the board the largest cells the window has room for. In a short, wide
 * window, such as a phone held sideways, the figures and buttons go beside it.
 */
function fitBoard() {
    const [w, h] = windowSize();
    root.classList.toggle('sideways', w > h * 1.25 && h < 520);
    const style = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = w - num(style.paddingLeft) - num(style.paddingRight);
    const roomH = h - num(style.paddingTop) - num(style.paddingBottom);

    // The rest of the page wraps differently at different widths, so its size
    // depends on the answer: settle in a few passes, only ever shrinking.
    let cell = MAX_CELL;
    for (let pass = 0; pass < 4; pass++) {
        cellSize = Math.max(MIN_CELL, Math.floor(cell));
        game.style.setProperty('--board-w', `${cellSize * WIDE}px`);
        game.style.setProperty('--board-h', `${cellSize * HIGH}px`);
        const restW = game.offsetWidth - canvas.offsetWidth;
        const restH = game.offsetHeight - canvas.offsetHeight;
        const beside = root.classList.contains('sideways');
        cell = Math.min(cell, (roomW - (beside ? restW : 0)) / WIDE, (roomH - (beside ? 0 : restH)) / HIGH);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cellSize * WIDE * ratio);
    canvas.height = Math.round(cellSize * HIGH * ratio);
    redraw();
}

// A phone's address bar slides away with no resize event. Compare a cheap key each
// frame and fit again when it changes.
let fitted = '';
const fitKey = () => [windowSize(), window.devicePixelRatio, root.className].join();
function maybeFit() {
    if (fitKey() === fitted) return;
    fitBoard();
    fitted = fitKey();
}

function frame(now) {
    maybeFit();
    drawIfNeeded(now);
    requestAnimationFrame(frame);
}

openCard('menu');
shownAt = -Infinity; // the first card covers nothing
requestAnimationFrame(frame);
