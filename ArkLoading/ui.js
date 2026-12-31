// Ark Loading: figures, menus, input and fitting the screen.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnEnd = byId('btn-end');
const btnAgain = byId('btn-again');
const btnSkip = byId('btn-skip');
const btnBack = byId('btn-back');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

function updateHud() {
    byId('level').textContent = `${level}/${ROOMS.length}`;
    byId('score').textContent = score;
    byId('moves').textContent = moves;
    byId('aim').textContent = aim;
    byId('best').textContent = fewest[level - 1] || '–';
    byId('btn-undo').setAttribute('aria-disabled', !trail.length && !dropped);
    redraw();
}

const say = (text) => { byId('live').textContent = text; };
const count = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;

/** A line over the board, until the next step. It is a status, so it is read out too. */
function notice(text) {
    byId('notice').textContent = text;
    byId('notice').hidden = false;
}

function clearNotice() {
    byId('notice').hidden = true;
}

function tellHint() {
    say(`Push the crate at row ${yOf(hint.crate)}, column ${xOf(hint.crate)} ${hint.dir}. Noah is at row ${yOf(position.noah)}, column ${xOf(position.noah)}.`);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;      // the room chosen on the menu, from 1
let halfway = null;      // a game that can be gone on with
let signing = false;     // a top five score is waiting for a name
let shownAt = -Infinity; // when the last card came up
let cardTimer = 0;

const CARD_DELAY = 700; // time to see the loaded room before the card covers it
const SETTLE_MS = 400;  // presses this soon after a card were meant for what it covered
const settling = () => performance.now() - shownAt < SETTLE_MS;

const GOAL = 'Push every crate of food onto a mark. Crates can be pushed, never pulled, and only one at a time.';
const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const DONE = 'The room is loaded';

/** [title, score, text, main button, note] */
function screenText(name) {
    const here = ROOMS[level - 1];
    const next = ROOMS[level];
    const total = `${score} pts`;
    const how = `${count(moves, 'move')}. The fewest there can be is ${aim}. This room paid ${earned} of ${worthOf(level)}.`;
    switch (name) {
    case 'scores': return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Your game is saved. You can leave and come back to it.', 'Resume'];
    case 'skip': return ['Leave this room?', '', `It pays nothing. The next is ${next.name}.`, 'Next room'];
    case 'cleared': return [DONE, total, quote(here), `On to ${next.name}`, how];
    case 'won': return ['The ark is loaded', total, quote(here), 'Play again', how];
    case 'over': return ['Game ended', total, `You came as far as ${here.name}, room ${level} of ${ROOMS.length}.`, 'New game'];
    default: return ['Ark Loading', '', '“Take thou unto thee of all food that is eaten, and thou shalt gather it to thee.” Genesis 6:21', halfway ? 'Continue' : 'Start', GOAL];
    }
}

function showScreen(name) {
    clearTimeout(cardTimer);
    const afterRoom = name === 'cleared' || name === 'won';
    if (afterRoom) {
        say(DONE);
        cardTimer = setTimeout(() => openCard(name), CARD_DELAY);
    } else {
        openCard(name);
    }
}

function openCard(name) {
    screen = name;
    halfway = name === 'menu' ? loadGame() : null;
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
    btnSkip.hidden = name !== 'paused' || level === ROOMS.length;
    btnAgain.hidden = name !== 'cleared';
    btnBack.hidden = name !== 'skip';
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu' || name === 'skip';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    if (ended && !signing) store.remove(GAME_KEY); // nothing to enter
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    clearNotice();
    overlay.classList.add('visible');
    byId('tools').inert = true; // Tab stays on the card
    overlay.scrollTop = 0;
    say([title, line, sub].filter(Boolean).join('. '));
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
    press = null; // held since before the card, on a board that may be gone
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    redraw();
}

const cardIsUp = () => overlay.classList.contains('visible');

/** The chosen room, and behind the menu the way it should look. */
function showPick() {
    pick = Math.max(1, Math.min(reached, pick));
    byId('pick-name').textContent = `${pick}. ${ROOMS[pick - 1].name}`;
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
        for (const text of [i + 1, s.name, s.score, s.room]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const place = addScore(name, score, level);
    store.remove(GAME_KEY);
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

/** A fresh game from the chosen room. The score of one left halfway is not lost. */
function newGame() {
    const left = loadGame(); // read again: another tab may have entered it already
    if (left) addScore(store.get(NAME_KEY), left.score, left.room);
    startGame(pick);
}

/** The main button of whichever card is up; Space does the same. */
function proceed() {
    if (!cardIsUp() || settling()) return;
    keepUnsignedScore();
    if (state === 'cleared' || screen === 'skip') nextRoom();
    else if (state === 'paused') resumeGame();
    else if (screen === 'menu' && halfway) resumeSaved(halfway);
    else if (screen === 'menu') newGame();
    else goHome(); // from the end of a game, or the high scores
}

const settled = (then) => () => { if (!settling()) then(); };
btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', settled(newGame));
btnEnd.addEventListener('click', settled(endGame));
btnAgain.addEventListener('click', settled(resetRoom));
btnSkip.addEventListener('click', settled(nextRoom));
btnBack.addEventListener('click', settled(resumeGame));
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
    // Keys still going from play when the game ended are not part of a name.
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
const togglePause = () => (state === 'paused' ? resumeGame() : pauseGame());
/** A room just loaded is done again only from its card, not by a press meant for play. */
const pressReset = () => { if (state !== 'cleared' || (cardIsUp() && !settling())) resetRoom(); };
const ACTIONS = {
    h: askHint,
    u: undo,
    z: undo,
    r: pressReset,
    n: () => { if (level < ROOMS.length) pauseGame('skip'); },
    p: togglePause,
    Escape: togglePause,
};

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
    } else if (ARROWS[key]) {
        e.preventDefault();
        if (screen === 'menu' && state === 'idle') {
            if (picker.hidden && !halfway && !e.repeat) proceed(); // a first game: there is nothing to choose
            else if (ARROWS[key] === 'left') btnPrev.click();
            else if (ARROWS[key] === 'right') btnNext.click();
        } else {
            move(ARROWS[key]);
        }
    } else if (ACTIONS[key] && (!e.repeat || ACTIONS[key] === undo)) {
        ACTIONS[key]();
    }
});

