// Untangle: the net on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const board = byId('board');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnAgain = byId('btn-again');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;         // the net chosen on the menu
let signing = false;  // a top five score is waiting for a name
let myPlace = -1;     // where that score is in the list

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;
const listOf = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const hintText = () => `Move the marked dot to the ring${advice.isLast ? ', and nothing will cross' : ''}.`;

function clockText(time) {
    const seconds = Math.floor(time / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// The net
// ---------------------------------------------------------------------------

let laid = null;    // the net the shapes were made for
let strands = [];   // a line for each line
let knots = [];     // a group for each dot
let cursor = 0;     // the dot Tab stops at
let held = null;    // { dot, from, pointer, dx, dy }: the dot in hand, where it was, and what holds it (null for the keyboard)

function shape(name, attributes, ...inside) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    el.append(...inside);
    return el;
}

const guide = shape('path', { id: 'guide' });
const ring = shape('circle', { id: 'ring', r: 20 });

function makeShapes() {
    laid = net;
    cursor = 0;
    strands = net.lines.map(() => shape('line', {}));
    knots = net.start.map((_, i) => shape('g', { 'data-dot': i, role: 'button' }, shape('circle', {})));
    board.replaceChildren(...strands, guide, ring, ...knots);
    sizeDots();
}

/** Keeps the dots at least 16 pixels across on a small screen. */
function sizeDots() {
    const width = board.getBoundingClientRect().width || SIZE;
    for (const knot of knots) knot.firstChild.setAttribute('r', Math.max(11, 8 * SIZE / width).toFixed(1));
}
new ResizeObserver(sizeDots).observe(board);

/** Draws the net as it is now, with the dot in hand wherever it has got to. */
function showNet() {
    if (laid !== net) makeShapes();
    const { count, each } = crossings();
    byId('crossings').textContent = count;
    board.classList.toggle('clear', !count);
    net.lines.forEach(([a, b], i) => {
        const el = strands[i];
        el.setAttribute('x1', dots[a].x);
        el.setAttribute('y1', dots[a].y);
        el.setAttribute('x2', dots[b].x);
        el.setAttribute('y2', dots[b].y);
        el.classList.toggle('crossed', each[i] > 0);
        el.classList.toggle('mine', Boolean(held) && (a === held.dot || b === held.dot));
    });
    knots.forEach((el, i) => {
        el.setAttribute('transform', `translate(${dots[i].x} ${dots[i].y})`);
        el.setAttribute('class', 'dot');
        el.classList.toggle('held', Boolean(held) && held.dot === i);
        el.classList.toggle('hinted', Boolean(advice) && advice.dot === i);
        el.setAttribute('tabindex', i === cursor ? 0 : -1);
        el.setAttribute('aria-pressed', Boolean(held) && held.dot === i);
        const mine = net.lines.map((line, k) => [line, each[k]]).filter(([line]) => line.includes(i));
        const ends = mine.map(([[a, b]]) => a + b - i + 1);
        el.setAttribute('aria-label', `Dot ${i + 1}, joined to ${listOf(ends)}, ${plural(mine.reduce((sum, [, n]) => sum + n, 0), 'crossing')}`);
    });
    ring.toggleAttribute('hidden', !advice);
    guide.toggleAttribute('hidden', !advice);
    if (!advice) return;
    ring.setAttribute('cx', advice.x);
    ring.setAttribute('cy', advice.y);
    guide.setAttribute('d', `M${dots[advice.dot].x} ${dots[advice.dot].y}L${advice.x} ${advice.y}`);
}

const showTime = () => { byId('time').textContent = clockText(playTime()); };

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('number').textContent = `${game.number}/${NETS.length}`;
    byId('moves').textContent = game.moves.length;
    const done = loadNets()[game.number - 1];
    byId('best').textContent = done ? done.moves : '—';
    showTime();
    byId('net-name').textContent = NETS[game.number - 1].name;
    // Written only when it changes, or a screen reader would say it again.
    const status = byId('status');
    const text = message || 'Move the dots until no two lines cross.';
    if (status.textContent !== text) status.textContent = text;
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !canUndo());
    byId('btn-restart').setAttribute('aria-disabled', !game.moves.length);
    showNet();
}

// ---------------------------------------------------------------------------
// Taking hold of a dot
// ---------------------------------------------------------------------------

const TOUCH = 26;  // how far from a dot, in pixels on the screen, it can be taken
const SNAP = 30;   // how near the ring, in units of the board, a dot falls into it
const STILL = 3;   // a dot put down this near where it was has not been moved

