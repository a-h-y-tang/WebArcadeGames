// Conies in the Rocks: the figures, the cards, input, fitting the screen and the main loop.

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
let pick = loadReached() - 1; // the rock chosen on the menu, from 0
let following = null;         // the run that waits behind the card of a cleared rock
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
    setText('rock', `${run.rock + 1}/${ROCKS.length}`);
    setText('fed', `${run.fed}/${ROCKS[run.rock].goal}`);
    setText('time', Math.ceil(run.left));
    byId('fed').classList.toggle('met', goalMet(run));
    byId('time').classList.toggle('late', run.left <= 5);
}

const say = (text) => setText('live', text);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

// The time can run out in the middle of a toss. Presses in the first moment after
// that are left over from play, so they are ignored.
const SETTLE_MS = 500;
let endedAt = -Infinity;
const settling = () => performance.now() - endedAt < SETTLE_MS;

// The reference stays in one piece when the line wraps.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;
const TITLE = { verse: '… and the rocks for the conies.', ref: 'Psalm 104:18' };
const HOME = { verse: 'Thou openest thine hand, and satisfiest the desire of every living thing.', ref: 'Psalm 145:16' };

/** How the round went, for the cards that follow one. */
function result() {
    const { goal, name } = ROCKS[run.rock];
    if (!goalMet(run)) return `You fed ${run.fed} of ${goal} at rock ${run.rock + 1}, ${name}.`;
    const bonus = noneHungry(run) ? ` None went in hungry: ${FULL_POINTS} more!` : '';
    return `You fed ${run.fed}, and ${goal} were enough.${bonus}`;
}

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const rock = ROCKS[run.rock];
    const score = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(rock), sub: `Rock ${run.rock + 1}, ${rock.name}`, action: 'Resume' };
    case 'cleared':
        return { title: rock.name, verse: quote(rock), score, sub: result(), action: `On to rock ${run.rock + 2}` };
    case 'over':
        return { title: 'Time is up', score, sub: result(), action: 'Try again' };
    case 'won':
        return { title: 'All are fed!', verse: quote(HOME), score, sub: result(), action: 'Play again' };
    default:
        return {
            title: 'Conies in the Rocks',
            verse: quote(TITLE),
            sub: 'Hungry conies look out of the clefts. Toss each one a handful of green before it ducks back in. Feed enough of them in 30 seconds to go on to the next rock.',
            action: 'Start',
        };
    }
}

function showCard(name) {
    screen = name;
    document.body.classList.remove('playing');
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
        for (const text of [i + 1, s.name, s.score, s.rock]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = clamp(pick, 0, last);
    setText('pick-name', `${pick + 1}. ${ROCKS[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the rock behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a journey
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

/** Plays a rock from the beginning of its round. */
function enter(next) {
    saveRun(next);
    clearEffects();
    play(next);
    const { name, goal } = ROCKS[run.rock];
    say(`Rock ${run.rock + 1}, ${name}. Feed ${goal}.`);
}

function startRun(rock) {
    const left = loadRun();
    if (left) addScore(loadName(), left.earned, left.rock + 1); // a journey left behind still counts
    enter(newRun(rock));
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const now = step(run);
    for (const i of now.hungry) showHungry(i, performance.now());
    if (now.end) finish(now.end);
}

/** Tosses a handful at a cleft, whether or not a cony is there. */
function toss(i) {
    if (screen !== 'playing') return;
    const met = goalMet(run);
    const taken = feed(run, i);
    showToss(i, taken, performance.now());
    if (!taken) return;
    if (!met && goalMet(run)) {
        showGoal(performance.now());
        say('Enough are fed. Feed more until the time is up.');
    }
    updateHud();
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    if (how === 'cleared' && !isLast(run.rock)) {
        saveReached(run.rock + 2);
        following = newRun(run.rock + 1, run.score);
        saveRun(following);
        showCard('cleared');
        return;
    }
    clearRun();
    mine = addScore(loadName(), run.score, run.rock + 1);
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

/** A pause is not for looking round at leisure. */
const coniesShown = () => screen !== 'paused';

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
    if (screen !== 'scores') pick = run.rock;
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
    case 'over': startRun(run.rock); break;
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
// Pressing a cleft. It counts as the finger goes down, and every finger counts.
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const box = canvas.getBoundingClientRect();
    toss(cleftAt(((e.clientX - box.left) * W) / box.width, ((e.clientY - box.top) * H) / box.height));
});

// ---------------------------------------------------------------------------
// Keys. The touch button for pausing sends the same one.
// ---------------------------------------------------------------------------

/** The number on a key, 1 to 9, or 0. By its place too, since a French number row types other signs. */
const numberOf = (e) => Number(/^[1-9]$/.test(e.key) ? e.key : (/^(?:Digit|Numpad)([1-9])$/.exec(e.code) || [0, 0])[1]);

const held = new Set();       // keys that went down during play and have not come up since
document.addEventListener('keyup', (e) => held.delete(e.key));
window.addEventListener('blur', () => held.clear());

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === 'playing' && !e.repeat) held.add(e.key);
    else if (e.repeat && screen !== 'playing' && held.has(e.key)) {
        e.preventDefault(); // or a key still down from play would write itself into the name
        return;
    }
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
    } else if (screen === 'playing' && numberOf(e)) {
        if (!e.repeat) toss(numberOf(e) - 1);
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
    if (screen === 'playing') updateHud();
    maybeFit();
    draw(run, performance.now(), coniesShown());
    requestAnimationFrame(frame);
}

showCard('menu');
requestAnimationFrame(frame);
