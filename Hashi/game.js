// Knit Together: the game around the rules in rules.js, the saves in scores.js and
// the picture in draw.js. The state lives on the global scope on purpose: the
// Playwright suite drives the engine directly (loadLevel, tie, undo, startJourney).

const SOLVED_PAUSE_MS = 900;    // time to see the houses joined
const FIT_CHECK_MS = 200;
const MIN_WIDTH = 200;
const MAX_WIDTH = 900;
const MARGIN = 24;              // kept clear around the game
const GAP = 8;                  // the gaps in style.css
const SIDE_COLUMN = 200 + 14;
const HOUSE_REACH = 0.5;        // how far from its middle a press is on a house, in cells
const DRAG_LEAST = 0.6;         // a shorter drag is a click, in cells
const DRAG_SLANT = 0.6;         // a drag more slanted than this points at no house

let level = 0;
let board = parseLevel(LEVELS[0]);
let answer = [];                // the cords that solve this board
let cords = [];                 // the cords tied, one count for each pair of the board
let past = [];                  // what cords was before each move, for undo
let moves = 0;
let hints = 0;                  // hints taken on this board
let hint = null;                // see nextHint() in rules.js
let notice = '';                // why the last press did nothing
let state = 'title';            // 'title' | 'playing' | 'solved' | 'complete'
let run = null;                 // the journey being walked, or null on a single board
let held = -1;                  // the house picked up, waiting for one to tie it to
let press = null;               // { id, from, house, to } while a finger or the mouse button is down
let pressedBy = 'mouse';        // what kind of pointer the last press was
let cursor = 0;                 // the house the keyboard is at
let cursorShown = false;        // only once the keyboard is used
let bests = loadBests();
let progress = loadProgress(bests);

const tiedAt = new Map();       // pair -> when its last cord was tied
let solvedAt;                   // when the board was solved
let solvedTimer = null;

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Playing a board
// ---------------------------------------------------------------------------

function loadLevel(index) {
    clearTimeout(solvedTimer);
    level = Math.max(0, Math.min(LEVELS.length - 1, index));
    board = parseLevel(LEVELS[level]);
    [answer] = solutions(board);
    cords = noCords(board);
    past = [];
    moves = 0;
    hints = 0;
    hint = null;
    notice = '';
    held = -1;
    press = null;
    cursor = 0;
    state = 'playing';
    tiedAt.clear();
    solvedAt = undefined;
    hidePanel();
    fitBoard();
    updateHud();
}

/** Clears the cords. On a journey, the moves and hints used still count. */
function resetLevel() {
    if (state === 'title' || (run && state !== 'playing')) return;
    const used = run ? { moves, hints } : { moves: 0, hints: 0 };
    loadLevel(level);
    ({ moves, hints } = used);
    updateHud();
    keepRun();
}

function nextLevel() {
    if (level + 1 < LEVELS.length) loadLevel(level + 1);
    keepRun();
}

/** Changes the cords on a pair and sees what comes of it. */
function setCords(pair, count) {
    past.push(cords);
    cords = cords.map((n, p) => (p === pair ? count : n));
    moves++;
    tiedAt.set(pair, performance.now());
    afterChange();
    if (state !== 'playing') return;
    const { a, b } = board.pairs[pair];
    announce(notice || `${plural(count, 'cord')} between ${describeHouse(a)} and ${describeHouse(b)}.`);
}

function afterChange() {
    hint = null;
    notice = '';
    if (isSolved(board, cords)) finishLevel();
    else if (allFilled(board, cords)) notice = 'Every number is right, but the houses are not all joined into one.';
    updateHud();
    if (state === 'playing') keepRun();
}

/** Says why a press did nothing. */
function refuse(why) {
    notice = why;
    updateHud();
    announce(why);
    return false;
}

/** Ties one more cord on a pair; after the most it can hold, clears it. Returns whether it did. */
function tie(pair) {
    if (state !== 'playing' || !board.pairs[pair]) return false;
    if (!cords[pair] && isCrossed(board, cords, pair)) return refuse('Another cord is in the way, and cords cannot cross.');
    setCords(pair, (cords[pair] + 1) % (board.most + 1));
    return true;
}

/** Takes one cord off a pair. Returns whether there was one. */
function untie(pair) {
    if (state !== 'playing' || !cords[pair]) return false;
    setCords(pair, cords[pair] - 1);
    return true;
}

