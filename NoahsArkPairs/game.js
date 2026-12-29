// Noah's Ark Pairs: state, screens, input and layout. The rules are in rules.js
// and saving is in scores.js. The state lives on the global scope on purpose:
// the Playwright suite drives the game directly (startPractice, flipAt, pause).

const MISS_MS = 900;            // how long a missed pair stays up
const SKIP_AFTER_MS = 250;      // after this, the next card may be turned at once
const CLEARED_PAUSE_MS = 800;   // time to see the finished board
const TICK_MS = 200;
const LONGEST_TICK_MS = 1000;   // a computer that slept was not playing
const MAX_CARD = 130;
const MIN_CARD = 40;
const TURN_GAIN = 1.15;         // only lay the grid the other way if cards grow this much

const $ = (id) => document.getElementById(id);

let state = 'title';            // title | playing | paused | cleared
let board = deal(0);
let run = null;                 // the voyage, or null in practice
let miss = null;                // the two cards of a miss still showing
let missedAt = 0;
let missTimer = 0;
let clearedTimer = 0;
let boardMs = 0;                // time on this board, in practice and on a voyage
let lastTick = 0;
let cursor = 0;
let wide = false;               // the grid lies on its side
let tiles = [];
let bests = loadBests();
let progress = loadProgress(bests);

const plural = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

function clock(ms) {
    const s = Math.floor(ms / 1000);
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600);
    const m = Math.floor(s / 60) % 60;
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

// ---------------------------------------------------------------------------
// Playing a board
// ---------------------------------------------------------------------------

/** Puts a board on the table and starts play. */
function playOn(next) {
    clearTimeout(missTimer);
    clearTimeout(clearedTimer);
    miss = null;
    board = next;
    boardMs = 0;
    cursor = board.first ?? 0;
    state = 'playing';
    buildGrid();
    hidePanel();
    tiles[cursor].focus({ preventScroll: true });
}

function startPractice(level) {
    run = null;
    playOn(deal(level));
}

function playVoyage() {
    if (!run.board) run.board = deal(run.level);
    openBoard(run.level + 1);
    saveRun(run);
    playOn(run.board);
}

const isUp = (i) => i === board.first || board.found.includes(i) || (miss !== null && miss.includes(i));

function flipAt(i) {
    if (state !== 'playing') return;
    if (miss) {
        if (performance.now() - missedAt < SKIP_AFTER_MS) return;
        settleMiss();
    }
    const turn = turnOver(board, i);
    if (!turn) return;
    cursor = i;
    const name = KINDS[board.deck[i]].name;
    if (turn.kind === 'first') {
        announce(name);
    } else if (turn.kind === 'pair') {
        announce(`${name}, a pair. ${board.found.length / 2} of ${BOARDS[board.level].pairs} found.`);
    } else {
        announce(`${name}, not a pair.`);
        miss = turn.cards;
        missedAt = performance.now();
        missTimer = setTimeout(settleMiss, MISS_MS);
    }
    if (isCleared(board)) finishBoard();
    else if (run) saveRun(run);
    render();
}

/** Turns a missed pair face down again. */
function settleMiss() {
    clearTimeout(missTimer);
    miss = null;
    render();
}

function finishBoard() {
    state = 'cleared';
    const { level, moves, slips } = board;
    const number = level + 1;
    const record = bests[number] !== undefined && moves < bests[number];
    if (bests[number] === undefined || record) {
        bests[number] = moves;
        store.set(BESTS_KEY, JSON.stringify(bests));
    }
    openBoard(Math.min(number + 1, BOARDS.length));
    let gained = 0;
    if (run) {      // saved now, in case the page is closed before the panel is up
        gained = boardPoints(level, slips);
        Object.assign(run, { level: number, points: run.points + gained, board: null, over: number === BOARDS.length });
        saveRun(run);
    }
    clearedTimer = setTimeout(() => showCleared(gained, record), CLEARED_PAUSE_MS);
}

function openBoard(number) {
    if (number <= progress) return;
    progress = number;
    store.set(PROGRESS_KEY, String(progress));
}

