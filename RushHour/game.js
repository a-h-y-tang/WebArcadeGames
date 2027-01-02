// Little Ships: state, screens, input and drawing. The rules are in rules.js,
// the hints in solver.js and saving in scores.js. The state lives on the global
// scope on purpose: the Playwright suite drives the game directly.

const CLEARED_PAUSE_MS = 900;   // time to see the ship sail out, as in style.css
const TICK_MS = 200;
const LONGEST_TICK_MS = 1000;   // a computer that slept was not playing
const DRAG_START = 5;           // pixels a ship must move before it is a drag

const SAILS = ['#d9574a', '#3fa796', '#e59a3c', '#8e6cc0', '#d77fa1', '#6fae4c', '#4d8fd6', '#c9b458', '#b0683f', '#52b9c9', '#a94f6d', '#7f8fa6'];

const MESSAGES = {      // each fits on one line of a narrow phone
    begin: 'Bring the white sail out by the gate.',
    pick: 'Pick a ship to sail.',
    sail: 'Drag it, or pick a marked square.',
    shut: 'This ship has no room to sail.',
    noRoom: 'No room that way.',
    across: 'This ship goes left and right only.',
    upright: 'This ship goes up and down only.',
};

const LAST_VERSE = { ref: 'Mark 4:39', verse: 'And he arose, and rebuked the wind, and said unto the sea, Peace, be still. And the wind ceased, and there was a great calm.' };

const $ = (id) => document.getElementById(id);

let state = 'title';            // title | playing | paused | cleared
let board = newBoard(HARBOURS.length - 1);
let run = null;                 // the journey, or null in practice
let picked = null;              // the id of the ship picked, or null
let hint = null;                // { id, by } while a hint is showing
let drag = null;                // { id, pointer, from, square, room, by } while a ship is held
let clearedTimer = 0;
let boardMs = 0;                // time on this harbour
let lastTick = 0;
let bests = loadBests();
let progress = loadProgress(bests);

const shipOf = (id) => board.ships.find((ship) => ship.id === id);
const plural = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

function clock(ms) {
    const s = Math.floor(ms / 1000);
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600);
    const m = Math.floor(s / 60) % 60;
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

// ---------------------------------------------------------------------------
// Playing a harbour
// ---------------------------------------------------------------------------

/** Sets out a harbour and starts play. */
function playOn(next) {
    clearTimeout(clearedTimer);
    board = next;
    boardMs = 0;
    state = 'playing';
    layShips();
    hidePanel();
    boardChanged();
    if (state !== 'playing') return;    // the journey went on in another tab
    focusShip(LEAD);
    say(MESSAGES.begin);
}

function startPractice(level) {
    run = null;
    playOn(newBoard(level));
}

function playJourney() {
    if (!run.board) run.board = newBoard(run.level);
    openHarbour(run.level + 1);
    if (keepRun()) playOn(run.board);
}

/** Saves the journey. If another tab has moved it on, leaves it to that tab and returns false. */
function keepRun() {
    if (saveRun(run)) return true;
    run = null;
    showHome('This journey was carried on in another tab. ');
    return false;
}

/** After any move, or one taken back: forgets what was true of the old position. */
function boardChanged() {
    letGo();
    hint = null;
    if (state === 'playing') {
        say(prompt());
        if (run) keepRun();
    }
    render();
}

/** What to say about the ship picked, if any. */
function prompt() {
    if (picked === null) return MESSAGES.pick;
    const { across } = shipOf(picked);
    if (hint) {
        const way = across ? ['left', 'right'] : ['up', 'down'];
        return `Sail this ship ${plural(Math.abs(hint.by), 'square')} ${way[hint.by < 0 ? 0 : 1]}.`;
    }
    const room = roomFor(board.ships, shipOf(picked));
    if (!room.some(Boolean)) return MESSAGES.shut;
    return board.moves.at(-1)?.id === picked ? roomText(across, room) : MESSAGES.sail;
}

const roomText = (across, [back, on]) => `Room: ${across ? `${back} left, ${on} right` : `${back} up, ${on} down`}.`;

function pick(id) {
    if (state !== 'playing' || id === picked) return;
    picked = id;
    hint = null;
    say(prompt());
    render();
}