/** Puts the cords back as they were a move ago. The move stays counted. */
function undo() {
    if (state !== 'playing' || !past.length) return false;
    cords = past.pop();
    afterChange();
    if (!notice) announce('The last move is taken back.');
    return true;
}

function showHint() {
    if (state !== 'playing') return;
    notice = '';
    if (!hint) {    // asked again before a move, the same one is shown for nothing
        hint = nextHint(board, cords, answer);
        held = -1;
        hints++;
        keepRun();
    }
    updateHud();
    const { a, b } = board.pairs[hint.pair];
    announce(`Hint, between ${describeHouse(a)} and ${describeHouse(b)}: ${hintText()}`);
}

function hintText() {
    const { change, house } = hint;
    if (change < 0) return 'There is a cord too many here.';
    if (house < 0) return 'Another cord goes here. No other way works out.';
    return `The ${board.houses[house].need} needs another cord here. Its other neighbours cannot take the rest.`;
}

function finishLevel() {
    const { ref, verse } = LEVELS[level];
    const par = parOf(board);
    const number = level + 1;
    const last = number === LEVELS.length;
    state = last ? 'complete' : 'solved';
    held = -1;
    solvedAt = performance.now();

    if (!hints && !(bests[number] <= moves)) bests[number] = moves;
    progress = Math.max(progress, number + 1);
    store.set(BEST_KEY, JSON.stringify(bests));
    store.set(PROGRESS_KEY, String(progress));

    let points = '';
    if (run) {
        const won = boardPoints(moves, par, hints);
        Object.assign(run, { level: number, points: run.points + won, moves: 0, hints: 0, cords: '', over: last });
        saveRun(run);
        points = `+${won} points, ${run.points} in all`;
    }
    const verdict = hints ? `, with ${plural(hints, 'hint')}` : moves === par ? ' — perfect' : '';
    const panel = {
        title: last ? 'All boards complete' : 'Joined into one',
        sub: `${plural(moves, 'move')} — par ${par}${verdict}`,
        points,
        verse: { ref, verse },
        buttons: {
            ...(!last ? { 'btn-next': 'Next board' } : run ? { 'btn-next': 'See your score' } : {}),
            ...(run ? {} : { 'btn-again': 'Play again', 'btn-home': 'Menu' }),
        },
    };
    announce(`${panel.title}. ${panel.sub}`);
    clearTimeout(solvedTimer);
    solvedTimer = setTimeout(() => showPanel(panel), SOLVED_PAUSE_MS);
}

/** On from a solved board: the next one, or the end of the journey. */
function goOn() {
    if (state === 'solved') nextLevel();
    else if (state === 'complete' && run) endJourney();
}

// ---------------------------------------------------------------------------
// Journeys: every board in turn, for a score
// ---------------------------------------------------------------------------

/** Notes the board as it stands, so that a journey survives the page closing. */
function keepRun() {
    if (!run) return;
    if (state === 'playing') Object.assign(run, { moves, hints, cords: cords.join('') });
    saveRun(run);
}

function startJourney() {
    run = newRun();
    loadLevel(0);
    keepRun();
}

/** Whether saved cords could have been tied on this board. */
const fits = (saved) => saved.length === cords.length && !isSolved(board, saved)
    && saved.every((n, p) => n >= 0 && n <= board.most && !(n && isCrossed(board, saved, p)));

function continueJourney(saved) {
    run = saved;
    const { moves: used, hints: taken, cords: put } = saved;
    loadLevel(saved.level);
    const kept = [...put].map(Number);
    if (fits(kept)) cords = kept;
    moves = used;
    hints = taken;
    updateHud();
    keepRun();
}

/** Ends the journey in hand, or the one put by, and counts it up. */
function endJourney() {
    const ended = run || loadRun();
    run = null;
    if (!ended || !ended.points) {  // nothing to count: the button says "Start again"
        startJourney();
        return;
    }
    // Kept until the name is in, in case the page closes at the form.
    ended.over = true;
    saveRun(ended);
    showResult(ended);
}

function showResult(ended) {
    state = 'title';
    const { points, ms, level: boards } = ended;
    const line = `${points} points for ${plural(boards, 'board')}, in ${clock(ms)}.`;
    const title = boards === LEVELS.length ? 'All knit together' : 'Journey ended';
    if (rankOf(points, ms) < 0) {
        clearRun();
        showPanel({ title, sub: `${line} Not among the top five this time.`, scores: -1, buttons: { 'btn-home': 'Menu' } });
        return;
    }
    $('name-input').value = store.get(NAME_KEY) === null ? '' : cleanName(store.get(NAME_KEY));
    showPanel({ title, sub: `${line} That is among the top five!`, form: true, buttons: {} });
}

