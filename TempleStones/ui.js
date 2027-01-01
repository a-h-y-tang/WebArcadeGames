// Temple Stones: the menu and other screens, the keys, and touch on the well.

const $ = (id) => document.getElementById(id);
const overlay = $('overlay');
const nameForm = $('name-form');
const nameInput = $('name-input');
const pick = $('pick-course');

const START_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ']);
const SETTLE_MS = 600; // keys pressed this soon after the last stone were meant for it

let view = 'menu'; // 'menu' | 'scores' | 'paused' | 'over'
let overAt = 0;
let unsigned = null; // { place, score } while a top five score waits for a name

// ---------------------------------------------------------------------------
// Score line and spoken news
// ---------------------------------------------------------------------------

function updateHud() {
    $('score').textContent = score;
    $('lines').textContent = lines;
    $('level').textContent = level;
    $('best').textContent = Math.max(best, score);
    $('course').textContent = courseName(level);
    $('note').textContent = courseNote(level);
}

function say(text) { $('live').textContent = text; }

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

/** Shows a screen. Whatever it does not mention is hidden. */
function showOverlay({ name, title, points = '', sub = '', note = '', main = '', buttons = [], scores = false, place = -1 }) {
    view = name;
    $('overlay-title').textContent = title;
    $('overlay-score').textContent = points;
    $('overlay-sub').textContent = sub;
    $('overlay-verse').textContent = note;
    $('btn-start').textContent = main;
    $('btn-start').hidden = !main;
    for (const id of ['btn-new', 'btn-end', 'btn-scores', 'btn-menu']) $(id).hidden = !buttons.includes(id);
    $('btn-menu').textContent = name === 'scores' ? 'Back' : 'Menu';
    $('pick').hidden = name !== 'menu' || pick.options.length < 2;
    nameForm.hidden = place < 0;
    $('scores').hidden = !scores || !fillScores(place);
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
}

/**
 * Moves the focus to the screen's title. Never to a button: a key still held
 * down from the last screen would press it.
 */
const focusScreen = () => $('overlay-title').focus();

function hideOverlay() {
    // A button that kept the focus would still answer to Enter.
    if (document.activeElement) document.activeElement.blur();
    overlay.classList.remove('visible');
}

/** Fills the table, marking the row at a place. Returns whether there is anything in it. */
function fillScores(place) {
    const list = loadScores();
    $('scores').tBodies[0].replaceChildren(...list.map((s, i) => {
        const tr = document.createElement('tr');
        if (i === place) tr.className = 'new';
        for (const text of [i + 1, s.name, s.score, s.course || '–']) {
            const td = document.createElement('td');
            td.textContent = text;
            tr.append(td);
        }
        return tr;
    }));
    return list.length > 0;
}

function fillPicker() {
    const chosen = Math.min(Number(pick.value) || 1, loadReached());
    pick.replaceChildren(...Array.from({ length: loadReached() }, (_, i) => new Option(`${i + 1}. ${COURSES[i]}`, i + 1)));
    pick.value = chosen;
}

function showMenu() {
    state = 'idle';
    clearGame(1);
    best = bestScore();
    updateHud();
    fitBoard();
    fillPicker();
    const saved = loadGame();
    showOverlay({
        name: 'menu',
        title: 'Temple Stones',
        points: saved ? `A game is waiting: ${saved.score} pts` : '',
        sub: `Press any arrow key or Space to ${saved ? 'continue' : 'start'}`,
        note: '“Only blocks dressed at the quarry were used.” — 1 Kings 6:7',
        main: saved ? 'Continue' : 'Start Game',
        buttons: saved ? ['btn-new', 'btn-scores'] : ['btn-scores'],
    });
}

function showScores() {
    const any = loadScores().length > 0;
    showOverlay({
        name: 'scores', title: 'Top Five', sub: any ? '' : 'No scores yet. Lay the first course!',
        buttons: ['btn-menu'], scores: true,
    });
    focusScreen();
}

function showPaused() {
    showOverlay({
        name: 'paused', title: 'Paused', points: `Course ${level}: ${courseName(level)}`, note: courseNote(level),
        sub: 'Press P to resume', main: 'Resume', buttons: ['btn-end'],
    });
}