/** Slides a ship by some squares. Returns whether it could. */
function sail(id, by) {
    if (state !== 'playing' || !slide(board, id, by)) return false;
    if (isOut(board.ships)) finishHarbour();
    boardChanged();
    return true;
}

/** Sails the picked ship towards a square, as far as it can go. */
function sailTowards(r, c) {
    if (state !== 'playing' || picked === null) return;
    const ship = shipOf(picked);
    if (ship.across ? r !== ship.r : c !== ship.c) {
        say(ship.across ? MESSAGES.across : MESSAGES.upright);
        return;
    }
    const [back, on] = roomFor(board.ships, ship);
    const first = ship.across ? ship.c : ship.r;
    const to = ship.across ? c : r;
    const by = to < first ? Math.max(to - first, -back) : Math.min(to - (first + ship.len - 1), on);
    if (!sail(picked, by)) say(MESSAGES.noRoom);
}

/** An arrow key: one square, if the picked ship lies that way. */
function steer(across, by) {
    if (picked === null) return;
    const ship = shipOf(picked);
    if (ship.across !== across) say(ship.across ? MESSAGES.across : MESSAGES.upright);
    else if (!sail(picked, by)) say(MESSAGES.noRoom);
}

function undo() {
    if (state === 'playing' && takeBack(board)) boardChanged();
}

function restart() {
    if (state === 'playing' && startOver(board)) boardChanged();
}

function askHint() {
    if (state !== 'playing') return;
    letGo();
    if (!hint) {
        hint = bestMove(board);
        if (!board.paid) board.hints++;
        board.paid = true;
        if (run && !keepRun()) return;
    }
    picked = hint.id;
    say(prompt());
    render();
    focusShip(picked);
}

function finishHarbour() {
    state = 'cleared';
    say('');
    const number = board.level + 1;
    bests = loadBests();    // another tab may have added to them
    if (!(bests[number] <= board.moves.length)) {
        bests[number] = board.moves.length;
        store.set(BESTS_KEY, JSON.stringify(bests));
    }
    openHarbour(Math.min(number + 1, HARBOURS.length));
    let gained = 0;
    if (run) {      // saved now, in case the page is closed before the panel is up
        gained = harbourPoints(board);
        Object.assign(run, { level: number, points: run.points + gained, board: null, over: number === HARBOURS.length });
        if (!keepRun()) return;
    }
    clearedTimer = setTimeout(() => showCleared(gained), CLEARED_PAUSE_MS);
}

function openHarbour(number) {
    progress = Math.max(progress, loadProgress(bests));
    if (number <= progress) return;
    progress = number;
    store.set(PROGRESS_KEY, String(progress));
}

function pause() {
    if (state !== 'playing') return;
    tick();
    letGo();
    if (run && !keepRun()) return;
    state = 'paused';
    render();
    showPanel({
        title: 'Paused',
        sub: `${HARBOURS[board.level].name}, ${plural(board.moves.length, 'move')} made`,
        verse: HARBOURS[board.level],
        buttons: { 'btn-resume': 'Resume', 'btn-home': 'Menu' },
    });
}

function resume() {
    if (state !== 'paused') return;
    state = 'playing';
    hidePanel();
    focusShip(picked || LEAD);
}

/** Counts time, but only while a harbour is in play. */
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
// The journey and its score
// ---------------------------------------------------------------------------

function onJourney() {
    run = loadRun() || newRun();
    if (run.over) showResult();
    else playJourney();
}

/** Asks first: an ended journey cannot be taken up again. */
function askToEnd() {
    showPanel({
        title: 'End the journey?',
        sub: 'The points you have will count. The rest of the harbours will not be played.',
        buttons: { 'btn-journey': 'Keep going', 'btn-finish': 'End the journey', 'btn-home': 'Menu' },
    });
}

function endJourney() {
    run = loadRun();
    if (!run) {             // already ended in another tab
        showHome();
        return;
    }
    run.over = true;
    run.board = null;
    if (keepRun()) showResult();
}