function signScore() {
    const ended = loadRun();
    if (!ended || !ended.over) {    // signed in another tab, which may be on a new journey
        showScores();
        return;
    }
    const name = cleanName($('name-input').value);
    store.set(NAME_KEY, name);
    const place = addScore(name, ended.points, ended.ms);
    clearRun();
    showScores(place);
}

// ---------------------------------------------------------------------------
// Panels. One card shows the title, a solved board, the boards, the name form
// and the high scores; each names the parts it wants.
// ---------------------------------------------------------------------------

function showPanel({ title, sub = '', points = '', verse = null, form = false, scores = null, boards = false, buttons }) {
    $('overlay-title').textContent = title;
    $('overlay-sub').textContent = sub;
    $('overlay-points').textContent = points;
    const quote = $('overlay-verse');
    quote.textContent = '';
    if (verse) {
        const cite = document.createElement('cite');
        cite.textContent = verse.ref;
        quote.append(`“${verse.verse}”`, cite);
    }
    $('name-form').hidden = !form;
    renderScores(scores);
    renderBoards(boards);
    for (const button of document.querySelectorAll('.buttons button')) {
        button.hidden = !(button.id in buttons);
        if (!button.hidden) button.textContent = buttons[button.id];
    }
    $('overlay').hidden = false;
    $('play').inert = true;
    const first = form ? $('name-input') : document.querySelector('.buttons button:not([hidden])');
    // On a phone the card itself: a field there would bring up the keyboard.
    const finger = window.matchMedia('(pointer: coarse)').matches;
    (finger ? document.querySelector('.card') : first).focus({ preventScroll: true });
    if (form && !finger) first.select();
}

function hidePanel() {
    // At once, so that the next key goes to the board and not to a hidden button.
    if ($('overlay').contains(document.activeElement)) document.activeElement.blur();
    $('overlay').hidden = true;
    $('play').inert = false;
}

function showHome() {
    clearTimeout(solvedTimer);
    keepRun();
    run = null;
    state = 'title';
    hint = null;
    held = -1;
    press = null;
    const saved = loadRun();
    if (saved && saved.over) {
        showResult(saved);
        return;
    }
    showPanel({
        title: 'Knit Together',
        sub: 'Tie cords between the houses. Give each house as many as its number, and join them all into one.',
        verse: LEVELS[LEVELS.length - 1],
        buttons: {
            'btn-journey': saved ? `Continue at board ${saved.level + 1}` : 'Set out',
            ...(saved ? { 'btn-end': saved.points ? `End with ${saved.points} points` : 'Start again' } : {}),
            'btn-boards': 'Boards',
            'btn-scores': 'High scores',
        },
    });
}

function onJourney() {
    const saved = loadRun();
    if (saved && saved.over) showResult(saved);
    else if (saved) continueJourney(saved);
    else startJourney();
}

function showBoards() {
    showPanel({
        title: 'Boards',
        sub: 'Play one board by itself. ★ marks a par.',
        boards: true,
        buttons: { 'btn-home': 'Back' },
    });
}

/** The high scores, with the one at `mine` picked out. */
function showScores(mine = -1) {
    const any = loadScores().length > 0;
    showPanel({
        title: 'High scores',
        sub: any ? '' : 'No journeys yet. Set out, and yours can be the first.',
        scores: mine,
        buttons: { 'btn-home': 'Back' },
    });
}

/** Fills in the list, or puts it away if `mine` is null or it is empty. */
function renderScores(mine) {
    const list = mine === null ? [] : loadScores();
    $('scores').hidden = !list.length;
    $('scores').tBodies[0].replaceChildren(...list.map(({ name, score, ms }, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, name, score, clock(ms)]) row.insertCell().textContent = text;
        return row;
    }));
}

