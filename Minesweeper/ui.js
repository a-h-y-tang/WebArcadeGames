// Wheat and Tares: the words around the field, the menus, input and fitting
// the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const hasMouse = () => !document.documentElement.classList.contains('tc-touch');
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const clockText = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs) % 60).padStart(2, '0')}`;

let cursor = -1;       // the square the arrow keys are on, or -1 when they are not in use
let lastSquare = -1;   // where the arrow keys start from
let marking = false;   // whether a click or tap marks instead of gathering
let notice = '';       // why nothing happened, until the next thing does

// ---------------------------------------------------------------------------
// Around the field
// ---------------------------------------------------------------------------
function tipText() {
    const { plot, hint, state } = game;
    if (state === 'over') return isCleared(plot) ? 'All the wheat is gathered in.' : 'That was a tare, and the wheat came up with it.';
    if (state !== 'playing') return '';
    if (notice) return notice;
    if (hint) return hintText(plot, hint);
    if (marking) return `Marking: ${hasMouse() ? 'click' : 'tap'} the squares you think are tares.`;
    if (!plot.tare) return `${plot.tares} tares in ${plot.open.length} squares. Choose any square to begin.`;
    return 'Each number counts the tares in the squares around it.';
}

function hintText(plot, { square, why, none }) {
    if (none) return 'Nothing can be proved from here. You will have to choose.';
    if (square === null) return 'The first square, and those around it, are always wheat. Choose any.';
    if (plot.mark[square]) return 'The ringed square is wheat. Take its mark off.';
    if (!why.length) return 'The ringed square is wheat. Count the tares that are left.';
    return `The ringed square is wheat. The blue ${why.length === 1 ? 'number shows' : 'numbers show'} why.`;
}

function render() {
    const { plot, state } = game;
    // Once a field is over the journey has moved on; show the one just played.
    const shown = { field: pick, score: 0, tries: TRIES, ...journey, ...result };
    byId('left').textContent = marksLeft(plot);
    byId('field').textContent = `${shown.field}/${FIELDS.length}`;
    byId('score').textContent = shown.score;
    byId('tries').textContent = shown.tries;
    const { name, ref } = FIELDS[shown.field - 1];
    byId('field-name').textContent = `${name} · ${ref}`;
    byId('tip').textContent = tipText();
    byId('btn-mark').setAttribute('aria-pressed', marking);
    byId('btn-mark').disabled = byId('btn-hint').disabled = state !== 'playing';
    showTime();
    draw();
}

function showTime() {
    byId('time').textContent = clockText(result && result.secs !== undefined ? result.secs : elapsed());
}
setInterval(showTime, 250);

function say(text) {
    byId('live').textContent = text;
}

function describe(i) {
    const { plot } = game;
    const { col, row } = placeOf(i);
    const what = plot.mark[i] ? 'marked' : !plot.open[i] ? 'covered'
        : plot.tare[i] ? 'a tare' : plot.near[i] ? `${plural(plot.near[i], 'tare')} near` : 'clear';
    return `Row ${row + 1}, column ${col + 1}: ${what}.`;
}

/** Shows the journey's field, with nothing over it. */
function showField() {
    cursor = lastSquare = -1;
    notice = '';
    hideOverlay();
    fitField();
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------
const LARGEST_CELL = 48;

/**
 * Finds the largest squares that fit, trying the words below the field and beside
 * it, and the field upright and on its side.
 */
function fitField() {
    const pad = getComputedStyle(document.body);
    // Not innerWidth and innerHeight: a phone stretches those to hold whatever is too wide,
    // as the old layout is just after the phone is turned.
    const page = document.documentElement;
    const width = page.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const height = page.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    const column = Math.round(Math.max(180, Math.min(236, page.clientWidth * 0.3)));
    const { w, h } = game.plot;

    canvas.style.display = 'none';
    wrap.classList.remove('side');
    wrap.style.setProperty('--view', `${Math.min(width, 460)}px`);
    const words = wrap.offsetHeight; // everything but the field
    canvas.style.display = '';

    let best = null;
    for (const side of [false, true]) {
        const [roomW, roomH] = side ? [width - column - 14, height] : [width, height - words];
        for (const turned of [false, true]) {
            const [cols, rows] = turned ? [h, w] : [w, h];
            const cell = Math.max(16, Math.min(LARGEST_CELL, Math.floor(Math.min(roomW / cols, roomH / rows))));
            if (!best || cell > best.cell) best = { side, turned, cell, wide: cols * cell };
        }
    }
    view.cell = best.cell;
    view.turned = best.turned;
    wrap.classList.toggle('side', best.side);
    wrap.style.setProperty('--column', `${column}px`);
    wrap.style.setProperty('--view', `${best.side ? best.wide : Math.max(best.wide, Math.min(width, 460))}px`);
    sizeCanvas();
    render();
}
window.addEventListener('resize', fitField);
window.addEventListener('load', fitField); // the touch layer has hidden the keys by now

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------
let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help'
let pick = 1;          // the field chosen on the menu
let signing = false;   // a top five score is waiting for a name

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'Tares, a weed that looks like wheat, are hidden in the field. Gather every square of wheat without '
            + 'rooting up a tare. A number tells how many tares are in the eight squares around it. '
            + `${hasMouse() ? 'Click a square to gather it. Right-click to mark a tare, or press Mark and then click. Click a number whose tares are all marked to gather the rest around it.'
                : 'Tap a square to gather it. Touch and hold to mark a tare, or turn on Mark and then tap. Tap a number whose tares are all marked to gather the rest around it.'} `
            + 'The first square is always wheat, and you never have to guess. You have three tries for the whole journey. '
            + 'Quick work earns more; each hint costs 25 points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Wheat and Tares', quote(FIELDS[FIELDS.length - 1]), 'Gather the wheat. Mark the tares.',
        journey ? `Continue field ${journey.field}` : 'Begin'];
}

function resultText() {
    const { kind, field, secs, points, before, score, tries } = result;
    const { name } = FIELDS[field - 1];
    const time = `Gathered in ${clockText(secs || 0)}${before === null ? '' : secs < before ? ', your best yet' : `. Your best is ${clockText(before || 0)}`}.`;
    if (kind === 'finished') {
        return ['All twelve fields', quote(FIELDS[field - 1]),
            `${time} ${points} points, and ${TRY_BONUS * tries} for ${plural(tries, 'try', 'tries')} left. Your score is ${score}.`, 'New journey'];
    }
    if (kind === 'won') return [name, quote(FIELDS[field - 1]), `${time} ${points} points.`, `On to field ${field + 1}`];
    if (kind === 'lost') {
        return ['You rooted up a tare', '“Lest while ye gather up the tares, ye root up also the wheat with them.” Matthew 13:29',
            `The field is sown afresh. ${plural(tries, 'try', 'tries')} left.`, 'Try again'];
    }
    return ['The journey ends', '', `You reached field ${field}, ${name}. Your score is ${score}.`, `Begin at field ${field}`];
}

const isEnd = () => result.kind === 'ended' || result.kind === 'finished';

function showScreen(name) {
    clearTimeout(resultTimer);
    stopClock();
    dropPress(); // or letting go would gather a square behind the menu
    screen = name;
    const [title, verse, text, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-verse').textContent = verse;
    byId('overlay-text').textContent = text;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    for (const id of ['btn-scores', 'btn-help']) byId(id).hidden = !menu;
    byId('btn-end').hidden = !menu || !journey;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && isEnd();
    signing = ended && rankOf(result.score) >= 0;
    if (ended && !signing) signScore(null); // not a top score: only clears the save
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    wrap.classList.toggle('paused', game.state === 'playing');
    render();
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the name would throw the keyboard over the result.
    (signing && hasMouse() ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    overlay.hidden = true;
    wrap.inert = false;
    wrap.classList.remove('paused');
    if (document.activeElement) document.activeElement.blur(); // keys go to the field
}

function showPick() {
    const best = loadBest(pick);
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
    byId('pick-best').textContent = best === null ? '' : `best ${clockText(best)}`;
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
        for (const text of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = text;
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
    if (game.state === 'over' && overlay.hidden) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result' && !journey) pick = Math.min(result.field, loadReached());
    showScreen('menu');
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && isEnd()) newJourney(result.kind === 'finished' ? 1 : result.field);
    else if (!journey) newJourney(pick);
    else playField(game.state === 'playing' ? game.plot : null);
}

const step = (by) => {
    pick = Math.max(1, Math.min(loadReached(), pick + by));
    showPick();
};

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endJourney);
byId('btn-prev').addEventListener('click', () => step(-1));
byId('btn-next').addEventListener('click', () => step(1));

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
function tryGather(i) {
    const { plot } = game;
    notice = '';
    const count = act(i);
    if (!count && plot.mark[i]) notice = 'That square is marked. Take the mark off to gather it.';
    else if (!count && plot.open[i] && restOf(plot, i).length) {
        notice = `Mark ${plot.near[i] === 1 ? 'its tare' : `its ${plot.near[i]} tares`}, then choose it again to gather the rest.`;
    }
    render();
    say(notice || `${describe(i)} ${plural(count, 'square')} gathered.`);
}

function tryMark(i) {
    notice = '';
    if (toggleMark(i)) say(`${describe(i)} ${plural(marksLeft(game.plot), 'tare')} left.`);
    else tryGather(i); // an open number does the same however it is chosen
}

const choose = (i, mark) => (mark ? tryMark : tryGather)(i);

function askHint() {
    notice = '';
    showHint();
    render();
    if (game.hint) say(`${tipText()} ${game.hint.square === null ? '' : describe(game.hint.square)}`);
}

function setMarking(on) {
    marking = on;
    notice = '';
    render();
}

byId('btn-menu').addEventListener('click', showMenu);
byId('btn-hint').addEventListener('click', askHint);
byId('btn-mark').addEventListener('click', () => setMarking(!marking));
// After a click, keys go back to the field; after Tab and Enter the button keeps the focus.
document.querySelector('.tools').addEventListener('click', (e) => { if (e.detail) e.target.blur(); });

// A press counts when it is let go on the square where it began. Holding a finger
// still does what a tap would not: it marks, or gathers while Mark is on.
const HOLD_MS = 400;
const SLIP = 10;
let press = null;      // { id, square, x, y, timer }

function squareUnder(e) {
    const box = canvas.getBoundingClientRect();
    return squareIn(Math.floor((e.clientX - box.left) / view.cell), Math.floor((e.clientY - box.top) / view.cell));
}

function dropPress() {
    if (press) clearTimeout(press.timer);
    press = null;
}

canvas.addEventListener('pointerdown', (e) => {
    const busy = Boolean(press);
    dropPress();
    if (busy && !e.isPrimary) return; // a second finger: not a tap
    const square = squareUnder(e);
    if (game.state !== 'playing' || square < 0) return;
    cursor = -1;
    lastSquare = square;
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { // Ctrl and click is a right click on a Mac
        tryMark(square);
        return;
    }
    if (e.button !== 0) return;
    press = { id: e.pointerId, square, x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse') return;
    press.timer = setTimeout(() => {
        press = null;
        if (navigator.vibrate) navigator.vibrate(15);
        choose(square, !marking);
    }, HOLD_MS);
});

canvas.addEventListener('pointermove', (e) => {
    if (press && press.id === e.pointerId && e.pointerType !== 'mouse'
        && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLIP) dropPress();
});

window.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return;
    const { square } = press;
    dropPress();
    if (squareUnder(e) === square) choose(square, marking);
});
window.addEventListener('pointercancel', dropPress);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// A finished field goes to its result when it is clicked again. This waits for the
// whole click, or the end of a tap would land on the button that has just appeared.
canvas.addEventListener('click', (e) => {
    if (game.state === 'over' && e.timeStamp - overSince > 400) showScreen('result');
});

const ARROWS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};

function moveCursor([dc, dr]) {
    if (cursor < 0) {
        const { cols, rows } = shape();
        cursor = lastSquare >= 0 ? lastSquare : squareIn(Math.floor(cols / 2), Math.floor(rows / 2));
    } else {
        const { col, row } = placeOf(cursor);
        const next = squareIn(col + dc, row + dr);
        if (next >= 0) cursor = next;
    }
    draw();
    say(describe(cursor));
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const chooses = key === 'Enter' || key === ' ';
    if (e.repeat && chooses && e.target !== nameInput) { // a key still held must not answer the next screen
        e.preventDefault();
        return;
    }
    if (!overlay.hidden) {
        if (key !== 'Escape') return;
        if (screen !== 'menu') showMenu();
        else if (journey) proceed();
        return;
    }
    if (chooses && e.target.closest('button')) return; // the button does it
    if (key === 'm' || key === 'Escape') showMenu();
    else if (game.state === 'over') { if (chooses && e.timeStamp - overSince > 400) showScreen('result'); }
    else if (ARROWS[key]) moveCursor(ARROWS[key]);
    else if (key === 'h') askHint();
    else if (chooses || key === 'f') {
        if (cursor < 0) moveCursor([0, 0]);
        else choose(cursor, key === 'f' || marking);
    } else return;
    e.preventDefault();
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        stopClock();
        if (game.state === 'playing') save();
    } else if (overlay.hidden) startClock();
});
window.addEventListener('pagehide', () => { if (game.state === 'playing') save(); });

// ---------------------------------------------------------------------------
restoreJourney();
if (!journey) game.plot = newPlot(FIELDS[pick - 1]);
fitField();
showScreen(result ? 'result' : 'menu');
