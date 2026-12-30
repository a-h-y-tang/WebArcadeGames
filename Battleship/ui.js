// A Draught of Fishes: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const yours = byId('yours');
const others = byId('theirs');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnTurn = byId('btn-turn');
const btnShuffle = byId('btn-shuffle');
const btnReady = byId('btn-ready');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/** Writes only what has changed: this runs every step. */
function setText(id, text) {
    const el = byId(id);
    if (el.textContent !== String(text)) el.textContent = text;
}

const say = (words) => setText('say', words);

function updateHud() {
    setText('score', score);
    setText('level', `${level}/${WATERS.length}`);
    setText('lives', lives);
    setText('best', best);
    showLeft('theirs-left', theirs);
    showLeft('yours-left', mine);
    const laying = placing();
    for (const b of [btnTurn, btnShuffle, btnReady]) b.hidden = !laying;
    // Not `disabled`: that would drop the focus.
    btnReady.setAttribute('aria-disabled', nextInHand() >= 0);
    root.classList.toggle('placing', laying);
    maybeFit(); // at once: the next press may come before the next frame
}

/** Your shoals are being laid, or a menu lies over that. */
const placing = () => (state === 'paused' ? resumeTo : state) === 'placing';

/** One bar for each of a side's shoals, hollow once it has been found. */
function showLeft(id, board) {
    const el = byId(id);
    const left = board.shoals.filter((s) => !isFound(s)).map((s) => s.size);
    const label = `Shoals left: ${left.join(', ') || 'none'}`;
    if (el.getAttribute('aria-label') === label && el.childElementCount === board.shoals.length) return;
    el.setAttribute('aria-label', label);
    el.replaceChildren(...board.shoals.map((s) => {
        const bar = document.createElement('i');
        bar.style.setProperty('--n', s.size);
        bar.classList.toggle('found', isFound(s));
        return bar;
    }));
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the water chosen on the menu, from 1
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const MENU_VERSE = {
    verse: 'And so was also James, and John, the sons of Zebedee, which were partners with Simon.',
    ref: 'Luke 5:10',
};
const GOAL = 'Two boats, partners on the sea of Galilee, each keep one half of the water. Lay your shoals in yours, then take turns to cast into the other. Find all their shoals before they find yours.';

/** A water's name inside a sentence: "the Great Calm", but "Bethsaida". */
const inText = (name) => name.replace(/^The /, 'the ');

function screenText(name) {
    const here = WATERS[level - 1];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${here.name}`, 'Press P to resume', 'Resume'];
    case 'cleared': return ['You found them all!', total, quote(here), 'Next Water'];
    case 'lost': return ['They found yours first', livesLeft(), `Water ${level}, ${inText(here.name)}. The water is laid out afresh.`, 'Try Again'];
    case 'over': return ['Game Over', total, `They found your shoals first on water ${level} of ${WATERS.length}, ${inText(here.name)}.`, 'Try Again'];
    case 'won': return ['A great multitude of fishes!', total, quote(here), 'Play Again'];
    default: return ['A Draught of Fishes', '', quote(MENU_VERSE), 'Start'];
    }
}

const livesLeft = () => `${lives} ${lives === 1 ? 'life' : 'lives'} left`;

/** What is new on a water. */
const NEW = {
    5: 'Next come rocks, in the same places in both halves. No shoal lies on one.',
    9: 'Next, deep water: each crew casts two nets a turn.',
};

/** How the points for the water were made up. */
function pointsNote() {
    return `${WATER_POINTS * level} for the water, ${KEPT_POINTS * level * fishKept()} for your fish not found and ${SPARE_POINTS * level * squaresSpared()} for squares you left alone.`;
}

function noteFor(name) {
    if (name === 'menu') return GOAL;
    if (name === 'cleared') {
        const fresh = NEW[level + 1];
        return [pointsNote(), fresh, fresh && gained && 'You have a life more.'].filter(Boolean).join(' ');
    }
    if (name === 'won') return `${pointsNote()} And ${LIFE_POINTS * lives} for your lives.`;
    return '';
}

function showScreen(name) {
    if (document.activeElement) document.activeElement.blur(); // Space now means this card's button
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-goal').textContent = noteFor(name);
    byId('overlay-help').textContent = name === 'menu' ? 'Press Space to start' : '';
    byId('controls-hint').hidden = name !== 'menu' && name !== 'paused';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared' || name === 'lost') shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    byId('live').textContent = [title, line, sub, byId('overlay-goal').textContent].filter(Boolean).join('. ');
    if (signing) {
        nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
        // On a phone this would throw the keyboard over the result.
        if (!root.classList.contains('tc-touch')) nameInput.focus();
    }
}

function hideOverlay() {
    pointer = null; // presses from before the card are over, even if a release was lost
    aiming = false;
    overlay.classList.remove('visible');
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = Math.min(reached, Math.max(1, pick));
    byId('pick-name').textContent = `${pick}. ${WATERS[pick - 1].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') {
        loadWater(pick); // the picture behind the menu
        updateHud();
    }
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.water]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    if (state === 'ending') endWater(); // the last cast is made: count it
    keepUnsignedScore();
    if (!['idle', 'over'].includes(state)) { // a game left before its end
        signScore(store.get(NAME_KEY));
        best = loadBest();
    }
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    say('');
    score = 0;
    lives = START_LIVES;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextWater();
    else if (state === 'lost') tryAgain();
    else if (screen === 'scores') goHome();
    // Lost, the same water again; from the last, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });

function pickWater(e, by) {
    pick += by;
    showPick();
    if (e.detail > 0) btnStart.focus(); // a real click, not a key: Space now starts
}
btnPrev.addEventListener('click', (e) => pickWater(e, -1));
btnNext.addEventListener('click', (e) => pickWater(e, 1));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

nameInput.addEventListener('keydown', (e) => {
    // Keys still held from play when the game ended are not part of a name.
    if (settling() || (e.repeat && !typing)) e.preventDefault();
    else typing = true;
});

// Closing the page is leaving the game: its score is kept. Should the browser
// bring the same page back, it is at the menu.
window.addEventListener('pagehide', () => { if (state !== 'idle') goHome(); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const ARROWS = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
};
let aiming = false; // the cursor is shown: a mouse is over the board, a finger is down or a key was used

const playing = () => state === 'placing' || state === 'casting';
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (playing()) actAtCursor();
        else if (state !== 'ending') proceed();
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (key === 'r' && !e.repeat) {
        turnShoal();
    } else if (ARROWS[key]) {
        const [down, right] = ARROWS[key];
        if (playing()) {
            e.preventDefault();
            if (document.activeElement) document.activeElement.blur(); // Space now acts on the board
            aiming = true;
            cursor = { r: clamp(cursor.r + down, 0, water.size - 1), c: clamp(cursor.c + right, 0, water.size - 1) };
            byId('live').textContent = squareWords(state === 'placing' ? mine : theirs, cursor);
        } else if (screen === 'menu' && right && !e.repeat) {
            (right < 0 ? btnPrev : btnNext).click();
        }
    }
});