/** The end of a journey: the name form if the score makes the list. */
function showResult() {
    state = 'title';
    const { points, ms, level } = run;
    const title = level === HARBOURS.length ? 'The other side!' : 'Journey ended';
    const line = `${plural(points, 'point')} from ${plural(level, 'harbour')} in ${clock(ms)}.`;
    if (rankOf(points, ms) < 0) {
        clearRun(run);
        const sub = points ? `${line} Not among the top five this time.` : 'No harbours cleared, so no points to keep.';
        showPanel({ title, sub, scores: -1, buttons: { 'btn-journey': 'Begin the journey', 'btn-home': 'Menu' } });
        return;
    }
    const last = store.get(NAME_KEY);
    $('name-input').value = last === null ? '' : cleanName(last);
    showPanel({ title, sub: `${line} That is among the top five!`, form: true, buttons: {} });
}

function signScore() {
    const ended = loadRun();
    if (!ended || !isSameSave(ended, run)) {    // signed in another tab, which may be on a new journey
        showScores();
        return;
    }
    const name = cleanName($('name-input').value);
    store.set(NAME_KEY, name);
    const place = addScore(name, ended.points, ended.ms);
    clearRun(run);
    showScores(place);
}

// ---------------------------------------------------------------------------
// Panels. One card serves as title, result, harbour list, name form and high
// scores; each screen names the parts and the buttons it wants.
// ---------------------------------------------------------------------------

function showPanel({ title, sub = '', points = '', verse = null, form = false, scores = null, harbours = false, buttons }) {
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
    renderHarbours(harbours);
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
}

function showHome(news = '') {
    state = 'title';
    const saved = loadRun();
    let sub = 'Slide the other ships out of the way, and bring the ship with the white sail out through the gate on the right.';
    if (saved && saved.over) sub = `A journey of ${plural(saved.points, 'point')} is waiting to be signed.`;
    else if (saved) sub = `Your journey is at harbour ${saved.level + 1} of ${HARBOURS.length}, with ${plural(saved.points, 'point')}.`;
    showPanel({
        title: 'Little Ships',
        sub: news + sub,
        verse: { ref: 'Mark 4:35', verse: 'And the same day, when the even was come, he saith unto them, Let us pass over unto the other side.' },
        buttons: {
            'btn-journey': !saved ? 'Begin the journey' : saved.over ? 'Sign your score' : 'Continue the journey',
            ...(saved && !saved.over ? { 'btn-end': 'End the journey' } : {}),
            'btn-harbours': 'Harbours',
            'btn-scores': 'High scores',
        },
    });
}

function showCleared(gained) {
    const { level, moves, hints } = board;
    const { aim } = HARBOURS[level];
    const last = level + 1 === HARBOURS.length;
    const count = `${plural(moves.length, 'move')}${hints ? ` and ${plural(hints, 'hint')}` : ''}`;
    showPanel({
        title: run && last ? 'The other side!' : 'Out to sea!',
        sub: moves.length > aim ? `${count}. The aim is ${aim}.` : `${count}: the fewest there can be.`,
        points: run ? `+${plural(gained, 'point')} · ${run.points.toLocaleString('en')} in all` : '',
        verse: last ? LAST_VERSE : HARBOURS[level],
        buttons: {
            ...(run && last ? { 'btn-next': 'See your score' } : {}),
            ...(!last ? { 'btn-next': 'Next harbour' } : {}),
            ...(run ? {} : { 'btn-again': 'Play again', 'btn-harbours': 'Harbours' }),
            'btn-home': 'Menu',
        },
    });
}

function onNext() {
    if (!run) startPractice(board.level + 1);
    else if (run.over) showResult();
    else playJourney();
}

function showHarbours() {
    state = 'title';
    bests = loadBests();
    progress = Math.max(progress, loadProgress(bests));
    showPanel({
        title: 'Harbours',
        sub: 'Practise any harbour you have reached. Only journeys earn points.',
        harbours: true,
        buttons: { 'btn-home': 'Menu' },
    });
}