function takeDot(dot, pointer = null, dx = 0, dy = 0) {
    held = { dot, from: dots[dot], pointer, dx, dy };
    cursor = dot;
    showNet();
}

function carryTo(x, y) {
    dots = put(dots, held.dot, { x: keepIn(x), y: keepIn(y) });
    showNet();
}

/** Lets go of the dot in hand, if there is one, as though it had never been taken. */
function putBack() {
    if (!held) return;
    dots = put(dots, held.dot, held.from);
    held = null;
    showNet();
}

function putDown() {
    const { dot, from } = held;
    const spot = dots[dot];
    putBack();
    if (advice && advice.dot === dot && distance(spot, advice) <= SNAP) moveDot(dot, advice.x, advice.y);
    else if (distance(spot, from) >= STILL) moveDot(dot, spot.x, spot.y);
}

/** Where a pointer is, in units of the board. */
function pointOf(e) {
    const box = board.getBoundingClientRect();
    const scale = SIZE / box.width;
    return { x: (e.clientX - box.left) * scale, y: (e.clientY - box.top) * scale, scale };
}

board.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || e.button !== 0 || (held && held.pointer !== null)) return;
    putBack();
    const point = pointOf(e);
    const gaps = dots.map((dot) => distance(dot, point));
    const near = gaps.indexOf(Math.min(...gaps));
    if (gaps[near] > TOUCH * point.scale) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    takeDot(near, e.pointerId, dots[near].x - point.x, dots[near].y - point.y);
});

const isHolding = (e) => Boolean(held) && held.pointer === e.pointerId;
board.addEventListener('pointermove', (e) => {
    if (!isHolding(e)) return;
    const { x, y } = pointOf(e);
    carryTo(x + held.dx, y + held.dy);
});
board.addEventListener('pointerup', (e) => { if (isHolding(e)) putDown(); });
for (const name of ['pointercancel', 'lostpointercapture']) board.addEventListener(name, (e) => { if (isHolding(e)) putBack(); });
board.addEventListener('focusout', () => { if (held && held.pointer === null) putBack(); });

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const GOAL = 'Drag the dots until no two lines cross. Lines that cross are red. Every net can be untangled.';
const nextNumber = () => (game.number % NETS.length) + 1;

const payText = () => `${payments().map(([points, reason]) => `${points < 0 ? 'less ' : ''}${Math.abs(points)} ${reason}`).join(', ')}.`;

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    switch (name) {
    case 'over': return ['Untangled!', `${score()} points`, quote(NETS[game.number - 1]),
        `${plural(game.moves.length, 'move')} in ${clockText(game.time)}. ${payText()}`, `Next: ${NETS[nextNumber() - 1].name}`];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Untangle', '', quote(NETS[0]), GOAL, 'Start'];
    }
}

const LATE = 1000; // milliseconds before the last screen answers to anything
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
    btnScores.hidden = !menu;
    btnAgain.hidden = name !== 'over';
    btnHome.hidden = menu;
    byId('picker').hidden = !menu;
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'over' ? addScore(store.get(NAME_KEY), score(), game.number) : -1;
    signing = myPlace >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // Time to see the net come clear, and for a tap already on its way to miss the buttons.
    const late = name === 'over';
    overlay.classList.toggle('late', late);
    readyAt = late ? performance.now() + LATE : 0;
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    main.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !document.documentElement.classList.contains('tc-touch')) nameInput.focus({ preventScroll: true });
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function showBoard() {
    signing = false;
    overlay.classList.remove('visible');
    main.inert = false;
    refresh();
    board.focus({ preventScroll: true }); // or a button now out of sight would take the keys
}