function renderBoards(shown) {
    $('level-select').hidden = !shown;
    $('level-select').replaceChildren(...(shown ? LEVELS : []).map((lv, i) => {
        const number = i + 1;
        const best = bests[number];
        const par = parOf(parseLevel(lv));
        const open = number <= progress;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'level-btn';
        button.disabled = !open;
        button.title = open ? lv.name : 'Locked';
        button.classList.toggle('cleared', number < progress);
        button.classList.toggle('perfect', best === par);
        const note = document.createElement('small');
        note.textContent = !open ? 'locked' : best === par ? '★ par' : best ? `${best}, par ${par}` : `par ${par}`;
        button.append(String(number), note);
        button.addEventListener('click', () => loadLevel(i));
        return button;
    }));
}

function announce(text) {
    $('announce').textContent = text;
}

function updateHud() {
    const { name, tip = '' } = LEVELS[level];
    const filled = board.houses.filter(({ need }, h) => cordsAt(board, cords, h) === need).length;
    $('level').textContent = `${level + 1} / ${LEVELS.length}`;
    $('level-name').textContent = name;
    $('run').textContent = run ? `${run.points} points` : 'Single board';
    $('houses').textContent = `${filled} / ${board.houses.length}`;
    $('moves').textContent = String(moves);
    $('par').textContent = String(parOf(board));
    $('best').textContent = String(bests[level + 1] || '—');
    $('btn-undo').setAttribute('aria-disabled', !past.length);
    $('message').classList.toggle('warn', Boolean(notice));
    $('message').textContent = notice || (hint ? `${hintText()}${run ? ' (20 points)' : ''}` : moves ? '' : tip);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function describeHouse(h) {
    const { r, c, need } = board.houses[h];
    return `the ${need} in row ${r + 1}, column ${c + 1}`;
}

/** The pair that leads from a house in a direction, or -1. */
function pairToward(house, dx, dy) {
    const found = board.pairsOf[house].find((p) => {
        const { a, across } = board.pairs[p];
        return across === (dx !== 0) && (a === house) === (dx + dy > 0);
    });
    return found === undefined ? -1 : found;
}

const otherEnd = ({ a, b }, house) => (a === house ? b : a);

/** Where a pointer is on the board, in cells. */
function pointAt(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * board.size, y: (event.clientY - rect.top) / rect.height * board.size };
}

/** The house at a point of the board, or -1. Houses never touch, so there is only one. */
function houseAt({ x, y }) {
    return board.houses.findIndex(({ r, c }) => Math.hypot(c + 0.5 - x, r + 0.5 - y) <= HOUSE_REACH);
}

/** The pairs a point lies between: two where ways cross, unless one has a cord. */
function pairsAt({ x, y }) {
    const cell = Math.floor(y) * board.size + Math.floor(x);
    const here = board.pairs.flatMap((p, i) => (p.cells.includes(cell) ? [i] : []));
    const tied = here.filter((p) => cords[p]);
    return tied.length ? tied : here;
}

function pressHouse(house) {
    const pair = held < 0 ? -1 : pairBetween(board, held, house);
    if (pair >= 0) {
        held = -1;
        tie(pair);
    } else {
        held = held === house ? -1 : house;
        if (held >= 0) announce(`Holding ${describeHouse(house)}.`);
    }
}

function pressGap(point) {
    held = -1;
    const here = pairsAt(point);
    if (here.length > 1) refuse('Two ways cross here. Drag from one house to another instead.');
    else if (here.length) tie(here[0]);
}

function onPointerDown(event) {
    pressedBy = event.pointerType;
    // Ctrl and a click is a Mac's right-click: see onContextMenu().
    if (press || state !== 'playing' || event.button !== 0 || event.ctrlKey) return;
    const from = pointAt(event);
    press = { id: event.pointerId, from, to: from, house: houseAt(from) };
    cursorShown = false;
    canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
    if (press && press.id === event.pointerId) press.to = pointAt(event);
}

/** The pair a drag from a house points along, or -1 if it is short or slanted. */
function pairDragged({ from, to, house }) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const [far, aside] = [Math.max(Math.abs(dx), Math.abs(dy)), Math.min(Math.abs(dx), Math.abs(dy))];
    if (house < 0 || far < DRAG_LEAST || aside > far * DRAG_SLANT) return -1;
    return Math.abs(dx) > Math.abs(dy) ? pairToward(house, Math.sign(dx), 0) : pairToward(house, 0, Math.sign(dy));
}

function onPointerUp(event) {
    if (!press || press.id !== event.pointerId) return;
    const done = { ...press, to: pointAt(event) };
    press = null;
    if (state !== 'playing') return;
    if (Math.hypot(done.to.x - done.from.x, done.to.y - done.from.y) < DRAG_LEAST) {
        if (done.house >= 0) pressHouse(done.house);
        else pressGap(done.from);
        return;
    }
    held = -1;
    tie(pairDragged(done));
}