/** The high scores, with the one at `mine` picked out. */
function showScores(mine = -1) {
    showPanel({
        title: 'High scores',
        sub: loadScores().length ? '' : 'No journeys yet. Yours can be the first.',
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

function renderHarbours(shown) {
    $('level-select').hidden = !shown;
    $('level-select').replaceChildren(...(shown ? HARBOURS : []).map(({ name, aim }, level) => {
        const number = level + 1;
        const best = bests[number];
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = number > progress;
        const note = document.createElement('small');
        note.textContent = best ? `best ${best}` : `aim ${aim}`;
        button.append(String(number), note);
        button.setAttribute('aria-label', `${number}, ${name}, aim ${aim}${best ? `, best ${best}` : ''}`);
        button.classList.toggle('done', best === aim);
        button.addEventListener('click', () => startPractice(level));
        return button;
    }));
}

function say(text) {
    $('status').textContent = text;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const SVG = 'http://www.w3.org/2000/svg';

/** A ship from the pictures in index.html, which all lie across, turned if need be. */
function picture({ id, len, across }) {
    const svg = document.createElementNS(SVG, 'svg');
    const [long, wide] = [len * 60, 60];
    svg.setAttribute('viewBox', across ? `0 0 ${long} ${wide}` : `0 0 ${wide} ${long}`);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', id === LEAD ? '#lead' : `#ship${len}`);
    use.setAttribute('width', long);
    use.setAttribute('height', wide);
    if (!across) use.setAttribute('transform', `translate(${wide}) rotate(90)`);
    svg.append(use);
    return svg;
}

const squares = Array.from({ length: SIZE * SIZE }, (_, i) => {
    const square = document.createElement('div');
    const [r, c] = [Math.floor(i / SIZE), i % SIZE];
    square.className = 'square';
    square.dataset.at = `${r},${c}`;
    square.addEventListener('click', () => sailTowards(r, c));
    return square;
});
$('water').append(...squares);

let hulls = new Map();      // the button for each ship, by id

/** Makes the buttons for a new set of ships. */
function layShips() {
    letGo();
    picked = null;
    hulls.forEach((hull) => hull.remove());
    hulls = new Map(board.ships.map((ship, i) => {
        const hull = document.createElement('button');
        hull.type = 'button';
        hull.className = 'ship';
        hull.dataset.id = ship.id;
        hull.style.setProperty('--w', ship.across ? ship.len : 1);
        hull.style.setProperty('--h', ship.across ? 1 : ship.len);
        hull.style.setProperty('--sail', SAILS[i % SAILS.length]);
        hull.append(picture(ship));
        hull.addEventListener('focus', () => pick(ship.id));
        hull.addEventListener('pointerdown', (event) => holdShip(event, ship.id));
        return [ship.id, hull];
    }));
    $('water').append(...new Set([hulls.get(LEAD), ...hulls.values()]));    // Tab starts from the lead ship
}

function focusShip(id) {
    hulls.get(id).focus({ preventScroll: true });
}

function describe({ id, r, c, len, across }, room) {
    const name = id === LEAD ? "The disciples' ship" : `Ship ${id}`;
    const place = across ? `row ${r + 1}, columns ${c + 1} to ${c + len}` : `column ${c + 1}, rows ${r + 1} to ${r + len}`;
    return `${name}, ${place}. ${roomText(across, room)}`;
}

function place(ship, by = 0) {
    const { style } = hulls.get(ship.id);
    style.setProperty('--r', ship.r + (ship.across ? 0 : by));
    style.setProperty('--c', ship.c + (ship.across ? by : 0));
}

function render() {
    const { level, ships, moves, hints } = board;
    const { name, aim, sky } = HARBOURS[level];
    document.body.dataset.sky = sky;
    $('board-name').textContent = name;
    $('level').textContent = `${level + 1}/${HARBOURS.length}`;
    $('moves').textContent = moves.length;
    $('aim').textContent = aim;
    $('hints').textContent = hints;
    $('time').textContent = clock(run ? run.ms : boardMs);
    const best = bests[level + 1];
    $('run').textContent = run ? plural(run.points, 'point') : best ? `Best: ${plural(best, 'move')}` : '';
    $('btn-undo').disabled = state === 'cleared' || !canTakeBack(board);
    $('btn-over').disabled = state === 'cleared' || !moves.length;
    $('btn-hint').disabled = state === 'cleared';

    for (const ship of ships) {
        const hull = hulls.get(ship.id);
        place(ship);
        hull.classList.toggle('picked', ship.id === picked && state !== 'cleared');
        hull.classList.toggle('leaving', ship.id === LEAD && state === 'cleared');
        hull.setAttribute('aria-label', describe(ship, roomFor(ships, ship)));
    }
    markSquares();
}

/** Marks where the picked ship can go, or only the square a hint points to. */
function markSquares() {
    const ship = state === 'cleared' ? undefined : shipOf(picked);
    const marked = new Set();
    if (ship) {
        const [back, on] = hint ? [Math.max(0, -hint.by), Math.max(0, hint.by)] : roomFor(board.ships, ship);
        const first = ship.across ? ship.c : ship.r;
        const indexOf = (i) => (ship.across ? ship.r * SIZE + i : i * SIZE + ship.c);
        if (hint) {
            marked.add(indexOf(back ? first - back : first + ship.len - 1 + on));
        } else {
            for (let n = 1; n <= back; n++) marked.add(indexOf(first - n));
            for (let n = 0; n < on; n++) marked.add(indexOf(first + ship.len + n));
        }
    }
    squares.forEach((square, i) => {
        square.classList.toggle('reach', marked.has(i));
        square.classList.toggle('hinted', hint !== null && marked.has(i));
    });
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function holdShip(event, id) {
    if (state !== 'playing' || drag || !event.isPrimary || event.button !== 0) return;
    pick(id);       // Safari does not focus a button that is clicked
    const ship = shipOf(id);
    drag = {
        id,
        pointer: event.pointerId,
        across: ship.across,
        from: ship.across ? event.clientX : event.clientY,
        square: $('water').clientWidth / SIZE,
        room: roomFor(board.ships, ship),
        by: null,       // how far it has come, in squares, once it has moved at all
    };
}

function dragShip(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const moved = (drag.across ? event.clientX : event.clientY) - drag.from;
    if (drag.by === null) {
        if (Math.abs(moved) < DRAG_START) return;
        hulls.get(drag.id).classList.add('dragged');
    }
    const [back, on] = drag.room;
    drag.by = Math.min(on, Math.max(-back, moved / drag.square));
    place(shipOf(drag.id), drag.by);
}

/** Lets go of a ship, which goes back unless it is then sailed. Returns the drag, or null. */
function letGo() {
    const held = drag;
    drag = null;
    if (held) {
        hulls.get(held.id).classList.remove('dragged');
        place(shipOf(held.id));
    }
    return held;
}

function dropShip(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { id, by } = letGo();
    if (by !== null) sail(id, Math.round(by));
}

document.addEventListener('pointermove', dragShip);
document.addEventListener('pointerup', dropShip);
document.addEventListener('pointercancel', (event) => { if (drag && event.pointerId === drag.pointer) letGo(); });
// Or a browser may take the end of a drag for a fling, and lose the next tap.
$('water').addEventListener('touchmove', (event) => { if (drag) event.preventDefault(); }, { passive: false });

const ARROWS = { ArrowLeft: [true, -1], ArrowRight: [true, 1], ArrowUp: [false, -1], ArrowDown: [false, 1] };

document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target === $('name-input')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (state === 'playing' && key in ARROWS) {
        event.preventDefault();
        steer(...ARROWS[key]);
    } else if (event.repeat) {
        if (key === 'Enter' || key === ' ') event.preventDefault();     // a held key presses a button once
    } else if (key === 'p' || key === 'Escape') {
        if (state === 'playing') pause();
        else resume();
    } else if (key === 'u') {
        undo();
    } else if (key === 'r') {
        restart();
    } else if (key === 'h') {
        askHint();
    }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    signScore();
});

const onClick = (id, action) => $(id).addEventListener('click', () => action());
onClick('btn-undo', undo);
onClick('btn-over', restart);
onClick('btn-hint', askHint);
onClick('btn-pause', pause);
onClick('btn-resume', resume);
onClick('btn-next', onNext);
onClick('btn-again', () => startPractice(board.level));
onClick('btn-journey', onJourney);
onClick('btn-end', askToEnd);
onClick('btn-finish', endJourney);
onClick('btn-harbours', showHarbours);
onClick('btn-scores', () => showScores());
onClick('btn-home', () => showHome());

setInterval(tick, TICK_MS);

layShips();     // a harbour to see behind the title
render();
showHome();
