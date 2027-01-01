// Marble Shooter: the header, the cards, input and the main loop.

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

let run = newRun(0);          // the board on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the stage chosen on the menu, from 0
let following = null;         // the run that waits behind the card of a cleared stage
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
    setText('best', Math.max(loadBest(), run.score));
    setText('marbles', marblesLeft(run));
    setText('stage', `${run.stage + 1}/${STAGES.length}`);
    setText('stage-name', STAGES[run.stage].name);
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

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const PREPARED = {
    verse: 'I have prepared with all my might for the house of my God … all manner of precious stones, and marble stones in abundance.',
    ref: '1 Chronicles 29:2',
};
const FILLED = { verse: 'For the glory of the LORD had filled the house of the LORD.', ref: '1 Kings 8:11' };

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const stage = STAGES[run.stage];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(stage), sub: `Stage ${run.stage + 1}, ${stage.name}`, action: 'Resume' };
    case 'cleared':
        return {
            title: `Stage ${run.stage + 1} cleared!`,
            verse: quote(stage),
            score: points,
            sub: `${stage.name}: every marble gathered.`,
            action: `On to stage ${run.stage + 2}`,
        };
    case 'over': {
        const left = marblesLeft(run);
        return {
            title: 'Into the pit',
            score: points,
            sub: `${left} ${left === 1 ? 'marble was' : 'marbles were'} left at stage ${run.stage + 1}, ${stage.name}.`,
            action: 'Try again',
        };
    }
    case 'won':
        return { title: 'The house is finished!', verse: quote(FILLED), score: points, sub: 'Every marble gathered, at all twelve stages.', action: 'Play again' };
    default:
        return {
            title: 'Marble Shooter',
            verse: quote(PREPARED),
            sub: 'King David’s marbles are rolling away! Point and click to send a marble into the line. Three alike pop. Clear them all before the first one drops into the pit.',
            action: 'Start',
        };
    }
}

