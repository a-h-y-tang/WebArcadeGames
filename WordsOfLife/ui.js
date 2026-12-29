// Words of Life: HUD, menus, input, fitting the screen and the main loop.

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
const paces = byId('paces');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

function updateHud() {
    byId('score').textContent = score;
    byId('words').textContent = `${caught.size}/${toCatch}`;
    byId('level').textContent = `${level}/${VERSES.length}`;
    byId('lives').textContent = lives;
    byId('best').textContent = best;
}

/** Writes out the verse in hand, with a gap for every word still to be caught. */
function showVerse() {
    const gaps = new Set(queue.map((w) => w.at));
    byId('verse').replaceChildren(...verse().text.split(' ').flatMap((word, at) => {
        const span = document.createElement('span');
        span.textContent = word;
        if (gaps.has(at)) span.className = 'gap';
        return [span, ' '];
    }));
}

function fillGap(at) {
    byId('verse').children[at].className = 'caught';
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';
let pick = reached;       // the verse chosen on the menu, from 1
let signing = false;      // a top five score is waiting for a name
let typing = false;       // a key has been pressed afresh in the name box

// Play stops while the player is typing. Presses are ignored until there has been
// a moment without any, so that the end of a word is not taken for a name or for
// "play again". Somebody who keeps pressing is let through after a while.
const SETTLE_MS = 500;
const SETTLE_AT_MOST_MS = 2500;
let stoppedAt = -Infinity;
let settledAt = -Infinity;
const settling = () => performance.now() < settledAt;

function settle() {
    stoppedAt = performance.now();
    settledAt = stoppedAt + SETTLE_MS;
}

const quote = ({ text, ref }) => `“${text}” ${ref}`;
const HOW = 'Type the falling words to fill the gaps in a verse of the Bible. A word that reaches the ground costs a life.';
const THEME = { text: 'Lord, to whom shall we go? thou hast the words of eternal life.', ref: 'John 6:68' };

/** Title, big line, verse, small print and the main button's label. */
function screenText(name) {
    const total = `${score} pts`;
    switch (name) {
    case 'scores': return ['High Scores', '', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    case 'paused': return ['Paused', `${level}. ${verse().name}`, '', 'Press Esc to resume', 'Resume'];
    case 'cleared': return [verse().name, total, quote(verse()), bonusNote(), `On to verse ${level + 1}`];
    case 'over': return ['Game Over', total, '', `You reached verse ${level} of ${VERSES.length}, ${verse().name}.`, 'Play Again'];
    case 'won': return ['All Twelve Verses!', total, quote(verse()), bonusNote(), 'Play Again'];
    default: return ['Words of Life', '', quote(THEME), `${HOW} Press any letter to start.`, 'Start Game'];
    }
}

/** What the verse just finished paid. */
function bonusNote() {
    const { times } = PACES[pace];
    const parts = [
        `${bonus.early} for early catches`,
        bonus.dropped && `${bonus.dropped} for no word dropped`,
        bonus.clean && `${bonus.clean} for no wrong letter`,
    ].filter(Boolean).join(', ');
    const life = !won && level % EXTRA_LIFE_EVERY === 0 ? '\nYou have a life more.' : '';
    return `Bonus: ${parts}${times > 1 ? `, all times ${times} at the ${PACES[pace].name} pace` : ''}.${life}`;
}

function showScreen(name) {
    screen = name;
    const [title, line, text, sub, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-verse').textContent = text;
    byId('overlay-sub').textContent = sub;
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    paces.hidden = name !== 'menu';
    picker.hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();

    const ended = name === 'over' || name === 'won';
    if (ended || name === 'cleared') settle();
    signing = ended && rankOf(score) >= 0;
    typing = false;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    byId('live').textContent = [title, line, text, sub].filter(Boolean).join('. ');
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
    pick = clamp(pick, 1, reached);
    byId('pick-name').textContent = `${pick}. ${VERSES[pick - 1].name}`;
    // Not `disabled`: that would drop the focus.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    if (state === 'idle') loadVerse(pick); // the sky behind the menu
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.verse]) row.insertCell().textContent = text;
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
    keepUnsignedScore();
    if (['running', 'paused', 'cleared'].includes(state)) { // a game left before its end
        keepBest();
        signScore(store.get(NAME_KEY));
    }
    if (state === 'cleared') pick = level + 1;
    else if (state !== 'idle') pick = level;
    state = 'idle';
    score = 0;
    lives = START_LIVES;
    showScreen('menu');
}

/** The main button of whichever screen is up; Space does the same. */
function proceed() {
    if (settling()) return;
    keepUnsignedScore();
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') startVerse(level + 1);
    else if (screen === 'scores') goHome();
    // After a loss, the same verse again; after the last one, back to the first.
    else startGame({ idle: pick, over: won ? 1 : level }[state]);
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', () => { if (!settling()) goHome(); });
btnScores.addEventListener('click', () => { showScreen('scores'); btnHome.focus(); });

function choose(by) {
    pick += by;
    showPick();
}
btnPrev.addEventListener('click', () => choose(-1));
btnNext.addEventListener('click', () => choose(1));

for (const radio of paces.querySelectorAll('input')) {
    radio.checked = radio.value === pace;
    radio.addEventListener('change', () => {
        pace = radio.value;
        store.set(PACE_KEY, pace);
    });
}

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

// Closing the page is leaving the game: its score is kept. Should the browser
// bring the same page back, it is at the menu.
window.addEventListener('pagehide', () => { if (state !== 'idle') goHome(); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const isLetter = (key) => /^[a-z]$/i.test(key);

function keyInPlay(e) {
    if (e.key === 'Escape') {
        if (!e.repeat) pauseGame();
    } else if (e.key === 'Backspace') {
        letGo();
    } else if (isLetter(e.key)) {
        if (!e.repeat) typeKey(e.key);
    } else if (e.key.length > 1) { // Tab, F5 and the like are the browser's
        return;
    } // Space would scroll the page, and ' or / open a search in Firefox
    e.preventDefault();
}

function keyOnMenu(e) {
    const { key, target } = e;
    if (key === ' ' || key === 'Enter') {
        if (target instanceof HTMLButtonElement) { // the button answers itself
            if (e.repeat) e.preventDefault(); // but not to a key still held from before
            return;
        }
        if (key === ' ' && target.type === 'radio') return;
        e.preventDefault();
        if (!e.repeat) proceed();
    } else if (key === 'Escape') {
        if (!e.repeat && state === 'paused') resumeGame();
    } else if (screen === 'menu' && !e.repeat) {
        if (isLetter(key)) proceed();
        else if (target.type === 'radio') return; // the arrows change the pace
        else if (key === 'ArrowLeft') choose(-1);
        else if (key === 'ArrowRight') choose(1);
    }
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state === 'running') {
        keyInPlay(e);
    } else if (settling()) {
        settledAt = Math.min(performance.now() + SETTLE_MS, stoppedAt + SETTLE_AT_MOST_MS);
        e.preventDefault();
    } else if (e.target === nameInput) {
        // A key still held from play is not part of a name.
        if (e.repeat && !typing) e.preventDefault();
        else typing = true;
    } else {
        keyOnMenu(e);
    }
});

window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_FIELD_W = 1100;
const MIN_FIELD_H = 120;

/**
 * Gives the field the room that the figures, the verse and the touch keyboard
 * leave. Its size in units follows, so that the words are never too small to read.
 */
function fitField() {
    const bar = byId('tc-bar');
    document.body.style.paddingBottom = bar ? `${bar.offsetHeight + 4}px` : '';
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const beside = getComputedStyle(game).display === 'grid'; // see style.css
    // The verse wraps differently at different widths, so the room it leaves
    // depends on the answer: settle in a few passes, only ever shrinking.
    let width = beside ? Math.floor(roomW * 0.62) : Math.min(roomW, MAX_FIELD_W);
    let height = roomH;
    for (let pass = 0; pass < 4 && !beside; pass++) {
        game.style.setProperty('--view', `${width}px`);
        height = Math.max(MIN_FIELD_H, Math.floor(roomH - (game.offsetHeight - boardWrap.offsetHeight)));
        width = Math.min(width, Math.max(Math.floor(height * 1.7), Math.min(roomW, 360)));
    }
    game.style.setProperty('--view', `${width}px`);
    game.style.setProperty('--view-h', `${height}px`);

    const zoom = clamp(Math.min(width / 640, height / 440), 0.72, 1.5);
    resizeField(width / zoom, height / zoom);

    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
}

// The touch keyboard appears, a phone's address bar slides away and verses differ
// in length, all without a resize event. Compare a cheap key each frame and fit
// again when it changes.
let fitKey = '';
function maybeFit() {
    const bar = byId('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0, level].join();
    if (key === fitKey) return;
    fitKey = key;
    fitField();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const LONGEST_STEP_MS = 50; // a hidden or busy page must not drop every word at once

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? clamp(now - lastTime, 0, LONGEST_STEP_MS) : 0;
    lastTime = now;
    maybeFit();
    if (autoStep) step(dt);
    ageEffects(dt / 1000);
    draw();
}

function loop(now) {
    frame(now);
    requestAnimationFrame(loop);
}

showScreen('menu');
maybeFit();
requestAnimationFrame(loop);
