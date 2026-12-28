// Nehemiah's Wall: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnReady = byId('btn-ready');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/** Sets text only when it changes: this runs every frame. */
function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.dataset.shown === text) return;
    el.dataset.shown = text;
    el.textContent = text;
}

/** Tells a screen reader; sighted players see the banner. */
function announce(text) {
    const live = byId('live');
    // The same words twice running are only read out again if the text differs.
    live.textContent = live.textContent === text ? `${text}\u00A0` : text;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

const PHASE_LABEL = { place: 'Set Catapults', battle: 'Defend!', repair: 'Rebuild' };

function tipText() {
    if (state === 'idle') return '';
    if (phase === 'place') {
        return cannonsLeft > 0 ? 'Set catapults on the bright ground inside your wall' : 'All set. Ready when you are';
    }
    if (phase === 'battle') {
        return cannons.length ? 'Click a wagon: all loaded catapults in range throw' : 'No catapults left! Hold on until you can rebuild';
    }
    return heldCastles() ? 'A gold tower is walled in. Mend more, or be ready' : 'Close the wall round a tower. Corners may touch';
}

function updateHud() {
    setText('score', score);
    setText('gate', `${gateIndex(round) + 1}/${GATES.length}`);
    setText('round', `${watchOf(round)}/${WATCHES}`);
    setText('phase', PHASE_LABEL[phase]);
    setText('timer', Math.max(0, Math.round(phaseTime)));
    setText('cannons', phase === 'place' ? cannonsLeft : cannons.length);
    setText('cannons-label', phase === 'place' ? 'To set' : 'Catapults');
    setText('towers', `${heldCastles()}/${castles.length}`);
    setText('best', best);
    setText('tip', tipText());
    byId('timer').classList.toggle('low', state === 'running' && phase !== 'battle' && phaseTime < 5);
    btnReady.style.visibility = phase === 'battle' ? 'hidden' : 'visible';
    btnReady.disabled = !canReady();
    // The touch buttons read these: see style.css.
    root.dataset.ready = canReady() ? '1' : '0';
    root.dataset.turn = phase === 'repair' ? '1' : '0';
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let pick = 0;             // the gate chosen on the menu, from 0
let screen = 'menu';
let shownAt = -Infinity;  // when a run last stopped by itself
let typing = false;       // a key has been pressed afresh in the name box
let signing = false;      // a top five score is waiting for a name

// A run can end between a player's click and the click landing. Presses in the
// first moment after it are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

function screenText(name) {
    const gate = GATES[gateIndex(round)];
    const next = GATES[gateIndex(round) + 1];
    const total = `Score ${score} · Gate ${gateIndex(round) + 1} of ${GATES.length}`;
    return {
        menu: ["Nehemiah's Wall", '', 'Press Space or click Start to play', 'Start'],
        scores: ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''],
        paused: ['Paused', gate.name, 'Your city is waiting for you', 'Resume'],
        gate: [`${gate.name} finished`, `Score ${score}`, `${gate.note} (${gate.ref})`, `On to the ${next && next.name}`],
        over: ['The city has fallen', total, '“The God of heaven will give us success.” (Nehemiah 2:20)', 'Build again'],
        won: ['The wall is finished!', total, '“So the wall was finished … in fifty-two days.” (Nehemiah 6:15)', 'Build again'],
    }[name];
}

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    btnStart.textContent = action;
    btnStart.hidden = !action;
    byId('picker').hidden = name !== 'menu' || reached < 2;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'gate') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    typing = false;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    announce([title, line, sub].filter(Boolean).join('. '));
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // Space must reach the game
}

function showPick() {
    pick = clamp(pick, 0, reached - 1);
    byId('pick-name').textContent = `${pick + 1}. ${GATES[pick].name}`;
    byId('pick-note').textContent = GATES[pick].ref;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 0);
    btnNext.setAttribute('aria-disabled', pick >= reached - 1);
    if (state === 'idle') {
        // The board behind the menu shows the gate chosen.
        round = pick * WATCHES + 1;
        loadGate(pick);
    }
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.gate]) {
            row.insertCell().textContent = text;
        }
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    return addScore(name, score, gateIndex(round) + 1);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value || store.get(NAME_KEY));
}

/** So is the score of a run left for the menu before it ended. */
function keepAbandonedScore() {
    if (state === 'paused' || state === 'gate') signScore(store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    keepAbandonedScore();
    if (state !== 'idle') pick = gateIndex(round) + (state === 'gate' ? 1 : 0);
    banner.t = 0;
    state = 'idle';
    phase = 'place';
    phaseTime = PLACE_TIME;
    score = 0;
    cannonsLeft = 0;
    showScreen('menu');
    updateHud();
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    if (state === 'paused') togglePause();
    else if (state === 'gate') nextGate();
    else if (screen === 'scores') goHome();
    else {
        // From the menu, the gate chosen; after a fall, the same gate again;
        // with the wall finished, back to the first.
        const from = { idle: pick, over: gateIndex(round), won: 0 }[state];
        startGame(from, Date.now());
    }
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });
btnReady.addEventListener('click', () => { btnReady.blur(); ready(); });

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    if (nameInput.value.trim()) store.set(NAME_KEY, cleanName(nameInput.value));
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

window.addEventListener('pagehide', keepUnsignedScore);

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function act(x, y) {
    if (state !== 'running') return;
    if (phase === 'place') placeCannon(cursor.col, cursor.row);
    else if (phase === 'battle') fireAt(x, y);
    else placePiece(cursor.col, cursor.row);
}