function showCard(name) {
    screen = name;
    letGo();
    const saved = name === 'menu' && loadRun();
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
    if (name === 'menu') showPick();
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
        for (const text of [i + 1, s.name, s.score, s.stage]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = Math.max(0, Math.min(last, pick));
    setText('pick-name', `${pick + 1}. ${STAGES[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the board behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a run
// ---------------------------------------------------------------------------

function play(next) {
    run = next;
    screen = 'playing';
    sign();
    mine = -1;
    clearEffects();
    overlay.hidden = true;
    game.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    updateHud();
    const { name } = STAGES[run.stage];
    showBanner(name);
    say(`Stage ${run.stage + 1}, ${name}. Marbles: ${marblesLeft(run)}`);
}

function startRun(stage) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.stage + 1); // a run left behind still counts
    const next = newRun(stage);
    saveRun(next);
    play(next);
}

function shoot() {
    if (screen !== 'playing') return;
    fire(run);
    saveRun(run);
}

function swapMarbles() {
    if (screen !== 'playing') return;
    swap(run);
    saveRun(run);
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const happened = step(run);
    if (happened.landed.length || happened.pops.length) showStep(run, happened);
    if (happened.end) {
        finish(happened.end);
        return;
    }
    if (happened.landed.length || happened.pops.length) {
        saveRun(run);
        updateHud();
    }
    if (happened.pops.length) say(`Score ${run.score}. Marbles left: ${marblesLeft(run)}`);
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    const last = run.stage === STAGES.length - 1;
    if (how === 'cleared' && !last) {
        saveReached(run.stage + 2);
        following = newRun(run.stage + 1, run.score);
        saveRun(following);
        showCard('cleared');
        return;
    }
    clearRun();
    mine = addScore(loadName(), run.score, run.stage + 1);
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
    saveRun(run);
    showCard('paused');
}

function resume() {
    if (screen === 'paused') play(run);
}

function goHome() {
    sign();
    mine = -1;
    if (screen !== 'scores') pick = run.stage;
    clearEffects();
    showCard('menu');
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

/** A button that ignores presses left over from play. */
function onPress(button, act) {
    button.addEventListener('click', (e) => { if (!settling()) act(e); });
}

onPress(btnStart, () => {
    switch (screen) {
    case 'paused': resume(); break;
    case 'cleared': play(following); break;
    case 'over': startRun(run.stage); break;
    case 'won': startRun(0); break;
    default: startRun(pick);
    }
});
onPress(btnContinue, () => {
    const saved = loadRun();
    if (saved) play(saved);
    else goHome(); // finished or left behind in another tab
});
onPress(btnHome, goHome);
onPress(btnScores, () => showCard('scores'));
onPress(byId('btn-pause'), pause);
onPress(byId('btn-swap'), () => {
    swapMarbles();
    byId('btn-swap').blur(); // so that Space fires again
});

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
// Aiming and firing
// ---------------------------------------------------------------------------

const NUDGE = 0.02;           // radians for one press of a key
const SWEEP = 2.2;            // radians a second once it is held
const SWEEP_AFTER = 0.18;     // seconds
const TURN_KEYS = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };
const TOUCH_R = SHOOTER_R + 14; // a press this near the middle is on the shooter itself

let turning = null;           // { key, held }: the turning key that is down
let finger = null;            // { id, tap }: the finger that is aiming; `tap` while it has not left the shooter

function letGo() {
    turning = null;
    finger = null;
}

function turn(dt) {
    if (!turning) return;
    turning.held += dt;
    if (turning.held > SWEEP_AFTER) run.aim += TURN_KEYS[turning.key] * SWEEP * dt;
}

/** Aims at the pointer. False if it is on the shooter, which is no direction at all. */
function pointAt(e) {
    const { x, y } = toBoard(e.clientX, e.clientY);
    if (Math.hypot(x - W / 2, y - H / 2) < TOUCH_R) return false;
    aimAt(run, x, y);
    return true;
}

// A mouse fires as it is pressed. A finger hides what it points at, so it aims
// for as long as it is down and fires when it lifts.
canvas.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing' || e.button !== 0 || finger) return;
    e.preventDefault();
    const away = pointAt(e);
    if (e.pointerType === 'mouse') {
        if (away) shoot();
        else swapMarbles();
        return;
    }
    finger = { id: e.pointerId, tap: !away };
    canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
    if (screen !== 'playing') return;
    if (finger ? finger.id === e.pointerId : e.pointerType === 'mouse') {
        if (pointAt(e) && finger) finger.tap = false;
    }
});
canvas.addEventListener('pointerup', (e) => {
    if (finger?.id !== e.pointerId) return;
    const { tap } = finger;
    finger = null;
    if (pointAt(e)) shoot();
    else if (tap) swapMarbles();
});
canvas.addEventListener('pointercancel', (e) => { if (finger?.id === e.pointerId) finger = null; });

const keyOf = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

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
    } else if (screen === 'playing' && Object.hasOwn(TURN_KEYS, key)) {
        e.preventDefault();
        if (e.repeat) return;
        turning = { key, held: 0 };
        run.aim += TURN_KEYS[key] * NUDGE;
    } else if (screen === 'playing' && key === 's') {
        if (!e.repeat) swapMarbles();
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) {
            if (e.repeat) e.preventDefault(); // not a key still held from before
            return; // the button answers itself
        }
        e.preventDefault();
        if (e.repeat) return;
        if (screen === 'playing') shoot();
        else overlay.querySelector('.primary').click(); // the focus has wandered off the card
    }
});
document.addEventListener('keyup', (e) => { if (turning && turning.key === keyOf(e)) turning = null; });

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', pause);

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let owed = 0;       // time gone by that the simulation has yet to catch up with
let lastFrame = 0;

function frame(time) {
    const dt = Math.min(0.05, Math.max(0, (time - lastFrame) / 1000));
    lastFrame = time;
    if (screen === 'playing') {
        turn(dt);
        owed += autoRun ? dt : 0;
        for (; owed >= DT && screen === 'playing'; owed -= DT) tick();
    }
    if (screen !== 'playing') owed = 0;
    draw(run, time, screen === 'playing' || screen === 'paused');
    requestAnimationFrame(frame);
}

showCard('menu');
requestAnimationFrame(frame);
