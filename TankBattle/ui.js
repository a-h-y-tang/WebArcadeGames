// Boar out of the Wood: the figures, the cards, input, fitting the screen and the main loop.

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

let run = newRun(0);          // the journey on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the field chosen on the menu, from 0
let following = null;         // the run that waits behind the card of a cleared field
let gained = false;           // whether the field just cleared gave a life
let ending = 'hurt';          // how the last game was lost: a key of ENDINGS
let best = 0;                 // of the scores in the list; read when a card is shown, not at every step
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
    setText('field', `${run.field + 1}/${FIELDS.length}`);
    setText('lives', run.lives);
    setText('boars', run.left);
}

const say = (text) => setText('live', text);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

// Play can end while the player is still pressing. Presses in the first moment
// after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
let endedAt = -Infinity;
const settling = () => performance.now() - endedAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;
const PSALM = { verse: 'The boar out of the wood doth waste it, and the wild beast of the field doth devour it.', ref: 'Psalm 80:13' };
const PRAYER = { verse: 'Look down from heaven, and behold, and visit this vine.', ref: 'Psalm 80:14' };
const PROMISE = { verse: 'But they shall sit every man under his vine and under his fig tree; and none shall make them afraid.', ref: 'Micah 4:4' };

/** What a cleared field was worth, and the life that may come with it. */
function reward() {
    const parts = [`${hedgePoints(run)} for the hedge still standing`];
    if (isLast(run.field)) parts.push(`${run.lives * LIFE_POINTS} for your lives`);
    return `${parts.join(', ')}.${gained ? ' You have one more life!' : ''}`;
}

const ENDINGS = {
    hurt: { title: 'Out of lives', why: 'The clods were too many.' },
    wasted: { title: 'The vine is laid waste', why: 'A clod reached the vine.' },
    own: { title: 'The vine is laid waste', why: 'It was your own stone that hit the vine.' },
};

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const field = FIELDS[run.field];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(field), sub: `Field ${run.field + 1}, ${field.name}`, action: 'Resume' };
    case 'cleared':
        return { title: `${field.name}: clear!`, verse: quote(field), score: points, sub: reward(), action: `On to field ${run.field + 2}` };
    case 'over':
        return {
            title: ENDINGS[ending].title,
            verse: quote(PRAYER),
            score: points,
            sub: `${ENDINGS[ending].why} You reached field ${run.field + 1}, ${field.name}.`,
            action: 'Try again',
        };
    case 'won':
        return { title: 'None shall make them afraid', verse: quote(PROMISE), score: points, sub: reward(), action: 'Play again' };
    default:
        return {
            title: 'Boar out of the Wood',
            verse: quote(PSALM),
            sub: 'Keep the vine at the foot of the field. Sling stones at the boars and send them back to the wood. Hedge breaks, stone does not, and nothing must hit the vine: not their clods, and not your stones.',
            action: 'Start',
        };
    }
}

function showCard(name) {
    screen = name;
    letGo();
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
        for (const text of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = clamp(pick, 0, last);
    setText('pick-name', `${pick + 1}. ${FIELDS[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the field behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a journey
// ---------------------------------------------------------------------------

function play(next) {
    sign();
    run = next;
    screen = 'playing';
    mine = -1;
    overlay.hidden = true;
    game.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    updateHud();
}

/** A field at its beginning, with boars that come as they will. */
const journey = ({ field, score, lives }) => newRun(field, score, lives, Math.random() * 2 ** 32);

/** Plays a field from its beginning. */
function enter(next) {
    saveRun(next);
    clearEffects();
    play(next);
    const { name } = FIELDS[run.field];
    showBanner(name, performance.now());
    say(`Field ${run.field + 1}, ${name}`);
}

function startRun(field) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.field + 1); // a journey left behind still counts
    enter(journey({ field }));
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const now = step(run, readInput());
    showStep(now, run, performance.now());
    if (now.end) {
        gained = now.gained;
        finish(now.end);
        return;
    }
    if (now.hurt) {
        saveRun(run); // so that closing the page does not win the life back
        say(`Hit! Lives left: ${run.lives}`);
    }
    updateHud();
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    if (how === 'cleared' && !isLast(run.field)) {
        saveReached(run.field + 2);
        following = journey({ field: run.field + 1, score: run.score, lives: run.lives });
        saveRun(following);
        showCard('cleared');
        return;
    }
    clearRun();
    ending = how;
    mine = addScore(loadName(), run.score, run.field + 1);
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
    if (screen === 'playing') showCard('paused');
}

function resume() {
    if (screen === 'paused') play(run);
}

function goHome() {
    sign();
    mine = -1;
    if (screen !== 'scores') pick = run.field;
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
    case 'over': startRun(run.field); break;
    case 'won': startRun(0); break;
    default: startRun(pick);
    }
});
onPress(btnContinue, () => {
    const saved = loadRun();
    if (saved) enter(journey(saved));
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
// Keys. The touch buttons send the same ones.
// ---------------------------------------------------------------------------

const WALKS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
};
const SLING = ' ';
let held = [];                // the keys of play that are down, oldest first
let tapped = null;            // the last way pressed since the last step, however briefly
let slung = false;            // and whether the sling was

function letGo() {
    held = [];
    tapped = null;
    slung = false;
}

function readInput() {
    const way = held.findLast((key) => WALKS[key]); // the latest wins
    const input = { dir: tapped || (way ? WALKS[way] : null), fire: slung || held.includes(SLING) };
    tapped = null;
    slung = false;
    return input;
}

// Filling in a form by itself, some browsers send key events without a key.
const keyOf = ({ key = '' }) => (key.length === 1 ? key.toLowerCase() : key);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (settling()) {
        // Keys still going from play are not part of a name, nor an answer.
        if (e.key !== 'Tab') e.preventDefault();
        return;
    }
    if (e.target === nameInput) {
        if (e.key === 'Enter' && e.repeat) e.preventDefault(); // still held from play
        return;
    }
    const key = keyOf(e);

    if (key === 'p' || key === 'Escape') {
        if (e.repeat) return;
        if (screen === 'playing') pause();
        else if (screen === 'paused') resume();
    } else if (screen === 'playing') {
        if (key !== SLING && !Object.hasOwn(WALKS, key)) return;
        e.preventDefault();
        if (e.repeat || held.includes(key)) return;
        held.push(key);
        if (key === SLING) slung = true;
        else tapped = WALKS[key];
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) {
            if (e.repeat) e.preventDefault(); // not a key still held from before
            return; // the button answers itself
        }
        e.preventDefault();
        if (!e.repeat) overlay.querySelector('.primary').click(); // the focus has wandered off the card
    }
});
document.addEventListener('keyup', (e) => { held = held.filter((key) => key !== keyOf(e)); });

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_BOARD = 960;

/**
 * Gives the board the largest size there is room for. On a phone held upright the
 * touch buttons get a strip along the bottom; held sideways the board goes between them.
 */
function fitBoard() {
    const bar = byId('tc-bar');
    const { style } = document.body;
    style.padding = '';
    if (bar && window.innerWidth <= window.innerHeight) {
        style.paddingBottom = `${bar.offsetHeight}px`;
    } else if (bar) {
        const gap = 6;
        style.paddingLeft = `${bar.firstElementChild.getBoundingClientRect().right + gap}px`;
        style.paddingRight = `${window.innerWidth - bar.lastElementChild.getBoundingClientRect().left + gap}px`;
    }
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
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
