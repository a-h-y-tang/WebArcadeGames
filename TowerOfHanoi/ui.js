// Stone upon Stone: the page around the board. Buttons, keys and pointer come
// in here; the numbers, the messages and the menu go out.

const $ = (id) => document.getElementById(id);
const els = Object.fromEntries([
    'stage', 'score', 'course', 'course-label', 'moves', 'best', 'status', 'choice',
    'overlay', 'overlay-title', 'overlay-sub', 'overlay-verse', 'overlay-help',
    'name-form', 'name-input', 'scores', 'picker', 'pick-name',
    'btn-undo', 'btn-hint', 'btn-restart', 'btn-solve', 'btn-menu',
    'btn-start', 'btn-continue', 'btn-practice', 'btn-scores', 'btn-finish', 'btn-home', 'btn-prev', 'btn-next',
].map((id) => [id, $(id)]));

const TITLE = 'Stone upon Stone';
const SOON_MS = 650;
let picked = 0; // the course a new journey starts on
let practiceStones = 4;
let soon = 0;

// --- Board and numbers ----------------------------------------------------

function say(text) { els.status.textContent = text; }

function refresh() {
    const practice = mode === 'practice';
    const best = practice ? loadBest()[course.stones] : (loadScores()[0] || {}).score;
    els.score.textContent = practice ? '–' : total;
    els['course-label'].textContent = practice ? 'Stones' : 'Course';
    els.course.textContent = practice ? course.stones : `${courseIndex + 1}/${COURSES.length}`;
    els.moves.textContent = par ? `${moves} / ${par}` : '–';
    els.best.textContent = best || '–';
    els.choice.hidden = !practice;
    for (const b of els.choice.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.value) === course.stones));
    els['btn-solve'].hidden = !practice;
    els['btn-undo'].disabled = state !== 'playing' || !log.length;
    els['btn-hint'].disabled = state !== 'playing';
    canvas.setAttribute('aria-label', pegs.map((s, i) => `${placeName(i)}: ${s.length ? s.join(', ') : 'empty'}.`).join(' '));
    requestDraw();
}

// --- Menu and other screens -----------------------------------------------

function hideOverlay() {
    clearTimeout(soon);
    // The browser lets go of a hidden button a moment later; until then Space
    // would press it again and start the journey over.
    if (els.overlay.contains(document.activeElement)) document.activeElement.blur();
    els.overlay.hidden = true;
    els.stage.inert = false;
}

/** Lets the last stone settle before the screen covers it. */
function showSoon(screen, detail) {
    clearTimeout(soon);
    soon = setTimeout(() => show(screen, detail), calm.matches ? 0 : SOON_MS);
}