function pause() {
    if (state !== 'playing') return;
    tick();
    state = 'paused';
    settleMiss();   // or a pause would give longer to look
    if (run) saveRun(run);
    showPanel({
        title: 'Paused',
        sub: `${BOARDS[board.level].name}, ${board.found.length / 2} of ${plural(BOARDS[board.level].pairs, 'pair')} found`,
        buttons: { 'btn-resume': 'Resume', ...(run ? {} : { 'btn-again': 'Start again' }), 'btn-home': 'Menu' },
    });
}

function resume() {
    if (state !== 'paused') return;
    state = 'playing';
    hidePanel();
    tiles[cursor].focus({ preventScroll: true });
}

/** Counts time, but only while a board is in play. */
function tick() {
    const now = performance.now();
    const passed = Math.min(now - lastTick, LONGEST_TICK_MS);
    lastTick = now;
    if (state !== 'playing') return;
    boardMs += passed;
    if (run) run.ms += passed;
    $('time').textContent = clock(run ? run.ms : boardMs);
}

// ---------------------------------------------------------------------------
// The voyage and its score
// ---------------------------------------------------------------------------

function onVoyage() {
    run = loadRun() || newRun();
    if (run.over) showResult();
    else playVoyage();
}

/** Asks first: an ended voyage cannot be taken up again. */
function askToEnd() {
    showPanel({
        title: 'End the voyage?',
        sub: 'The points you have will count. The rest of the boards will not be sailed.',
        buttons: { 'btn-voyage': 'Keep sailing', 'btn-finish': 'End the voyage', 'btn-home': 'Menu' },
    });
}

function endVoyage() {
    run = loadRun();
    if (!run) {             // already ended in another tab
        showHome();
        return;
    }
    run.over = true;
    run.board = null;
    saveRun(run);
    showResult();
}

/** The end of a voyage: the name form if the score makes the list. */
function showResult() {
    state = 'title';
    const { points, ms, level } = run;
    const title = level === BOARDS.length ? 'Dry land!' : 'Voyage ended';
    const line = `${plural(points, 'point')} from ${plural(level, 'board')} in ${clock(ms)}.`;
    if (rankOf(points, ms) < 0) {
        clearRun();
        const sub = points ? `${line} Not among the top five this time.` : 'No boards cleared, so no points to keep.';
        showPanel({ title, sub, scores: -1, buttons: { 'btn-voyage': 'Begin the voyage', 'btn-home': 'Menu' } });
        return;
    }
    const last = store.get(NAME_KEY);
    $('name-input').value = last === null ? '' : cleanName(last);
    showPanel({ title, sub: `${line} That is among the top five!`, form: true, buttons: {} });
}