/** Shows the net chosen on the menu, and lays it out behind. */
function showPick() {
    pick = Math.min(Math.max(pick, 1), NETS.length);
    const isSaved = layNet(pick);
    const best = loadNets()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${NETS[pick - 1].name}`;
    byId('pick-best').textContent = game.moves.length ? `${plural(game.moves.length, 'move')} made`
        : best ? `${best.score ? `best ${best.score}, ` : ''}fewest moves ${best.moves}` : 'not yet untangled';
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === NETS.length);
    btnStart.textContent = isSaved ? 'Continue' : 'Start';
    refresh();
}

function showScores(visible, mine = -1) {
    const scores = byId('scores');
    const list = visible ? loadScores() : [];
    scores.hidden = !list.length;
    scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.net]) row.insertCell().textContent = text;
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

/** Leaves the net in hand, keeping it as it is. */
function leave() {
    putBack();
    signScore();
    stopClock();
    if (state === 'playing') saveGame();
}

function goHome() {
    if (state !== 'menu') {
        leave();
        pick = state === 'over' ? nextNumber() : game.number;
        state = 'menu';
    }
    showScreen('menu');
}

function goOn() {
    leave();
    resumeGame(nextNumber());
}

btnStart.addEventListener('click', () => (screen === 'over' ? goOn() : resumeGame(pick)));
btnAgain.addEventListener('click', () => { leave(); newGame(game.number); });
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

/** This net may have been moved on in another tab. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'over' || savedText(game.number) === kept) return;
    putBack();
    if (state === 'playing') pick = game.number;
    state = 'menu';
    if (screen !== 'scores' || !overlay.classList.contains('visible')) showScreen('menu');
}
window.addEventListener('storage', (e) => { if (e.key === GAMES_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

// ---------------------------------------------------------------------------
// Buttons and keys
// ---------------------------------------------------------------------------

/** A dot in hand is put back before anything else is done. */
const freely = (run) => () => { putBack(); run(); };
const TOOLS = { 'btn-undo': undo, 'btn-restart': restart, 'btn-hint': giveHint, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', freely(run));

const isEarly = () => performance.now() < readyAt;
// A press beside the panel would take the focus from the button or the name box.
document.addEventListener('mousedown', (e) => {
    if (overlay.classList.contains('visible') && !e.target.closest('.panel')) e.preventDefault();
});
overlay.addEventListener('click', (e) => {
    if (!isEarly() || nameForm.contains(e.target)) return; // Enter in the name box clicks Save
    e.preventDefault();
    e.stopPropagation();
}, true);

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const STEP = 20;
const SMALL_STEP = 5;

/** The dot nearest to another in the direction of an arrow, or the same dot if there is none. */
function nextDot(from, [dx, dy]) {
    let best = from;
    let least = Infinity;
    dots.forEach(({ x, y }, i) => {
        const ahead = (x - dots[from].x) * dx + (y - dots[from].y) * dy;
        const aside = Math.abs((x - dots[from].x) * dy) + Math.abs((y - dots[from].y) * dx);
        // Nothing wider than half a right angle, so each dot is found by one arrow or the other.
        if (i !== from && ahead > 0 && ahead >= aside && ahead + 2 * aside < least) [best, least] = [i, ahead + 2 * aside];
    });
    return best;
}

const isOnDot = () => knots.includes(document.activeElement);

/** An arrow carries the dot in hand, or goes to the next dot, or first of all to the net. */
function pressArrow([dx, dy], step) {
    if (held) {
        if (held.pointer === null) carryTo(dots[held.dot].x + dx * step, dots[held.dot].y + dy * step);
        return;
    }
    if (isOnDot()) cursor = nextDot(cursor, [dx, dy]);
    showNet();
    knots[cursor].focus({ preventScroll: true });
}

function pressDot() {
    if (!held) takeDot(cursor);
    else if (held.pointer === null) putDown();
}

const KEYS = { u: undo, r: restart, h: giveHint, n: goOn, m: goHome, Escape: goHome };

document.addEventListener('keydown', (e) => {
    const press = e.key === 'Enter' || e.key === ' ';
    if (e.target === nameInput) {
        if (e.key === 'Enter' && e.repeat) e.preventDefault(); // held since the last move: not a signature
        return;
    }
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (press && (e.repeat || isEarly())) return e.preventDefault();
    if (e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const inPlay = state === 'playing';
    if (e.ctrlKey || e.metaKey) {
        if (key !== 'z' || e.shiftKey || !inPlay) return;
        freely(undo)();
    } else if (inPlay && ARROWS[key]) pressArrow(ARROWS[key], e.shiftKey ? SMALL_STEP : STEP);
    else if (inPlay && press && isOnDot()) pressDot();
    else if (e.repeat) return;
    else if (inPlay && key === 'Escape' && held) putBack();
    else if (KEYS[key] && inPlay) freely(KEYS[key])();
    else if (key === 'n' && state === 'over' && !isEarly()) goOn();
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------

/** The net last played, if it is still in hand, or the first not yet untangled. */
function firstPick() {
    const last = load(LAST_KEY);
    if (isNet(last) && layNet(last)) return last;
    return loadNets().indexOf(null) + 1 || 1;
}
pick = firstPick();
showScreen('menu');