/** Each screen fills in the parts it uses; show() has hidden all of them first. */
const SCREENS = {
    menu() {
        state = 'menu';
        const save = loadSave();
        const reached = loadReached();
        els['overlay-sub'].textContent = 'Carry the stones to the Temple, one at a time. A larger stone never rests on a smaller one.';
        verse('…a stone was laid upon a stone in the temple of the LORD.', 'Haggai 2:15');
        if (save) {
            button('btn-continue', save.finished ? 'Sign your score' : `Continue course ${save.course + 1}`);
            help('A new journey replaces the one you left.');
        }
        button('btn-start', save ? 'New journey' : 'Start journey');
        els['btn-start'].classList.toggle('primary', !save);
        button('btn-practice', 'Practice');
        button('btn-scores', 'High scores');
        picked = Math.min(reached - 1, picked);
        els.picker.hidden = reached < 2;
        showPicked();
    },
    scores() {
        els['overlay-title'].textContent = 'High scores';
        if (!listScores()) els['overlay-sub'].textContent = 'No scores yet. The first journey you finish goes here.';
        button('btn-home', 'Back');
    },
    paused() {
        els['overlay-title'].textContent = 'Paused';
        const journey = mode === 'journey';
        els['overlay-sub'].textContent = journey
            ? `Course ${courseIndex + 1}: ${course.name}. Your journey is saved.`
            : `Practice with ${course.stones} stones.`;
        if (journey) verse(course.verse, course.ref);
        button('btn-start', 'Resume');
        if (journey && total) {
            button('btn-finish', 'Finish now');
            help(`Finish now ends the journey with ${total} points.`);
        }
        button('btn-home', 'Menu');
    },
    between({ points, perfect }) {
        const next = COURSES[courseIndex + 1];
        els['overlay-title'].textContent = `${course.name} finished`;
        els['overlay-sub'].textContent = `${perfect ? 'The fewest moves there are' : `${moves} moves, against ${par}`}: ${points} points. Score ${total}.`;
        verse(next.verse, next.ref);
        help(`Next: course ${courseIndex + 2}, ${next.name}`);
        button('btn-start', 'Next course');
        button('btn-finish', 'Finish now');
        button('btn-home', 'Menu');
    },
    finished() {
        const all = courseIndex === COURSES.length - 1 && isBuilt();
        els['overlay-title'].textContent = all ? 'The house is finished' : 'Journey finished';
        els['overlay-sub'].textContent = `Your score: ${total}`;
        if (all) verse('And this house was finished on the third day of the month Adar.', 'Ezra 6:15');
        const place = rankOf(total);
        els['name-form'].hidden = place < 0;
        if (place < 0) {
            listScores();
            button('btn-start', 'Play again');
        } else {
            els['name-input'].value = store.get(NAME_KEY) || '';
        }
        button('btn-home', 'Menu');
    },
};

let shown = ''; // the screen showing, or last shown

function show(name, detail) {
    clearTimeout(soon);
    shown = name;
    for (const id of ['name-form', 'scores', 'picker', 'overlay-verse', 'overlay-help']) els[id].hidden = true;
    for (const b of els.overlay.querySelectorAll('.actions button')) b.hidden = true;
    els['btn-start'].classList.add('primary');
    els['overlay-title'].textContent = TITLE;
    els['overlay-sub'].textContent = '';
    SCREENS[name](detail);
    els.overlay.hidden = false;
    els.overlay.scrollTop = 0;
    els.stage.inert = true; // nothing behind the screen can be reached
    focusFirst();
    refresh();
}

/** Keyboard players land on the main button; phones are spared the pop-up keyboard. */
function focusFirst() {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const first = els['name-form'].hidden
        ? els.overlay.querySelector('.actions .primary:not([hidden])') || els['btn-home']
        : els['name-input'];
    first.focus({ preventScroll: true });
}

function button(id, text) {
    els[id].textContent = text;
    els[id].hidden = false;
}

function help(text) {
    els['overlay-help'].textContent = text;
    els['overlay-help'].hidden = false;
}

function verse(text, ref) {
    els['overlay-verse'].textContent = `“${text}” ${ref}`;
    els['overlay-verse'].hidden = false;
}

function showPicked() {
    els['pick-name'].textContent = `${picked + 1}. ${COURSES[picked].name}`;
    els['btn-prev'].disabled = picked === 0;
    els['btn-next'].disabled = picked >= loadReached() - 1;
}

/** Fills the table, marking the row just signed. Returns how many there are. */
function listScores(mark = -1) {
    const list = loadScores();
    els.scores.hidden = !list.length;
    els.scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        if (i === mark) row.className = 'mark';
        for (const value of [i + 1, s.name, s.score, s.course]) row.insertCell().textContent = value;
        return row;
    }));
    return list.length;
}

// --- Buttons --------------------------------------------------------------

function onStart() {
    if (shown === 'paused') resume();
    else if (shown === 'between') startCourse(courseIndex + 1);
    else startJourney(shown === 'menu' ? picked : 0);
}

function toPractice(stones) {
    practiceStones = stones;
    startPractice(stones);
}

function pick(step) {
    picked += step;
    showPicked();
}

