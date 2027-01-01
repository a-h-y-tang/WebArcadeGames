// Mahjong Solitaire: the tiles on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const board = byId('board');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnDeal = byId('btn-deal');
const btnScores = byId('btn-scores');
const btnAgain = byId('btn-again');
const btnFinish = byId('btn-finish');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;         // the board chosen on the menu
let signing = false;  // a top five score is waiting for a name
let myPlace = -1;     // where that score is in the list
let asked = false;    // the player has been asked whether to give up the game in hand

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const faceName = (i) => FACES[deal.faces[i]][1];
const facePlural = (i) => FACES[deal.faces[i]][2] || `${faceName(i)}s`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

function clockText(time) {
    const seconds = Math.floor(time / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Why a tile cannot be chosen. */
const refusal = (i) => `The ${faceName(i)} is ${isCovered(tiles, gone, i) ? 'under another tile' : 'held on both sides'}.`;

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

// How far each layer is shifted up and to the left, and the height of a tile, in tile
// widths. The style sheet has the same figures.
const SHIFT = { x: 0.14, y: 0.17 };
const TALL = 1.24;

let laid = null;   // the board the buttons were made for
let buttons = [];  // a button for each tile
let cursor = 0;    // the tile Tab stops at

function makeButtons() {
    laid = tiles;
    board.style.setProperty('--rows', Math.max(...tiles.map((t) => t.r)) + 1);
    board.style.setProperty('--up', Math.max(...tiles.map((t) => t.layer)));
    buttons = tiles.map((t, i) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.dataset.tile = i;
        for (const [name, value] of [['--r', t.r], ['--c', t.c], ['--l', t.layer], ['z-index', t.layer * 100 + t.r * 10 + t.c]]) el.style.setProperty(name, value);
        el.append(document.createElement('span'));
        el.addEventListener('click', () => { cursor = i; chooseTile(i); });
        return el;
    });
    board.replaceChildren(...buttons);
    cursor = -1;
}

const isOpen = (i) => tiles[i] && !gone[i] && !isCovered(tiles, gone, i);
const place = (i) => ({ x: tiles[i].c - SHIFT.x * tiles[i].layer, y: TALL * tiles[i].r - SHIFT.y * tiles[i].layer });

/** The best of these tiles by a measure, lowest first, or -1. Those measured as Infinity are left out. */
function least(list, measure) {
    let best = -1;
    let low = Infinity;
    for (const i of list) {
        const size = measure(i);
        if (size < low) [best, low] = [i, size];
    }
    return best;
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The uncovered tile nearest to another in the direction of an arrow, or the same tile if there is none. */
function nextTile(from, [dx, dy]) {
    const here = place(from);
    const next = least(tiles.keys(), (i) => {
        if (!isOpen(i) || i === from) return Infinity;
        const { x, y } = place(i);
        const ahead = (x - here.x) * dx + (y - here.y) * dy;
        const aside = Math.abs((x - here.x) * dy) + Math.abs((y - here.y) * dx);
        return ahead > 0.5 ? ahead + 2 * aside : Infinity;
    });
    return next < 0 ? from : next;
}

/** Keeps the Tab stop on a tile that is there, near where it was. */
function moveCursor() {
    if (isOpen(cursor)) return;
    const here = tiles[cursor] ? place(cursor) : null;
    const free = freeTiles(tiles, gone);
    cursor = here ? least(free, (i) => Math.hypot(place(i).x - here.x, place(i).y - here.y)) : free[0] ?? -1;
}

function showTiles() {
    if (laid !== tiles) makeButtons();
    const focused = board.contains(document.activeElement) && document.activeElement !== board;
    moveCursor();
    buttons.forEach((el, i) => {
        const free = isFree(tiles, gone, i);
        const covered = isCovered(tiles, gone, i);
        const { r, c, layer } = tiles[i];
        el.className = 'tile';
        el.classList.toggle('gone', gone[i]);
        el.classList.toggle('free', free);
        el.classList.toggle('hinted', Boolean(advice) && advice.includes(i));
        const [mark] = FACES[deal.faces[i]];
        if (el.firstChild.textContent !== mark) el.firstChild.textContent = mark;
        el.tabIndex = i === cursor ? 0 : -1;
        el.ariaHidden = covered ? 'true' : null;
        el.setAttribute('aria-pressed', i === selected);
        el.setAttribute('aria-label', `${faceName(i)}, ${free ? 'free' : 'held'}, row ${r + 1}, column ${c + 1}, level ${layer + 1}`);
    });
    if (focused && cursor >= 0) buttons[cursor].focus({ preventScroll: true });
}

const showTime = () => { byId('time').textContent = clockText(playTime()); };

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    const number = game ? game.board : pick;
    byId('number').textContent = `${number}/${BOARDS.length}`;
    byId('left').textContent = tilesLeft();
    byId('score').textContent = score();
    showTime();
    const [top] = loadScores();
    byId('best').textContent = top ? top.score : '—';
    byId('board-name').textContent = BOARDS[number - 1].name;
    // Written only when it changes, or a screen reader would say it again.
    const status = byId('status');
    const text = message || 'Take two free tiles that match.';
    if (status.textContent !== text) status.textContent = text;
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !canUndo());
    byId('btn-restart').setAttribute('aria-disabled', !(game && game.turns.length));
    showTiles();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const MENU_VERSE = { verse: 'O LORD, how manifold are thy works! in wisdom hast thou made them all.', ref: 'Psalm 104:24' };
const GOAL = 'Clear the board by taking two matching tiles at a time. A tile is free when nothing lies on it and its left or right side is open. Every deal can be cleared.';

function payText() {
    const [first, ...rest] = payments().map(([points, reason]) => `${points < 0 ? 'less ' : ''}${Math.abs(points)} ${reason}`);
    return first ? `${[first, ...rest].join(', ')}.` : '';
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const info = game && BOARDS[game.board - 1];
    switch (name) {
    case 'stuck': return ['No pairs left', `${score()} points`, '',
        `${plural(tilesLeft(), 'tile')} left, and no two free ones match. Take pairs back and look for another way, or finish here and keep your points.`, 'Undo'];
    case 'over': {
        const next = BOARDS[game.board];
        return [isCleared() ? 'Cleared!' : 'Board over', `${score()} points in ${clockText(game.time)}`, quote(info), payText(),
            !isCleared() ? 'Try again' : next ? `Next: ${next.name}` : 'New deal'];
    }
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Mahjong Solitaire', isUnderway() ? `${info.name}, ${plural(tilesLeft(), 'tile')} left` : '',
        quote(MENU_VERSE), GOAL, isUnderway() ? 'Continue' : 'Deal'];
    }
}