function actAtCursor() {
    aiming = true;
    const { r, c } = cursor;
    if (state === 'placing' && hand < 0 && mine.grid[r][c] === null) ready();
    else act(r, c);
}

/** Buttons under the boards. After a click with the mouse the keys go back to the board. */
function onTool(button, action) {
    button.addEventListener('click', (e) => {
        action();
        if (e.detail > 0) button.blur();
    });
}
onTool(btnTurn, turnShoal);
onTool(btnShuffle, shuffleMine);
onTool(btnReady, ready);
onTool(byId('btn-pause'), pauseGame);

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// A press on a board shows the square it is on, can be moved, and counts where it is
// let go. Off the board it counts for nothing. Only the first finger counts.
let pointer = null; // the id of the pointer that is down

const boardInUse = () => (state === 'placing' ? yours : others);

/** The square of the board in use under the pointer, or null. */
function squareAt(e) {
    const canvas = boardInUse();
    const box = canvas.getBoundingClientRect();
    const unit = box.width / (water.size + MARGIN);
    const r = Math.floor((e.clientY - box.top) / unit - MARGIN);
    const c = Math.floor((e.clientX - box.left) / unit - MARGIN);
    return onBoard(mine, r, c) ? { r, c } : null;
}

function aimAt(e) {
    const square = squareAt(e);
    aiming = !!square;
    if (square) cursor = square;
    return square;
}

