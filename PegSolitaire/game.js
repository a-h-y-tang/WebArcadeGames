// Gideon's Few: state, screens, input and drawing. The rules are in rules.js,
// the hints in solver.js and saving in scores.js. The state lives on the global
// scope on purpose: the Playwright suite drives the game directly.

const CLEARED_PAUSE_MS = 900;   // time to see the last jar lit
const LEAVE_MS = 450;           // how long a jar takes to go home, as in style.css
const JUMP_MS = 240;
const TICK_MS = 200;
const LONGEST_TICK_MS = 1000;   // a computer that slept was not playing
const SEARCH_MS = 12;           // looking for a hint, between frames
const DRAG_START = 8;           // pixels a jar must move before it is a drag

const LAST_VERSE = { ref: 'Judges 7:7', verse: 'And the LORD said unto Gideon, By the three hundred men that lapped will I save you.' };

const $ = (id) => document.getElementById(id);

let state = 'title';            // title | playing | paused | cleared
let board = newBoard(BOARDS.length - 1);
let run = null;                 // the journey, or null in practice
let picked = -1;                // the hole of the jar picked up, or -1
let cursor = CENTRE;            // the hole the keyboard is on
let hint = null;                // the jump last pointed out, until the board changes
let plan = null;                // the solver's jumps from this position on this board, if known
let searchTimer = 0;            // not 0 while a hint is looked for
let drag = null;                // { hole, x, y, moved } while a jar is held
let afterDrag = false;          // the click that ends a drag is not a click
let clearedTimer = 0;
let boardMs = 0;                // time on this board, in practice and on a journey
let lastTick = 0;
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

/** Sets out a board and starts play. */
function playOn(next) {
    clearTimeout(clearedTimer);
    board = next;
    plan = null;
    boardMs = 0;
    cursor = CENTRE;
    state = 'playing';
    hidePanel();
    boardChanged();
    holes[cursor].focus({ preventScroll: true });
}

function startPractice(level) {
    run = null;
    playOn(newBoard(level));
}

function playJourney() {
    if (!run.board) run.board = newBoard(run.level);
    openBoard(run.level + 1);
    if (keepRun()) playOn(run.board);
}

/** Saves the journey. If another tab has moved it on, leaves it to that tab and returns false. */
function keepRun() {
    if (saveRun(run)) return true;
    run = null;
    stopSearch();
    showHome('This journey was carried on in another tab. ');
    return false;
}

const isStuck = () => !allJumps(board).length;

function prompt() {
    if (isStuck()) return 'No jumps left. Take some back.';
    return picked < 0 ? 'Pick a jar to jump.' : 'Now pick a glowing hole.';
}

/** After any jump, or one taken back: forgets what was true of the old position. */
function boardChanged() {
    stopSearch();
    picked = -1;
    hint = null;
    if (state === 'playing') {
        if (isStuck()) recordBest();
        say(prompt());
        if (run) keepRun();
    }
    render();
}

/** A click on a hole: picks up a jar, puts it down, or jumps. */
function pick(i) {
    if (state !== 'playing') return;
    cursor = i;
    if (!board.jars[i]) {
        if (picked >= 0 && !jump(picked, i)) say('That jar cannot reach that hole.');
    } else if (picked === i) {
        picked = -1;
        say(prompt());
    } else if (jumpsFrom(i).length) {
        picked = i;
        say(prompt());
    } else {
        say('That jar has nowhere to jump.');
    }
    render();
}

const jumpsFrom = (i) => allJumps(board).filter(({ from }) => from === i);

function jump(from, to, dropped = false) {
    const made = makeJump(board, from, to);
    if (!made) return false;
    board.paid = false;
    plan = plan && plan[0] === made ? plan.slice(1) : null;
    animate(made, dropped);
    if (jarsLeft(board) === 1) finishBoard();
    boardChanged();
    return true;
}

function undo() {
    if (state !== 'playing') return;
    const undone = takeBack(board);
    if (!undone) return;
    board.paid = false;
    if (plan) plan = [undone, ...plan];
    boardChanged();
}