function showGameOver(place) {
    overAt = now();
    unsigned = place < 0 ? null : { place, score };
    const title = houseFinished() ? 'The House Is Finished' : 'Game Over';
    showOverlay({
        name: 'over', title, points: `${score} pts`, sub: 'Press any arrow key or Space to play again',
        note: courseNote(level), main: 'Play Again', buttons: ['btn-menu'], scores: true, place,
    });
    say(`${title}. ${score} points.`);
    if (!unsigned) return;
    nameInput.value = store.get(NAME_KEY) === null ? '' : lastName();
    // On a phone this would bring up the keyboard, over the score.
    if (!onTouch()) nameInput.focus();
}

/** Puts the typed name to the score that is waiting for one, if any. */
function signWaiting() {
    if (!unsigned) return;
    signScore(unsigned.place, unsigned.score, nameInput.value);
    fillScores(unsigned.place);
    unsigned = null;
    nameForm.hidden = true;
}

const onTouch = () => Boolean(window.TouchControls && window.TouchControls.enabled);

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

/** What the main button does, and so do the arrow keys and Space. */
function goOn() {
    if (view === 'paused') { run(); return; }
    if (view === 'over') { signWaiting(); startGame(start); return; }
    if (view !== 'menu') return;
    const saved = loadGame();
    if (saved) continueGame(saved);
    else startGame(Number(pick.value));
}

$('btn-start').addEventListener('click', goOn);
$('btn-new').addEventListener('click', () => {
    // The game given up still counts.
    const left = loadGame();
    if (left) addScore(left.score, Math.min(MAX_LEVEL, left.start + Math.floor(left.lines / ROWS_PER_COURSE)));
    startGame(Number(pick.value));
});
$('btn-end').addEventListener('click', endGame);
$('btn-scores').addEventListener('click', showScores);
$('btn-menu').addEventListener('click', () => { signWaiting(); showMenu(); });
nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    signWaiting();
    focusScreen();
});

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

// Keys that go on working while held down, and keys that act once a press.
const HELD_KEYS = { ArrowLeft: () => shift(-1), ArrowRight: () => shift(1), ArrowDown: softDrop };
const PRESS_KEYS = { ArrowUp: () => rotateCurrent(1), x: () => rotateCurrent(1), z: () => rotateCurrent(-1), ' ': hardDrop, c: holdPiece };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A field or a button being used keeps its own keys.
    if (e.target.closest('input, select')) return;
    if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'p') {
        if (!e.repeat) togglePause();
        return;
    }
    if (state === 'running') {
        const action = HELD_KEYS[key] || PRESS_KEYS[key];
        if (!action) return;
        e.preventDefault();
        if (e.repeat && !HELD_KEYS[key]) return;
        action();
        draw();
        return;
    }
    if (!START_KEYS.has(key)) return;
    e.preventDefault();
    if (e.repeat || (view === 'over' && now() - overAt < SETTLE_MS)) return;
    goOn();
});

// ---------------------------------------------------------------------------
// A finger (or the mouse) on the well: drag to slide or lower, tap to turn
// ---------------------------------------------------------------------------

const MIN_DRAG = 8; // less than this is a tap
let drag = null;

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || drag || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, stone: stoneCount };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* already lifted */ }
});

canvas.addEventListener('pointermove', (e) => {
    // A drag is for the stone it began on: it must not run on into the next.
    if (!drag || drag.id !== e.pointerId || drag.stone !== stoneCount || state !== 'running') return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_DRAG) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    const square = Math.max(CELL, 16);
    if (drag.axis === 'x') {
        const squares = Math.trunc(dx / square);
        for (let i = 0; i < Math.abs(squares); i++) shift(Math.sign(squares));
        drag.x += squares * square;
    } else {
        const squares = Math.floor(dy / square);
        if (squares <= 0) return;
        for (let i = 0; i < squares; i++) softDrop();
        drag.y += squares * square;
    }
    draw();
});

canvas.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { axis, stone, y } = drag;
    drag = null;
    if (state !== 'running' || stone !== stoneCount) return;
    if (!axis || (axis === 'y' && e.clientY - y < -24)) { // a tap, or a flick upwards
        rotateCurrent(1);
        draw();
    }
});
canvas.addEventListener('pointercancel', () => { drag = null; });

// ---------------------------------------------------------------------------
// The page itself
// ---------------------------------------------------------------------------

// Switching tabs or apps should not cost a game, nor should closing the page.
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('pagehide', saveGame);

window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', fitBoard);

showMenu();