function signScore() {
    const ended = loadRun();
    if (!ended || !ended.over) {    // signed in another tab, which may be on a new voyage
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
// Panels. One card serves as title, result, board list, name form and high
// scores; each screen names the parts and the buttons it wants.
// ---------------------------------------------------------------------------

function showPanel({ title, sub = '', points = '', verse = null, form = false, scores = null, boards = false, buttons }) {
    $('overlay-title').textContent = title;
    $('overlay-sub').textContent = sub;
    $('overlay-points').textContent = points;
    $('overlay-verse').textContent = '';
    if (verse) {
        const cite = document.createElement('cite');
        cite.textContent = verse.ref;
        $('overlay-verse').append(`“${verse.verse}”`, cite);
    }
    $('name-form').hidden = !form;
    renderScores(scores);
    renderBoards(boards);
    for (const button of document.querySelectorAll('.buttons button')) {
        button.hidden = !(button.id in buttons);
        button.textContent = buttons[button.id] || '';
    }
    $('overlay').hidden = false;
    $('overlay').scrollTop = 0;
    $('play').inert = true;
    // On a phone, focus the card itself: a field would bring up the keyboard.
    const finger = window.matchMedia('(pointer: coarse)').matches;
    const first = form ? $('name-input') : document.querySelector('.buttons button:not([hidden])');
    (finger ? document.querySelector('.panel') : first).focus({ preventScroll: true });
    if (form && !finger) first.select();
}

function hidePanel() {
    $('overlay').hidden = true;
    $('play').inert = false;
    lastTick = performance.now();
    fitBoard();
}

function showHome() {
    state = 'title';
    const saved = loadRun();
    let sub = 'Turn two cards at a time and bring every pair into the ark.';
    if (saved && saved.over) sub = `A voyage of ${plural(saved.points, 'point')} is waiting to be signed.`;
    else if (saved) sub = `Your voyage is at board ${saved.level + 1} of ${BOARDS.length}, with ${plural(saved.points, 'point')}.`;
    showPanel({
        title: "Noah's Ark Pairs",
        sub,
        verse: BOARDS[0],
        buttons: {
            'btn-voyage': !saved ? 'Begin the voyage' : saved.over ? 'Sign your score' : 'Continue the voyage',
            ...(saved && !saved.over ? { 'btn-end': 'End the voyage' } : {}),
            'btn-boards': 'Boards',
            'btn-scores': 'High scores',
        },
    });
}

function showCleared(gained, record) {
    const { level, moves, slips } = board;
    const here = BOARDS[level];
    const last = level + 1 === BOARDS.length;
    const how = slips ? plural(slips, 'slip') : 'no slips';
    showPanel({
        title: run && last ? 'Dry land!' : 'All aboard!',
        sub: `${here.pairs} pairs in ${plural(moves, 'move')}, with ${how}.${record ? ' Your best yet!' : ''}`,
        points: run ? `+${plural(gained, 'point')} · ${run.points.toLocaleString('en')} in all` : '',
        verse: here,
        buttons: {
            ...(run && last ? { 'btn-next': 'See your score' } : {}),
            ...(!last ? { 'btn-next': 'Next board' } : {}),
            ...(run ? {} : { 'btn-again': 'Play again', 'btn-boards': 'Boards' }),
            'btn-home': 'Menu',
        },
    });
}

function onNext() {
    if (!run) startPractice(board.level + 1);
    else if (run.over) showResult();
    else playVoyage();
}

function showBoards() {
    state = 'title';
    showPanel({
        title: 'Boards',
        sub: 'Practise any board you have reached. Only voyages earn points.',
        boards: true,
        buttons: { 'btn-home': 'Menu' },
    });
}

/** The high scores, with the one at `mine` picked out. */
function showScores(mine = -1) {
    showPanel({
        title: 'High scores',
        sub: loadScores().length ? '' : 'No voyages yet. Set sail, and yours can be the first.',
        scores: mine,
        buttons: { 'btn-home': 'Menu' },
    });
}

/** Fills in the list, or puts it away if `mine` is null or it is empty. */
function renderScores(mine) {
    const list = mine === null ? [] : loadScores();
    $('scores').hidden = !list.length;
    $('scores').tBodies[0].replaceChildren(...list.map(({ name, score, ms }, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, name, score.toLocaleString('en'), clock(ms)]) row.insertCell().textContent = text;
        return row;
    }));
}

function renderBoards(shown) {
    $('level-select').hidden = !shown;
    $('level-select').replaceChildren(...(shown ? BOARDS : []).map(({ name, pairs }, i) => {
        const number = i + 1;
        const best = bests[number];
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = number > progress;
        const note = document.createElement('small');
        note.textContent = best === undefined ? `${pairs} pairs` : `best ${best}`;
        button.append(String(number), note);
        button.setAttribute('aria-label', `${number}, ${name}, ${pairs} pairs${best === undefined ? '' : `, best ${best} moves`}`);
        button.classList.toggle('done', best !== undefined);
        button.addEventListener('click', () => startPractice(i));
        return button;
    }));
}

function announce(text) {
    $('announce').textContent = text;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function buildGrid() {
    const { name, sky } = BOARDS[board.level];
    document.body.dataset.sky = sky;
    $('board-name').textContent = name;
    $('aboard').replaceChildren();
    tiles = board.deck.map((_, i) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'card-tile';
        tile.innerHTML = '<span class="flip"><span class="back"></span><span class="front"><span class="face"></span><span class="name"></span></span></span>';
        tile.addEventListener('click', () => flipAt(i));
        tile.addEventListener('focus', () => { setCursor(i); });
        return tile;
    });
    $('grid').replaceChildren(...tiles);
    render();
}