/** Keeps this result if it is the best on this board. */
function recordBest() {
    bests = loadBests();    // another tab may have added to them
    const number = board.level + 1;
    const result = { left: jarsLeft(board), centre: jarsLeft(board) === 1 && board.jars[CENTRE] };
    if (!isBetter(result, bests[number])) return;
    bests[number] = result;
    store.set(BESTS_KEY, JSON.stringify(bests));
}

function finishBoard() {
    state = 'cleared';
    say('');
    recordBest();
    const number = board.level + 1;
    openBoard(Math.min(number + 1, BOARDS.length));
    let gained = 0;
    if (run) {      // saved now, in case the page is closed before the panel is up
        gained = boardPoints(board);
        Object.assign(run, { level: number, points: run.points + gained, board: null, over: number === BOARDS.length });
        if (!keepRun()) return;
    }
    clearedTimer = setTimeout(() => showCleared(gained), CLEARED_PAUSE_MS);
}

function openBoard(number) {
    progress = Math.max(progress, loadProgress(bests));
    if (number <= progress) return;
    progress = number;
    store.set(PROGRESS_KEY, String(progress));
}

function pause() {
    if (state !== 'playing') return;
    tick();
    dropJar();
    if (searchTimer) say(prompt());
    stopSearch();
    if (run && !keepRun()) return;
    state = 'paused';
    render();
    showPanel({
        title: 'Paused',
        sub: `${BOARDS[board.level].name}, ${plural(jarsLeft(board), 'jar')} standing`,
        verse: BOARDS[board.level],
        buttons: { 'btn-resume': 'Resume', 'btn-over': 'Start again', 'btn-home': 'Menu' },
    });
}

function resume() {
    if (state !== 'paused') return;
    state = 'playing';
    hidePanel();
    holes[cursor].focus({ preventScroll: true });
}