for (const [id, act] of [['btn-hint', askHint], ['btn-undo', undo], ['btn-reset', pressReset], ['btn-pause', () => pauseGame()]]) {
    byId(id).addEventListener('click', (e) => {
        if (e.detail > 0) e.currentTarget.blur(); // a real click, not a key: keys go back to the game
        act();
    });
}

// Noah follows a drag a cell at a time. A press that goes nowhere is a tap, and a
// short flick takes one step.
const FLICK = 14; // CSS pixels
const PULL = 0.7; // cells: past the middle, so that a shaky finger does not walk back and forth
let press = null; // { id, x, y, cell, walked }, where x and y are the point the next step is measured from

/** The cell under the pointer, or -1. */
function cellUnder(e) {
    const area = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - area.left) / cellSize + TRIM);
    const y = Math.floor((e.clientY - area.top) / cellSize + TRIM);
    return x >= 0 && y >= 0 && x < room.w && y < room.h ? y * room.w + x : -1;
}

/** Which way the pointer has gone, and how far. */
function pull(e) {
    const [across, down] = [e.clientX - press.x, e.clientY - press.y];
    if (Math.abs(across) > Math.abs(down)) return [across > 0 ? 'right' : 'left', Math.abs(across)];
    return [down > 0 ? 'down' : 'up', Math.abs(down)];
}

canvas.addEventListener('pointerdown', (e) => {
    if (press || e.button !== 0 || state !== 'playing') return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, cell: cellUnder(e), walked: false };
    canvas.setPointerCapture(e.pointerId); // so that a drag off the board still ends
});

canvas.addEventListener('pointermove', (e) => {
    while (press && press.id === e.pointerId) {
        const [dir, far] = pull(e);
        if (far < cellSize * PULL) return;
        press.walked = true;
        move(dir); // this may end the room, and the press with it
        if (!press) return;
        // A blocked way uses up the drag as well, or Noah would lurch when it opens.
        press.x += { left: -cellSize, right: cellSize }[dir] || 0;
        press.y += { up: -cellSize, down: cellSize }[dir] || 0;
    }
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return;
    const [dir, far] = pull(e);
    const { cell, walked } = press;
    press = null;
    if (walked) return;
    if (far < FLICK) tapCell(cell);
    else move(dir);
});

canvas.addEventListener('pointercancel', (e) => { if (press && press.id === e.pointerId) press = null; });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_CELL = 110;
const MIN_CELL = 24;

/**
 * The window, in CSS pixels. A phone zooms out from a page that is too wide, and
 * then innerWidth and innerHeight grow with it; the root element does not.
 */
function windowSize() {
    return [Math.min(window.innerWidth, root.clientWidth), Math.min(window.innerHeight, root.clientHeight)];
}

/**
 * Gives the board the largest cells the window has room for. In a short, wide
 * window, such as a phone held sideways, the figures and buttons go beside it. The
 * touch pad has the bottom left corner: upright, the buttons go beside it, and
 * sideways the figures go above it.
 */
function fitBoard() {
    const [w, h] = windowSize();
    const beside = w > h * 1.25 && h < 520;
    root.classList.toggle('sideways', beside);
    const pad = document.querySelector('#tc-bar .tc-pad');
    root.style.setProperty('--pad-w', pad ? `${pad.offsetWidth + 14}px` : '0px');
    root.style.setProperty('--pad-h', pad ? `${byId('tc-bar').offsetHeight}px` : '0px');
    const style = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = w - num(style.paddingLeft) - num(style.paddingRight);
    const roomH = h - num(style.paddingTop) - num(style.paddingBottom);
    const wide = room.w - 2 * TRIM;
    const high = room.h - 2 * TRIM;

    const sidesW = document.querySelector('.hud').offsetWidth + byId('tools').offsetWidth + 24; // and the gaps

    // The rest of the page wraps differently at different widths, so its size
    // depends on the answer: settle in a few passes, only ever shrinking.
    let cell = MAX_CELL;
    for (let pass = 0; pass < 4; pass++) {
        cellSize = Math.max(MIN_CELL, Math.floor(cell));
        game.style.setProperty('--board-w', `${cellSize * wide}px`);
        game.style.setProperty('--board-h', `${cellSize * high}px`);
        const restH = game.offsetHeight - canvas.offsetHeight;
        cell = Math.min(cell, (roomW - (beside ? sidesW : 0)) / wide, (roomH - (beside ? 0 : restH)) / high);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cellSize * wide * ratio);
    canvas.height = Math.round(cellSize * high * ratio);
    redraw();
}

// The touch pad appears, and a phone's address bar slides away, with no resize
// event. Compare a cheap key each frame and fit again when it changes.
let fitted = '';
const fitKey = () => [windowSize(), window.devicePixelRatio, room.w, room.h, !!byId('tc-bar')].join();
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
