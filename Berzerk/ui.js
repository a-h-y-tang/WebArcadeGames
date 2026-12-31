// Doubting Castle: HUD, menus, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const root = document.documentElement;
const game = byId('game');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

/** Changes text only when it differs: this runs every frame, and the touch layer watches for changes. */
function setText(el, text) {
    if (el.textContent !== String(text)) el.textContent = text;
}

function updateHud() {
    setText(byId('score'), score);
    setText(byId('room'), `${room + 1}/${CHAMBERS.length}`);
    setText(byId('lives'), lives);
    setText(byId('best'), Math.max(best, score));
}

/** The chamber's name and verse, below the board. */
function showChamber() {
    setText(byId('verse').querySelector('strong'), CHAMBERS[room].name);
    setText(byId('verse').querySelector('span'), quote(CHAMBERS[room]));
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached - 1;   // the chamber chosen on the menu, from 0
let shownAt = -Infinity;  // when play last stopped by itself
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play can stop between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;

function announce(text) { byId('live').textContent = text; }
function quote({ verse, ref }) { return `“${verse}” ${ref}`; }

function screenText(name) {
    const spec = CHAMBERS[room];
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${room + 1}. ${spec.name}`, quote(spec), 'Resume'];
    case 'over': return ['Take heart', total, `You came to chamber ${room + 1} of ${CHAMBERS.length}, ${spec.name}. ${quote(spec)}`, 'Try Again'];
    case 'won': return ['Out of the castle', total, '“Weeping may endure for a night, but joy cometh in the morning.” Psalm 30:5', 'Play Again'];
    default: return ['Doubting Castle', '', 'Giant Despair has shut Christian in. But he carries a key called Promise. After John Bunyan’s “The Pilgrim’s Progress”.', 'Start Game'];
    }
}

const HELP = { menu: 'Press Space to start', paused: 'Press P to resume' };

function showScreen(name) {
    screen = name;
    const [title, line, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-sub').textContent = sub;
    byId('overlay-help').textContent = HELP[name] || '';
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended) shownAt = performance.now();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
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
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
}

function showPick() {
    pick = Math.max(0, Math.min(reached - 1, pick));
    byId('pick-name').textContent = `${pick + 1}. ${CHAMBERS[pick].name}`;
    // Not `disabled`: that would drop the focus, and Space would start the game.
    btnPrev.setAttribute('aria-disabled', pick === 0);
    btnNext.setAttribute('aria-disabled', pick === reached - 1);
    if (state === 'idle') enterRoom(pick, null); // the chamber behind the menu
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.room]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    const place = addScore(name, score, room + 1);
    best = loadBest();
    return place;
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state === 'running' || state === 'paused') signScore(store.get(NAME_KEY)); // left before its end
    if (state === 'won') pick = 0;
    else if (state !== 'idle') pick = room;
    state = 'idle';
    score = 0;
    lives = LIVES;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (screen === 'scores') goHome();
    // Caught, the same chamber again; once out, the first.
    else startGame({ idle: pick, over: room, won: 0 }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });

function choose(e, by) {
    pick += by;
    showPick();
    if (e.detail > 0) btnStart.focus(); // a real click, not a key: Space now starts
}
btnPrev.addEventListener('click', (e) => choose(e, -1));
btnNext.addEventListener('click', (e) => choose(e, 1));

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

const WALK_KEYS = {
    ArrowLeft: [-1, 0], a: [-1, 0],
    ArrowRight: [1, 0], d: [1, 0],
    ArrowUp: [0, -1], w: [0, -1],
    ArrowDown: [0, 1], s: [0, 1],
};
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const held = new Set();   // the walking keys now down
let thumb = null;         // a finger on the board: { id, x, y, dx, dy }

function steer() {
    let [dx, dy] = [0, 0];
    for (const key of held) {
        dx += WALK_KEYS[key][0];
        dy += WALK_KEYS[key][1];
    }
    if (thumb && !dx && !dy) ({ dx, dy } = thumb);
    setDir(Math.sign(dx), Math.sign(dy));
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = keyName(e);
    if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (state !== 'running') proceed();
        else if (key === ' ') {
            speak();
            speaking = true; // and goes on while it is held
        }
    } else if (key === 'p' && !e.repeat) {
        if (state === 'paused') resumeGame();
        else pauseGame();
    } else if (WALK_KEYS[key]) {
        if (picker.contains(e.target)) {
            e.preventDefault();
            const [by] = WALK_KEYS[key];
            if (by && !e.repeat) (by < 0 ? btnPrev : btnNext).click();
            return;
        }
        if (state === 'running') e.preventDefault(); // otherwise arrows may scroll the card
        held.add(key);
        steer();
    }
});

document.addEventListener('keyup', (e) => {
    const key = keyName(e);
    if (key === ' ') speaking = false;
    else if (held.delete(key)) steer();
});

// A thumb put down anywhere on the board and dragged leads him that way, in one
// of eight directions, until it is lifted.
const DEAD_ZONE = 10;

canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || thumb || state !== 'running') return;
    canvas.setPointerCapture(e.pointerId);
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
});
canvas.addEventListener('pointermove', (e) => {
    if (!thumb || thumb.id !== e.pointerId) return;
    const x = e.clientX - thumb.x;
    const y = e.clientY - thumb.y;
    if (Math.hypot(x, y) < DEAD_ZONE) return;
    const angle = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI) / 4;
    thumb.dx = Math.round(Math.cos(angle));
    thumb.dy = Math.round(Math.sin(angle));
    steer();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (e) => {
        if (!thumb || thumb.id !== e.pointerId) return;
        thumb = null;
        steer();
    });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // a long hold is play

function leave() {
    held.clear();
    thumb = null;
    speaking = false;
    steer();
    pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 140;
const MAX_VIEW = 1000;
const SIDE_GAP = 26; // the bar's own margin, and a little air

/**
 * Gives the board the largest size the window has room for. On a phone held
 * upright the touch buttons get a strip along the bottom; held sideways they sit
 * on either side of the board.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const upright = window.innerWidth <= window.innerHeight;
    const { style } = document.body;
    style.paddingBottom = bar && upright ? `${Math.ceil(bar.offsetHeight)}px` : '';
    // Sideways, the pad is wider than the other buttons, so the board is not in the middle.
    const beside = (group) => (bar && !upright ? `${Math.ceil(group.offsetWidth + SIDE_GAP)}px` : '');
    style.paddingLeft = beside(bar?.firstElementChild);
    style.paddingRight = beside(bar?.lastElementChild);

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The hint below the board wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let width = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chrome = game.offsetHeight - boardWrap.offsetHeight;
        width = Math.max(MIN_VIEW, Math.floor(Math.min(width, roomW, ((roomH - chrome) * WIDTH) / HEIGHT)));
        game.style.setProperty('--view', `${width}px`);
    }

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = Math.round((px * HEIGHT) / WIDTH);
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

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    maybeFit();
    draw(now);
    requestAnimationFrame(frame);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(frame);