function restartBoard() {
    startOver(board);
    board.paid = false;
    plan = null;
    resume();
    boardChanged();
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
// Hints
// ---------------------------------------------------------------------------

function askHint() {
    if (state !== 'playing' || searchTimer) return;
    if (hint || plan) {
        pointOut();
        return;
    }
    say('Looking for a way through…');
    const searching = seek(board);
    const look = () => {
        const until = performance.now() + SEARCH_MS;
        let step;
        do step = searching.next(); while (!step.done && performance.now() < until);
        if (!step.done) {
            searchTimer = setTimeout(look);
            return;
        }
        searchTimer = 0;
        hintFound(step.value);
    };
    searchTimer = setTimeout(look);
}

function stopSearch() {
    clearTimeout(searchTimer);
    searchTimer = 0;
}

function hintFound({ back, way }) {
    if (way && back === 0) {
        plan = way;
        pointOut();
    } else if (way) {
        say(`No way from here. Take back ${plural(back, 'jump')}.`);
    } else {
        say(back ? 'No way from here. Take back a few.' : 'No way in sight yet. Try a jump first.');
    }
}

/** Picks up the jar to move next and marks its hole. Asking again is free. */
function pointOut() {
    if (!hint) {
        hint = plan[0];
        if (!board.paid) board.hints++;
        board.paid = true;
        if (run && !keepRun()) return;
    }
    picked = hint.from;
    say('This jar, into the glowing hole.');
    render();
    holes[hint.to].focus({ preventScroll: true });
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
        sub: 'The points you have will count. The rest of the boards will not be played.',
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
    const title = level === BOARDS.length ? 'The few are chosen!' : 'Journey ended';
    const line = `${plural(points, 'point')} from ${plural(level, 'board')} in ${clock(ms)}.`;
    if (rankOf(points, ms) < 0) {
        clearRun(run);
        const sub = points ? `${line} Not among the top five this time.` : 'No boards cleared, so no points to keep.';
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
}

function showHome(news = '') {
    state = 'title';
    const saved = loadRun();
    let sub = 'Jump one jar over another, and the one jumped over goes home. Leave a single jar standing, in the centre if you can.';
    if (saved && saved.over) sub = `A journey of ${plural(saved.points, 'point')} is waiting to be signed.`;
    else if (saved) sub = `Your journey is at board ${saved.level + 1} of ${BOARDS.length}, with ${plural(saved.points, 'point')}.`;
    showPanel({
        title: "Gideon's Few",
        sub: news + sub,
        verse: { ref: 'Judges 7:2', verse: 'And the LORD said unto Gideon, The people that are with thee are too many.' },
        buttons: {
            'btn-journey': !saved ? 'Begin the journey' : saved.over ? 'Sign your score' : 'Continue the journey',
            ...(saved && !saved.over ? { 'btn-end': 'End the journey' } : {}),
            'btn-boards': 'Boards',
            'btn-scores': 'High scores',
        },
    });
}

function showCleared(gained) {
    const { level, jars, back, hints } = board;
    const last = level + 1 === BOARDS.length;
    const help = [back ? `${plural(back, 'jump')} taken back` : '', hints ? plural(hints, 'hint') : ''].filter(Boolean).join(' and ');
    showPanel({
        title: run && last ? 'The few are chosen!' : 'One jar left!',
        sub: `${jars[CENTRE] ? 'And it stands in the centre.' : 'Next time, try to leave it in the centre.'}${help ? ` With ${help}.` : ''}`,
        points: run ? `+${plural(gained, 'point')} · ${run.points.toLocaleString('en')} in all` : '',
        verse: last ? LAST_VERSE : BOARDS[level],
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
    else playJourney();
}

function showBoards() {
    state = 'title';
    bests = loadBests();
    progress = Math.max(progress, loadProgress(bests));
    showPanel({
        title: 'Boards',
        sub: 'Practise any board you have reached. Only journeys earn points.',
        boards: true,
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

const describe = ({ left, centre }) => (centre ? 'centre' : left === 1 ? 'one left' : `${left} left`);

function renderBoards(shown) {
    $('level-select').hidden = !shown;
    $('level-select').replaceChildren(...(shown ? BOARDS : []).map(({ name }, level) => {
        const number = level + 1;
        const best = bests[number];
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = number > progress;
        const jars = `${JAR_COUNTS[level]} jars`;
        const note = document.createElement('small');
        note.textContent = best ? describe(best) : jars;
        button.append(String(number), note);
        button.setAttribute('aria-label', `${number}, ${name}, ${jars}${best ? `, best: ${describe(best)}` : ''}`);
        button.classList.toggle('done', Boolean(best) && best.left === 1);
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

const picture = (name) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', name);
    svg.setAttribute('viewBox', '0 0 60 60');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${name}`);
    svg.append(use);
    return svg;
};

const holes = HOLES.map(([r, c], i) => {
    const hole = document.createElement('button');
    hole.type = 'button';
    hole.className = 'hole';
    hole.dataset.at = `${r},${c}`;
    hole.style.gridArea = `${r + 1} / ${c + 1}`;
    hole.append(picture('jar'), picture('flame'));
    hole.addEventListener('click', () => { if (!afterDrag) pick(i); });
    hole.addEventListener('focus', () => setCursor(i));
    hole.addEventListener('pointerdown', (event) => holdJar(event, i));
    return hole;
});
$('board').append(...holes);

function render() {
    const { level, jars, jumps, back, hints } = board;
    document.body.dataset.sky = BOARDS[level].sky;
    $('board-name').textContent = BOARDS[level].name;
    $('level').textContent = `${level + 1}/${BOARDS.length}`;
    $('jars').textContent = jarsLeft(board);
    $('back').textContent = back;
    $('hints').textContent = hints;
    $('time').textContent = clock(run ? run.ms : boardMs);
    const best = bests[level + 1];
    $('run').textContent = run ? plural(run.points, 'point') : best ? `Best: ${describe(best)}` : '';
    $('btn-undo').disabled = !jumps.length || state === 'cleared';
    $('btn-undo').classList.toggle('primary', state === 'playing' && isStuck());

    const hinting = hint !== null && picked === hint.from;
    const targets = new Set(hinting ? [hint.to] : picked < 0 ? [] : jumpsFrom(picked).map(({ to }) => to));
    holes.forEach((hole, i) => {
        const [r, c] = HOLES[i];
        hole.classList.toggle('full', jars[i]);
        hole.classList.toggle('picked', i === picked);
        hole.classList.toggle('target', targets.has(i));
        hole.classList.toggle('hinted', hinting && i === hint.to);
        hole.classList.toggle('lit', state === 'cleared' && jars[i]);
        const what = [jars[i] ? 'jar' : 'empty', i === picked ? 'picked' : '', targets.has(i) ? 'can jump here' : ''].filter(Boolean).join(', ');
        hole.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}, ${what}`);
        hole.tabIndex = i === cursor ? 0 : -1;
    });
}

/** The jar hops across, unless a hand carried it, and the other goes home. */
function animate({ from, over, to }, dropped) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const leaving = picture('jar');
    leaving.classList.add('leaving');
    holes[over].append(leaving);
    setTimeout(() => leaving.remove(), LEAVE_MS);
    if (dropped) return;
    const x = holes[from].offsetLeft - holes[to].offsetLeft;
    const y = holes[from].offsetTop - holes[to].offsetTop;
    const lift = holes[to].offsetHeight * 0.45;
    holes[to].style.zIndex = 2;
    holes[to].querySelector('.jar').animate([
        { transform: `translate(${x}px, ${y}px)` },
        { transform: `translate(${x / 2}px, ${y / 2 - lift}px) scale(1.15)` },
        { transform: 'none' },
    ], { duration: JUMP_MS, easing: 'ease-in-out' }).onfinish = () => { holes[to].style.zIndex = ''; };
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function setCursor(i) {
    holes[cursor].tabIndex = -1;
    cursor = i;
    holes[cursor].tabIndex = 0;
}

function moveCursor(dr, dc) {
    const [r, c] = HOLES[cursor];
    const next = holeAt(r + dr, c + dc);
    holes[next < 0 ? cursor : next].focus({ preventScroll: true });
}

// A jar can be carried as well as picked. The hole keeps still and only the
// picture of the jar follows, so the hole under the pointer can still be found.

function holdJar(event, i) {
    if (state !== 'playing' || !event.isPrimary || event.button !== 0 || !jumpsFrom(i).length) return;
    drag = { hole: i, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
}

function carryJar(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const [x, y] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.moved) {
        if (Math.hypot(x, y) < DRAG_START) return;
        drag.moved = true;
        if (picked !== drag.hole) pick(drag.hole);
        holes[drag.hole].classList.add('dragged');
    }
    holes[drag.hole].querySelector('.jar').style.transform = `translate(${x}px, ${y}px) scale(1.12)`;
}

/** Lets go of a jar. Returns the hole it came from, or -1 if none was carried. */
function dropJar() {
    if (!drag) return -1;
    const { hole, moved } = drag;
    drag = null;
    holes[hole].classList.remove('dragged');
    holes[hole].querySelector('.jar').style.transform = '';
    return moved ? hole : -1;
}

function releaseJar(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const from = dropJar();
    if (from < 0) return;
    afterDrag = true;
    setTimeout(() => { afterDrag = false; });
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const to = holes.indexOf(under && under.closest('.hole'));
    if (to >= 0 && to !== from) jump(from, to, true);
}

document.addEventListener('pointermove', carryJar);
document.addEventListener('pointerup', releaseJar);
document.addEventListener('pointercancel', (event) => { if (drag && event.pointerId === drag.id) dropJar(); });
// Or a browser may take the end of a drag for a fling, and lose the next tap.
$('board').addEventListener('touchmove', (event) => { if (drag && drag.moved) event.preventDefault(); }, { passive: false });

const ARROWS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target === $('name-input')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (state === 'playing' && key in ARROWS) {
        event.preventDefault();
        moveCursor(...ARROWS[key]);
    } else if (event.repeat) {
        if (key === 'Enter' || key === ' ') event.preventDefault();     // a held key presses a button once
    } else if (key === 'p' || key === 'Escape') {
        if (state === 'playing') pause();
        else resume();
    } else if (key === 'u') {
        undo();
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
onClick('btn-hint', askHint);
onClick('btn-pause', pause);
onClick('btn-resume', resume);
onClick('btn-over', restartBoard);
onClick('btn-next', onNext);
onClick('btn-again', () => startPractice(board.level));
onClick('btn-journey', onJourney);
onClick('btn-end', askToEnd);
onClick('btn-finish', endJourney);
onClick('btn-boards', showBoards);
onClick('btn-scores', () => showScores());
onClick('btn-home', () => showHome());

setInterval(tick, TICK_MS);

render();       // a board to see behind the title
showHome();