function render() {
    const { level, deck, found, moves, slips } = board;
    const { pairs, short } = BOARDS[level];
    $('level').textContent = `${level + 1}/${BOARDS.length}`;
    $('pairs').textContent = `${found.length / 2}/${pairs}`;
    $('moves').textContent = moves;
    $('slips').textContent = slips;
    $('time').textContent = clock(run ? run.ms : boardMs);
    const best = bests[level + 1];
    $('run').textContent = run ? plural(run.points, 'point') : best === undefined ? '' : `Best: ${best} moves`;

    tiles.forEach((tile, i) => {
        const up = isUp(i);
        const kind = KINDS[deck[i]];
        const [row, col] = wide ? [i % short, Math.floor(i / short)] : [Math.floor(i / short), i % short];
        tile.classList.toggle('up', up);
        tile.classList.toggle('found', found.includes(i));
        tile.classList.toggle('missed', miss !== null && miss.includes(i));
        // The picture is not on the page until its card is turned.
        tile.querySelector('.face').textContent = up ? kind.face : '';
        tile.querySelector('.name').textContent = up ? kind.name : '';
        const what = !up ? 'face down' : found.includes(i) ? `${kind.name}, found` : kind.name;
        tile.setAttribute('aria-label', `Row ${row + 1}, column ${col + 1}, ${what}`);
        tile.tabIndex = i === cursor ? 0 : -1;
    });

    for (let n = $('aboard').childElementCount; n < found.length / 2; n++) {
        const animal = document.createElement('span');
        animal.textContent = KINDS[deck[found[n * 2]]].face;
        $('aboard').append(animal);
    }
}

/**
 * Makes the cards as large as the space allows. Card i is at row i / short,
 * column i % short of an upright grid. On a wide screen the grid lies on its
 * side, with rows and columns swapped, so cards keep the same neighbours.
 */
function fitBoard() {
    const { short, long } = BOARDS[board.level];
    const stage = $('stage');
    const gap = stage.clientWidth < 500 ? 6 : 10;
    const size = (cols, rows) => Math.min(
        (stage.clientWidth - gap * (cols - 1)) / cols,
        (stage.clientHeight - gap * (rows - 1)) / rows,
        MAX_CARD,
    );
    const upright = size(short, long);
    const lying = size(long, short);
    const turn = wide ? upright > lying * TURN_GAIN : lying > upright * TURN_GAIN;
    if (turn) wide = !wide;
    const card = Math.max(MIN_CARD, Math.floor(wide ? lying : upright));
    const grid = $('grid');
    grid.classList.toggle('wide', wide);
    grid.style.setProperty('--short', short);
    grid.style.setProperty('--card', `${card}px`);
    grid.style.setProperty('--gap', `${gap}px`);
    grid.classList.toggle('named', card >= 72);
    if (turn) render();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function setCursor(i) {
    tiles[cursor].tabIndex = -1;
    cursor = i;
    tiles[cursor].tabIndex = 0;
}

function moveCursor(dx, dy) {
    const { short, long } = BOARDS[board.level];
    if (wide) [dx, dy] = [dy, dx];
    const col = Math.min(short - 1, Math.max(0, cursor % short + dx));
    const row = Math.min(long - 1, Math.max(0, Math.floor(cursor / short) + dy));
    tiles[row * short + col].focus({ preventScroll: true });
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target === $('name-input')) return;
    const { key } = event;
    if (key === 'p' || key === 'P' || key === 'Escape') {
        if (event.repeat) return;
        if (state === 'playing') pause();
        else if (state === 'paused') resume();
    } else if (state === 'playing' && key in ARROWS) {
        event.preventDefault();
        moveCursor(...ARROWS[key]);
    } else if (event.repeat && (key === 'Enter' || key === ' ')) {
        event.preventDefault();     // a held key presses a button once
    }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    signScore();
});

const onClick = (id, action) => $(id).addEventListener('click', () => action());
onClick('btn-pause', pause);
onClick('btn-resume', resume);
onClick('btn-next', onNext);
onClick('btn-again', () => startPractice(board.level));
onClick('btn-voyage', onVoyage);
onClick('btn-end', askToEnd);
onClick('btn-finish', endVoyage);
onClick('btn-boards', showBoards);
onClick('btn-scores', () => showScores());
onClick('btn-home', showHome);

new ResizeObserver(fitBoard).observe($('stage'));
setInterval(tick, TICK_MS);

buildGrid();    // a board to see behind the title
fitBoard();
showHome();