function onContextMenu(event) {
    event.preventDefault();
    // A long press by finger also comes here; it may be the start of a drag.
    if (pressedBy === 'touch') return;
    const here = pairsAt(pointAt(event));
    if (here.length === 1) untie(here[0]);
}

function onArrow(key) {
    cursorShown = true;
    const pair = pairToward(cursor, ...ARROWS[key]);
    if (held >= 0) {
        cursor = held;
        tie(pairToward(held, ...ARROWS[key]));
    } else if (pair >= 0) {
        cursor = otherEnd(board.pairs[pair], cursor);
        announce(`At ${describeHouse(cursor)}, with ${plural(cordsAt(board, cords, cursor), 'cord')}.`);
    }
}

function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.id === 'name-input') return;
    const { key } = event;
    const letter = key.toLowerCase();
    if (key === ' ' || Object.hasOwn(ARROWS, key)) {
        // A button reached with Tab keeps its own keys.
        if (key === ' ' && event.target.closest && event.target.closest('button')) return;
        if (state !== 'playing') return;
        event.preventDefault();     // the page must not scroll
    }
    if (event.repeat) return;

    // The name form has nothing behind it to go back to.
    if (key === 'Escape') { if ($('name-form').hidden) showHome(); }
    else if (letter === 'n') goOn();
    else if (letter === 'r') resetLevel();
    else if (letter === 'u') undo();
    else if (letter === 'h') showHint();
    else if (state === 'playing' && Object.hasOwn(ARROWS, key)) onArrow(key);
    else if (state === 'playing' && key === ' ') {
        cursorShown = true;
        held = held === cursor ? -1 : cursor;
        announce(held < 0 ? 'Let go.' : `Holding ${describeHouse(cursor)}. Arrows tie a cord.`);
    }
}

function onClick(id, action) {
    $(id).addEventListener('click', (event) => {
        // A mouse or finger must not leave a button holding Space and Enter.
        if (event.detail > 0) $(id).blur();
        action();
    });
}

// ---------------------------------------------------------------------------
// Fitting the window. The board is as wide as the window allows once what is
// around it has been measured.
// ---------------------------------------------------------------------------
let lastFit = '';
let nextFitCheck = 0;

function fitBoard() {
    const play = $('play');
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    play.classList.toggle('side', side);
    let availW = innerWidth - 16;
    let availH = innerHeight - (side ? 12 : MARGIN);
    if (side) {
        availW -= SIDE_COLUMN;
    } else {
        for (const child of play.children) {
            if (child !== canvas && child.offsetHeight) availH -= child.offsetHeight + GAP;
        }
    }
    const width = Math.floor(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, availW, availH)));
    const dpr = window.devicePixelRatio || 1;
    const fit = `${width} ${side} ${dpr}`;
    if (fit === lastFit) return;
    lastFit = fit;
    document.documentElement.style.setProperty('--w', `${width}px`);
    canvas.width = canvas.height = Math.round(width * dpr);
    draw();
}

let lastFrame = 0;

function frame(now) {
    // Capped, so the time a tab spends hidden or asleep is not counted.
    const ms = lastFrame ? Math.min(1000, now - lastFrame) : 0;
    lastFrame = now;
    if (run && state === 'playing') run.ms += ms;
    if (now >= nextFitCheck) {
        nextFitCheck = now + FIT_CHECK_MS;
        fitBoard();
    }
    draw();
    window.requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', () => { press = null; });
canvas.addEventListener('contextmenu', onContextMenu);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', fitBoard);
window.addEventListener('pagehide', keepRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepRun(); });
$('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    signScore();
});
onClick('btn-undo', undo);
onClick('btn-hint', showHint);
onClick('btn-reset', resetLevel);
onClick('btn-menu', showHome);
onClick('btn-next', goOn);
onClick('btn-again', resetLevel);
onClick('btn-journey', onJourney);
onClick('btn-end', endJourney);
onClick('btn-boards', showBoards);
onClick('btn-scores', () => showScores());
onClick('btn-home', showHome);

loadLevel(Math.min(progress, LEVELS.length) - 1);   // a board to see behind the title
showHome();
window.requestAnimationFrame(frame);