for (const [id, action] of Object.entries({
    'btn-undo': undo,
    'btn-hint': askHint,
    'btn-restart': askRestart,
    'btn-solve': solve,
    'btn-menu': pause,
    'btn-start': onStart,
    'btn-continue': continueJourney,
    'btn-practice': () => toPractice(practiceStones),
    'btn-scores': () => show('scores'),
    'btn-finish': finishJourney,
    'btn-home': () => show('menu'),
    'btn-prev': () => pick(-1),
    'btn-next': () => pick(1),
})) els[id].addEventListener('click', action);

for (let n = MIN_STONES; n <= MAX_STONES; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `stones-${n}`;
    b.value = n;
    b.textContent = n;
    b.setAttribute('aria-label', `${n} stones`);
    b.addEventListener('click', () => toPractice(n));
    els.choice.append(b);
}

els['name-form'].addEventListener('submit', (e) => {
    e.preventDefault();
    if (els['name-form'].hidden) return;
    const rank = signScore(els['name-input'].value);
    els['name-form'].hidden = true;
    listScores(rank);
    button('btn-start', 'Play again');
    focusFirst();
    refresh();
});

// --- Keys -----------------------------------------------------------------

function moveCursor(step) {
    const from = cursor === null ? (step > 0 ? -1 : pegs.length) : cursor;
    cursor = Math.max(0, Math.min(pegs.length - 1, from + step));
    requestDraw();
}

const KEYS = {
    ArrowLeft: () => moveCursor(-1),
    ArrowRight: () => moveCursor(1),
    ' ': () => choose(cursor === null ? 0 : cursor),
    Enter: () => choose(cursor === null ? 0 : cursor),
    u: undo,
    h: askHint,
    r: askRestart,
    p: pause,
    Escape: pause,
};

function choose(i) {
    if (i >= pegs.length) return;
    cursor = i;
    handlePegClick(i);
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input')) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (state === 'paused' && (key === 'p' || key === 'Escape')) {
        if (!e.repeat) resume();
        return;
    }
    if (state !== 'playing' && state !== 'done') return;
    // Space and Enter belong to a button that has the focus.
    if ((key === ' ' || key === 'Enter') && e.target.closest('button')) return;
    const action = /^[1-4]$/.test(key) ? () => choose(Number(key) - 1) : KEYS[key];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat || key.startsWith('Arrow')) action();
});

// --- Pointer --------------------------------------------------------------

// Tap to lift and tap to set down, or drag the stone across. `press` is the
// pointer that lifted the stone.
let press = null;
const DRAG_FROM = 10; // pixels before a press counts as a drag

function pointOn(e) {
    const box = canvas.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * view.w;
    const y = ((e.clientY - box.top) / box.height) * view.h;
    const inside = x >= 0 && x < view.w && y >= 0 && y < view.h;
    return { x, y, place: inside ? Math.floor(x / columnWidth()) : null };
}

canvas.addEventListener('pointerdown', (e) => {
    if (press || !e.isPrimary || e.button !== 0) return;
    const at = pointOn(e);
    if (at.place === null) return;
    const was = selected;
    cursor = null;
    handlePegClick(at.place);
    if (selected === null || selected === was) return;
    press = { id: e.pointerId, at, moved: false };
    canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id || selected === null) return;
    const at = pointOn(e);
    press.moved = press.moved || Math.hypot(at.x - press.at.x, at.y - press.at.y) > DRAG_FROM;
    if (!press.moved) return;
    drag = { x: at.x, y: at.y };
    requestDraw();
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { moved } = press;
    const from = drag;
    const { place } = pointOn(e);
    release();
    if (!moved || selected === null) return; // a tap: the stone stays lifted
    if (place === null || place === selected) putBack();
    else if (!moveStone(selected, place, from)) {
        const why = refusal(selected, place);
        putBack();
        say(why);
    }
});

canvas.addEventListener('pointercancel', (e) => {
    if (!press || e.pointerId !== press.id) return;
    release();
    if (selected !== null) putBack();
});

function release() {
    press = null;
    drag = null;
    requestDraw();
}

// --------------------------------------------------------------------------

new ResizeObserver(fitBoard).observe(canvas.parentElement);
fitBoard();
show('menu');