function setCursor(col, row) {
    cursor.col = clamp(col, 0, COLS - 1);
    cursor.row = clamp(row, 0, ROWS - 1);
}

const MOVES = {
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0],
    ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
};

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from play when the run ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) return; // the button answers itself
        e.preventDefault();
        if (state === 'running') act(cellCenter(cursor.col), cellCenter(cursor.row));
        else if (!e.repeat) proceed();
    } else if (MOVES[key]) {
        if (state !== 'running') return;
        e.preventDefault();
        setCursor(cursor.col + MOVES[key][0], cursor.row + MOVES[key][1]);
    } else if (!e.repeat) {
        if (key === 'p') togglePause();
        else if (key === 'r') turnPiece();
        else if (key === 'n') ready();
    }
});

function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
        y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
}

function pointAt({ x, y }) { setCursor(Math.floor(x / CELL), Math.floor(y / CELL)); }

// --- Fingers ----------------------------------------------------------------
// In battle a touch throws at once. While building, a quick tap builds on the
// spot; a finger that moves or rests carries the piece just above itself, where
// it can be seen, and sets it down on release.
const LIFT_AFTER_MS = 220;
const LIFT_AFTER_PX = 8;
const DROP_MARGIN = 5 * CELL; // let go further off the board than this to cancel
let touch = null;

function carry() {
    const cells = phase === 'repair' && currentPiece ? currentPiece.cells : [[1, 1]];
    const w = Math.max(...cells.map((c) => c[0])) + 1;
    const h = Math.max(...cells.map((c) => c[1])) + 1;
    const col = Math.floor(touch.x / CELL) - Math.floor((w - 1) / 2);
    const row = Math.floor(touch.y / CELL) - h - 1;
    setCursor(clamp(col, 0, COLS - w), clamp(row, 0, ROWS - h));
}

function turnPiece() {
    rotatePiece();
    if (touch && touch.lifted) carry(); // its new shape must clear the finger too
}

function lift() {
    if (!touch || touch.lifted) return;
    touch.lifted = true;
    carry();
}

/** A tap fills any catapult space that covers the cell tapped. */
function tapBuild() {
    pointAt(touch);
    const { col, row } = cursor;
    if (phase === 'place') {
        const spot = [[0, 0], [-1, 0], [0, -1], [-1, -1]].find(([dc, dr]) => canPlaceCannon(col + dc, row + dr));
        if (spot) setCursor(col + spot[0], row + spot[1]);
    }
    act();
}

function endTouch() {
    if (touch) clearTimeout(touch.timer);
    touch = null;
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.ctrlKey || state !== 'running') return; // Ctrl-click is a Mac's right-click
    const p = canvasPoint(e);
    if (e.pointerType !== 'touch' || phase === 'battle') {
        pointAt(p);
        act(p.x, p.y);
        return;
    }
    if (touch) return; // one finger builds; another changes nothing
    canvas.setPointerCapture(e.pointerId);
    touch = { id: e.pointerId, ...p, cx: e.clientX, cy: e.clientY, phase, round, lifted: false, timer: setTimeout(lift, LIFT_AFTER_MS) };
});

canvas.addEventListener('pointermove', (e) => {
    const p = canvasPoint(e);
    if (e.pointerType !== 'touch') {
        pointAt(p);
        return;
    }
    if (!touch || touch.id !== e.pointerId) return;
    Object.assign(touch, p);
    if (touch.lifted) carry();
    else if (Math.hypot(e.clientX - touch.cx, e.clientY - touch.cy) > LIFT_AFTER_PX) lift();
});

canvas.addEventListener('pointerup', (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const { x, y } = touch;
    const off = x < -DROP_MARGIN || x > CANVAS_W + DROP_MARGIN || y < -DROP_MARGIN || y > CANVAS_H + DROP_MARGIN;
    // If the phase changed under the finger, what it was carrying is gone.
    if (state === 'running' && touch.phase === phase && touch.round === round && !off) {
        if (touch.lifted) act();
        else tapBuild();
    }
    endTouch();
});
canvas.addEventListener('pointercancel', (e) => { if (touch && touch.id === e.pointerId) endTouch(); });

canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!touch) rotatePiece(); // a long press is not a right-click
});

function pauseIfRunning() { if (state === 'running') togglePause(); }
window.addEventListener('blur', pauseIfRunning);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseIfRunning(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 200;
const MAX_VIEW = 1200;

/**
 * Gives the board the largest size the window has room for. On a phone held
 * upright the touch buttons get a strip along the bottom; held sideways they sit
 * in the corners with the board between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    let side = 0;
    let below = 0;
    if (bar) {
        if (window.innerWidth > window.innerHeight) {
            const l = bar.querySelector('.tc-left').getBoundingClientRect();
            const r = bar.querySelector('.tc-right').getBoundingClientRect();
            side = Math.max(l.right, window.innerWidth - r.left) + 6;
        } else {
            below = Math.ceil(bar.getBoundingClientRect().height);
        }
    }
    document.body.style.paddingBottom = below ? `${below}px` : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - Math.max(2 * side, num(body.paddingLeft) + num(body.paddingRight));
    // The text round the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let width = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chrome = game.offsetHeight - boardWrap.offsetHeight;
        width = Math.max(MIN_VIEW, Math.floor(Math.min(width, roomW, ((roomH - chrome) * COLS) / ROWS)));
        game.style.setProperty('--view', `${width}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = Math.round((px * ROWS) / COLS);
    }
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const bar = byId('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

pick = reached - 1;
loadGate(pick);
showScreen('menu');
updateHud();
maybeFit();
requestAnimationFrame(frame);
