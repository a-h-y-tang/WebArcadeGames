// Fruit Slice: the figures, the cards, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const game = byId('game');
const overlay = byId('overlay');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');
const btnContinue = byId('btn-continue');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');

let run = newRun(0);          // the harvest on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the orchard chosen on the menu, from 0
let following = null;         // the run that waits behind the card of a cleared orchard
let healed = false;           // whether the orchard just cleared gave a life back
let best = 0;                 // of the scores in the list; read when a card is shown, not at every step
let struck = false;           // whether a stone ended the harvest
let signing = null;           // { rank, score }: a new top five score waiting for its name
let mine = -1;                // the row of the high score list this run has just taken
let autoRun = true;           // the tests turn this off to move the clock themselves

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText('score', run.score);
    setText('best', Math.max(best, run.score));
    setText('orchard', `${run.orchard + 1}/${ORCHARDS.length}`);
    setText('fruit', `${run.cut}/${ORCHARDS[run.orchard].goal}`);
    setText('lives', run.lives);
}

const say = (text) => setText('live', text);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

// Play can end in the middle of a stroke. Presses in the first moment after that
// are left over from play, so they are ignored.
const SETTLE_MS = 500;
let endedAt = -Infinity;
const settling = () => performance.now() - endedAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;
const TITLE = { verse: '… and they shall beat their swords into plowshares, and their spears into pruninghooks.', ref: 'Isaiah 2:4' };
const HOME = { verse: 'They shall sit every man under his vine and under his fig tree; and none shall make them afraid.', ref: 'Micah 4:4' };

/** What a cleared orchard was worth, and the life that may come back with it. */
function reward() {
    const lives = run.lives - (healed ? 1 : 0); // as they were when the points were given
    return `${CLEAR_POINTS} for the full basket, ${lives * LIFE_POINTS} for your lives.${healed && !isLast(run.orchard) ? ' You have a life back!' : ''}`;
}

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const orchard = ORCHARDS[run.orchard];
    const points = `${run.score} ${run.score === 1 ? 'point' : 'points'}`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(orchard), sub: `Orchard ${run.orchard + 1}, ${orchard.name}`, action: 'Resume' };
    case 'cleared':
        return { title: orchard.name, verse: quote(orchard), score: points, sub: reward(), action: `On to orchard ${run.orchard + 2}` };
    case 'over':
        return {
            title: 'Harvest over',
            score: points,
            sub: `${struck ? 'Your hook struck a stone' : 'Too much fruit fell'} in orchard ${run.orchard + 1}, ${orchard.name}.`,
            action: 'Try again',
        };
    case 'won':
        return { title: 'The harvest is in!', verse: quote(HOME), score: points, sub: reward(), action: 'Play again' };
    default:
        return {
            title: 'Fruit Slice',
            verse: quote(TITLE),
            sub: 'Fruit flies up from the orchard. Swipe your pruninghook through it, as much as you can in one stroke. Let three fall, or strike one stone, and the harvest is over.',
            action: 'Start',
        };
    }
}

function showCard(name) {
    screen = name;
    document.body.classList.remove('playing');
    dropBlade();
    best = loadScores()[0]?.score ?? 0;
    const saved = name === 'menu' && loadRun();
    if (name === 'menu') showPick();
    const { title, verse = '', score = '', sub, action = '' } = cardText();
    setText('overlay-title', title);
    setText('overlay-verse', verse);
    setText('overlay-score', score);
    setText('overlay-sub', sub);

    btnContinue.hidden = !saved;
    btnStart.hidden = !action;
    btnStart.textContent = saved ? 'New game' : action;
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    picker.hidden = name !== 'menu' || loadReached() < 2;
    const main = saved ? btnContinue : action ? btnStart : btnHome;
    for (const b of [btnContinue, btnStart, btnHome]) b.classList.toggle('primary', b === main);

    nameForm.hidden = !signing;
    showScores(name === 'scores' || name === 'over' || name === 'won');
    updateHud();

    overlay.hidden = false;
    overlay.scrollTop = 0;
    game.inert = true;
    say([title, score, sub].filter(Boolean).join('. '));
    if (!signing) {
        main.focus({ preventScroll: true });
    } else {
        nameInput.value = loadName();
        // On a phone the focus would throw the keyboard over the result.
        if (!window.matchMedia('(pointer: coarse)').matches) nameInput.focus();
    }
}