for (const canvas of [yours, others]) {
    canvas.addEventListener('pointerdown', (e) => {
        if (!playing() || canvas !== boardInUse() || pointer !== null || e.button !== 0) return;
        pointer = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        aimAt(e);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!playing() || canvas !== boardInUse()) return;
        if (pointer === null || pointer === e.pointerId) aimAt(e);
    });
    canvas.addEventListener('pointerup', (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        const square = playing() && canvas === boardInUse() && aimAt(e);
        if (square) act(square.r, square.c);
        if (e.pointerType !== 'mouse') aiming = false;
    });
    canvas.addEventListener('pointercancel', (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        aiming = false;
    });
    canvas.addEventListener('pointerleave', () => { if (pointer === null) aiming = false; });
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_BOARD = 760;
const GAP = 8;            // between the rows of the page: see style.css
const COLUMN_GAP = 24;
const SIDE_COLUMN = 270;
const SIDE_GAP = 14;
const SMALL_LEAST = 84;
const SMALL_MOST = 0.45;  // of the width there is, leaving room for the words beside it

/**
 * Lays the page out for the shape of the window and gives the boards the largest size
 * there is room for: both the same side by side, or the one in use large and the other
 * small, whichever makes the one in use larger.
 */
function fitBoards() {
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const heightOf = (el) => el.getBoundingClientRect().height;
    const caption = heightOf(document.querySelector('#yours-box figcaption'));
    const tools = heightOf(byId('tools'));
    const words = heightOf(byId('say'));
    const hud = heightOf(document.querySelector('.hud'));

    let layout = 'side';
    let main = Math.min(roomH - caption, roomW - SIDE_COLUMN - SIDE_GAP);
    let small = Math.min(SIDE_COLUMN, roomH - hud - words - caption - tools - 3 * 4);
    if (window.innerHeight >= 500 || window.innerWidth < window.innerHeight) {
        const free = roomH - hud - caption - 2 * GAP; // for the main board and all below it
        const below = words + tools + GAP;            // below it, without the small board
        const wide = Math.min((roomW - COLUMN_GAP) / 2, free - below);
        const tall = Math.min(roomW, free - Math.max(below, caption + SMALL_LEAST));
        layout = wide >= tall ? 'wide' : 'tall';
        main = Math.max(wide, tall);
        small = Math.min(roomW * SMALL_MOST, free - main - caption);
    }
    main = Math.floor(Math.min(MAX_BOARD, main));
    small = Math.floor(small);
    for (const name of ['wide', 'tall', 'side']) root.classList.toggle(name, name === layout);
    root.style.setProperty('--main', `${main}px`);
    root.style.setProperty('--side', `${small}px`);

    // Back each canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    for (const canvas of [yours, others]) {
        const isSmall = canvas === yours && layout !== 'wide' && !placing();
        canvas.classList.toggle('small', isSmall);
        const pixels = Math.round((isSmall ? small : main) * ratio);
        if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    }
}

// A phone's address bar slides away without a resize event. Compare a cheap key each
// frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, placing()].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoards();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(50, now - lastTime) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    yours.classList.toggle('aim', state === 'placing');
    others.classList.toggle('aim', state === 'casting' && turn === 'you');
    draw();
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