const LATE = 500; // milliseconds before a screen that ends play answers to anything
let readyAt = 0;

function showScreen(name) {
    screen = name;
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnDeal.hidden = !(menu && isUnderway());
    btnScores.hidden = !menu;
    btnAgain.hidden = name !== 'stuck';
    btnFinish.hidden = name !== 'stuck';
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || loadReached() < 2;
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'over' ? addScore(store.get(NAME_KEY), score(), game.board) : -1;
    signing = myPlace >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // Time to see the last pair go, and for a tap already on its way to miss the buttons.
    const late = !overlay.classList.contains('visible') && (name === 'stuck' || name === 'over');
    overlay.classList.toggle('late', late);
    readyAt = late ? performance.now() + LATE : 0;
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    main.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !document.documentElement.classList.contains('tc-touch')) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function showBoard() {
    signing = false;
    const opening = overlay.classList.contains('visible');
    overlay.classList.remove('visible');
    main.inert = false;
    refresh();
    if (opening) board.focus({ preventScroll: true }); // or a button now out of sight would take the keys
}

/** Shows the board chosen on the menu, and lays it out behind if no game is in hand. */
function showPick() {
    const reached = loadReached();
    pick = Math.min(Math.max(pick, 1), reached);
    const best = loadBoards()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${BOARDS[pick - 1].name}`;
    byId('pick-best').textContent = !best ? 'not yet cleared' : `${best.score ? `best ${best.score}, ` : ''}fastest ${clockText(best.time)}`;
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    asked = false;
    btnDeal.textContent = `New deal of board ${pick}`;
    if (game) return;
    layTiles(pick, pick);
    refresh();
}

function showScores(visible, mine = -1) {
    const scores = byId('scores');
    const list = visible ? loadScores() : [];
    scores.hidden = !list.length;
    scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.board]) row.insertCell().textContent = text;
        return row;
    }));
}

/** Puts a name to the score just made, if there is one to put. */
function signScore() {
    const name = nameInput.value.trim();
    if (!signing || !name) return;
    store.set(NAME_KEY, cleanName(name));
    renameScore(myPlace, score(), name);
}

function goHome() {
    signScore();
    if (state === 'over') {
        pick = isCleared() ? Math.min(game.board + 1, BOARDS.length) : game.board;
        restoreGame();
    } else if (state !== 'menu') {
        pick = game.board;
        stopClock();
        saveGame();
        selected = null;
        message = '';
    }
    state = 'menu';
    refresh();
    showScreen('menu');
}

/** Deals the board chosen on the menu. A game that would be lost is asked about first. */
function dealPick() {
    if (isUnderway() && canUndo() && !asked) {
        asked = true;
        btnDeal.textContent = 'Give up your game?';
        btnDeal.focus();
    } else newGame(pick);
}

/** A new deal of the board in play, from wherever the player is. */
function dealAgain() {
    const number = state === 'menu' ? pick : game.board;
    if (state !== 'menu' || screen !== 'menu') {
        goHome();
        pick = number;
        showPick();
    }
    dealPick();
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'stuck') undo();
    else if (screen === 'over') {
        signScore();
        if (load(GAME_KEY)) goHome(); // a game begun in another tab
        else if (!isCleared()) newGame(game.board, game.number);
        else newGame(Math.min(game.board + 1, BOARDS.length));
    } else if (isUnderway()) resumeGame();
    else newGame(pick);
}

btnStart.addEventListener('click', proceed);
btnDeal.addEventListener('click', dealPick);
btnAgain.addEventListener('click', restart);
btnFinish.addEventListener('click', endBoard);
btnHome.addEventListener('click', goHome);
btnScores.addEventListener('click', () => showScreen('scores'));
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    signScore();
    signing = false;
    nameForm.hidden = true;
    showScores(true, myPlace);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Coming and going
// ---------------------------------------------------------------------------

/** Keeps the time played. Only while playing, or a tab left on the menu could undo another's game. */
function keepTime() {
    if (state !== 'playing') return;
    runClock();
    saveGame();
}
setInterval(() => { if (state === 'playing') showTime(); }, 250);
document.addEventListener('visibilitychange', keepTime);
window.addEventListener('pagehide', () => { signScore(); keepTime(); });

/** The saved game may have gone on, or ended, somewhere else. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'over') return; // going to the menu from there reads it again
    state = 'menu';
    restoreGame();
    refresh();
    if (screen !== 'scores' || !overlay.classList.contains('visible')) showScreen('menu');
}
window.addEventListener('storage', (e) => { if (e.key === GAME_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

// ---------------------------------------------------------------------------
// Buttons and keys
// ---------------------------------------------------------------------------

const TOOLS = { 'btn-undo': undo, 'btn-restart': restart, 'btn-hint': giveHint, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

const isEarly = () => performance.now() < readyAt;
overlay.addEventListener('click', (e) => {
    if (!isEarly() || nameForm.contains(e.target)) return; // Enter in the name box clicks Save
    e.preventDefault();
    e.stopPropagation();
}, true);

/** An arrow key goes to the next tile, or first of all to the board. */
function moveFocus(arrow) {
    if (document.activeElement.classList.contains('tile')) cursor = nextTile(cursor, arrow);
    showTiles();
    buttons[cursor].focus({ preventScroll: true });
}

const KEYS = { u: undo, r: restart, h: giveHint, m: goHome, Escape: goHome };

document.addEventListener('keydown', (e) => {
    const press = e.key === 'Enter' || e.key === ' ';
    if (e.target === nameInput) {
        if (e.key === 'Enter' && e.repeat) e.preventDefault(); // held since the last pair: not a signature
        return;
    }
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (press && (e.repeat || isEarly())) return e.preventDefault();
    if (e.altKey) return;
    const inPlay = state === 'playing' || (state === 'stuck' && !isEarly());
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey) {
        if (key !== 'z' || e.shiftKey || !inPlay) return;
        undo();
    } else if (ARROWS[key] && state === 'playing') moveFocus(ARROWS[key]);
    else if (e.repeat) return;
    else if (key === 'n') {
        if (!isEarly()) dealAgain();
    } else if (KEYS[key] && inPlay) KEYS[key]();
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------

restoreGame();
pick = game ? game.board : loadReached();
if (!game) layTiles(pick, pick); // something to look at behind the menu
refresh();
showScreen('menu');