function showScores(visible) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.orchard]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = clamp(pick, 0, last);
    setText('pick-name', `${pick + 1}. ${ORCHARDS[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the orchard behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a harvest
// ---------------------------------------------------------------------------

function play(next) {
    sign();
    run = next;
    screen = 'playing';
    document.body.classList.add('playing');
    mine = -1;
    overlay.hidden = true;
    game.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    updateHud();
}

/** Plays an orchard from its beginning. */
function enter(next) {
    saveRun(next);
    clearEffects();
    play(next);
    const { name } = ORCHARDS[run.orchard];
    showBanner(name, performance.now());
    say(`Orchard ${run.orchard + 1}, ${name}`);
}

function startRun(orchard) {
    const left = loadRun();
    if (left) addScore(loadName(), left.earned, left.orchard + 1); // a harvest left behind still counts
    enter(newRun(orchard));
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const now = step(run);
    if (!now.dropped.length) return;
    showDropped(now.dropped, performance.now());
    if (now.end) {
        struck = false;
        finish(now.end);
        return;
    }
    saveRun(run); // so that closing the page does not win the life back
    say(`Dropped! Lives left: ${run.lives}`);
    updateHud();
}

/** One movement of the blade, and whatever comes of it. */
function swing(from, to) {
    const now = slice(run, from.x, from.y, to.x, to.y);
    if (!now.cut.length && !now.end) return;
    showCut(now, Math.atan2(to.y - from.y, to.x - from.x), performance.now());
    if (now.end) {
        struck = !!now.stone;
        healed = now.healed;
        finish(now.end);
        return;
    }
    updateHud();
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    if (how === 'cleared' && !isLast(run.orchard)) {
        saveReached(run.orchard + 2);
        following = newRun(run.orchard + 1, run.score, run.lives);
        saveRun(following);
        showCard('cleared');
        return;
    }
    clearRun();
    mine = addScore(loadName(), run.score, run.orchard + 1);
    signing = mine < 0 ? null : { rank: mine, score: run.score };
    showCard(how === 'cleared' ? 'won' : 'over');
}

/** Puts the name in the box on the new high score. An empty box leaves it as it is. */
function sign() {
    if (signing && nameInput.value.trim()) {
        const name = cleanName(nameInput.value);
        store.set(NAME_KEY, name);
        renameScore(signing.rank, signing.score, name);
    }
    signing = null;
}

function pause() {
    if (screen !== 'playing') return;
    saveRun(run); // the page may be closing
    showCard('paused');
}

function resume() {
    if (screen === 'paused') play(run);
}

function goHome() {
    sign();
    mine = -1;
    if (screen !== 'scores') pick = run.orchard;
    clearEffects();
    showCard('menu');
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

/** A button that ignores presses left over from play. */
function onPress(button, act) {
    button.addEventListener('click', () => { if (!settling()) act(); });
}

onPress(btnStart, () => {
    switch (screen) {
    case 'paused': resume(); break;
    case 'cleared': enter(following); break;
    case 'over': startRun(run.orchard); break;
    case 'won': startRun(0); break;
    default: startRun(pick);
    }
});
onPress(btnContinue, () => {
    const saved = loadRun();
    if (saved) enter(saved);
    else goHome(); // finished or left behind in another tab
});
onPress(btnHome, goHome);
onPress(btnScores, () => showCard('scores'));

function choose(by) {
    pick += by;
    showPick();
}
onPress(byId('btn-back'), () => choose(-1));
onPress(byId('btn-forward'), () => choose(1));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing || settling()) return;
    sign();
    nameForm.hidden = true;
    showScores(true);
    btnStart.focus({ preventScroll: true });
});

// ---------------------------------------------------------------------------
// The blade. One pointer holds it, from wherever on the page it goes down.
// ---------------------------------------------------------------------------

let blade = null;             // { id, x, y }: the pointer that is down, and where on the board it was last

function boardPoint(e) {
    const box = canvas.getBoundingClientRect();
    return { x: ((e.clientX - box.left) * W) / box.width, y: ((e.clientY - box.top) * H) / box.height };
}

function dropBlade() {
    blade = null;
    endStroke(run);
}

window.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing' || blade || e.button > 0) return;
    if (e.target instanceof Element && e.target.closest('button, #tc-bar')) return;
    blade = { id: e.pointerId, ...boardPoint(e) };
    showBlade(blade, performance.now(), true);
});

window.addEventListener('pointermove', (e) => {
    if (!blade || e.pointerId !== blade.id) return;
    if (!e.buttons) { // let go where the page could not see it
        dropBlade();
        return;
    }
    const from = blade;
    blade = { id: e.pointerId, ...boardPoint(e) };
    showBlade(blade, performance.now());
    swing(from, blade);
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => { if (blade && e.pointerId === blade.id) dropBlade(); });
}

// ---------------------------------------------------------------------------
// Keys. The touch button for pausing sends the same one.
// ---------------------------------------------------------------------------

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (settling()) {
        // Keys pressed during play are not part of a name, nor an answer.
        if (e.key !== 'Tab') e.preventDefault();
        return;
    }
    if (e.target === nameInput) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (e.repeat) return;
        if (screen === 'playing') pause();
        else if (screen === 'paused') resume();
    } else if (screen !== 'playing' && (e.key === ' ' || e.key === 'Enter')) {
        if (e.target instanceof HTMLButtonElement) return; // the button answers itself
        e.preventDefault();
        if (!e.repeat) overlay.querySelector('.primary').click(); // the focus has wandered off the card
    }
});

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_BOARD = 1100;

/**
 * Gives the board the largest size there is room for. On a phone held upright the
 * pause button gets a strip along the bottom; held sideways the board goes beside it.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const { style } = document.body;
    style.paddingBottom = '';
    let side = 0;
    if (bar && window.innerWidth <= window.innerHeight) {
        style.paddingBottom = `${bar.offsetHeight}px`;
    } else if (bar) {
        // Both sides alike, so that the board stays in the middle.
        side = 6 + Math.max(...[...bar.children].map((el) => {
            const r = el.getBoundingClientRect();
            return Math.min(r.right, window.innerWidth - r.left);
        }));
    }
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - Math.max(2 * side, num(body.paddingLeft) + num(body.paddingRight));
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom) - (game.offsetHeight - canvas.offsetHeight);
    const size = Math.max(120, Math.floor(Math.min(MAX_BOARD, roomW, roomH)));
    game.style.setProperty('--view', `${size}px`);

    // Real device pixels, so that it is sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(size * ratio);
    canvas.height = canvas.width;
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

let owed = 0;                 // time gone by that the simulation has yet to catch up with
let lastFrame = 0;

function frame(time) {
    const dt = Math.min(0.05, Math.max(0, (time - lastFrame) / 1000));
    lastFrame = time;
    if (screen === 'playing' && autoRun) {
        for (owed += dt; owed >= DT && screen === 'playing'; owed -= DT) tick();
    }
    if (screen !== 'playing') owed = 0;
    maybeFit();
    draw(run, performance.now());
    requestAnimationFrame(frame);
}

showCard('menu');
requestAnimationFrame(frame);
