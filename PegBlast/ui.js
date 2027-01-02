// Peg Blast: the header, the cards, input and the main loop.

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
const btnSound = byId('btn-sound');

let run = newRun(0);          // the board on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the call chosen on the menu, from 0
let signing = null;           // { rank, score }: a new top five score waiting for its name
let mine = -1;                // the row of the high score list this run has just taken
let rung = 0;                 // pegs lit by the ball in flight: each rings a note higher
let autoRun = true;           // the tests turn this off to move the clock themselves

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText('score', run.score);
    setText('best', Math.max(loadBest(), run.score));
    setText('balls', run.balls);
    setText('gold', goldLeft(run));
    setText('call', `${run.call + 1}/${CALLS.length}`);
    setText('call-name', CALLS[run.call].name);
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
const PRAISE = { verse: 'Praise him with the sound of the trumpet.', ref: 'Psalm 150:3' };
const JOYFUL = {
    verse: 'Blessed is the people that know the joyful sound: they shall walk, O LORD, in the light of thy countenance.',
    ref: 'Psalm 89:15',
};

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const call = CALLS[run.call];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(call), sub: `Call ${run.call + 1}, ${call.name}`, action: 'Resume' };
    case 'cleared':
        return {
            title: `Call ${run.call + 1} answered!`,
            verse: quote(call),
            score: points,
            sub: `Every gold peg has rung at ${call.name}`
                + (run.balls ? `, with ${CLEAR_BONUS * run.balls} points for the balls in hand.` : ', and with the very last ball!'),
            action: `On to ${CALLS[run.call + 1].name}`,
        };
    case 'over': {
        const left = goldLeft(run);
        return {
            title: 'No balls left',
            score: points,
            sub: `${left} gold ${left === 1 ? 'peg was' : 'pegs were'} still silent at call ${run.call + 1}, ${call.name}.`,
            action: 'Try again',
        };
    }
    case 'won':
        return { title: 'All twelve calls!', verse: quote(JOYFUL), score: points, sub: 'Every gold peg has rung, from Sinai to the last trumpet.', action: 'Play again' };
    default:
        return {
            title: 'Peg Blast',
            verse: quote(PRAISE),
            sub: 'Point and click to send a ball from the horn, and ring every gold peg before you run out. The more gold you have rung, the more each peg is worth. The bucket gives a ball back.',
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
        for (const text of [i + 1, s.name, s.score, s.call]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = Math.max(0, Math.min(last, pick));
    setText('pick-name', `${pick + 1}. ${CALLS[pick].name}`);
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
    const { name } = CALLS[run.call];
    showBanner(name);
    say(`Call ${run.call + 1}, ${name}. Gold pegs: ${goldLeft(run)}`);
}

function startRun(call) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.call + 1); // a run left behind still counts
    const next = newRun(call);
    saveRun(next);
    play(next);
}

function shoot() {
    if (screen !== 'playing' || !fire(run)) return;
    rung = 0;
    playBlast();
    showBlast();
    saveRun(run);
    updateHud();
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const times = multiplier(run);
    const happened = step(run);
    if (!happened) return;
    showHits(happened.hits);
    for (const { type } of happened.hits) playRing(rung++, type);
    if (happened.end) {
        finish(happened.end);
        return;
    }
    saveRun(run);
    updateHud();
    if (happened.shot) {
        const back = happened.shot === 'caught' ? 'The bucket caught it. ' : '';
        say(`${back}Balls: ${run.balls}. Gold pegs left: ${goldLeft(run)}`);
        if (back) showBanner('Ball back!');
    } else if (multiplier(run) > times) {
        say(`Points times ${multiplier(run)}`);
        showBanner(`Points ×${multiplier(run)}`);
    }
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    if (how === 'cleared') {
        saveReached(run.call + 2);
        playFanfare();
        saveRun(newRun(run.call + 1, run.score));
    } else {
        if (how === 'won') playFanfare();
        clearRun();
        mine = addScore(loadName(), run.score, run.call + 1);
        signing = mine < 0 ? null : { rank: mine, score: run.score };
    }
    showCard(how);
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
    if (screen !== 'scores') pick = run.call;
    clearEffects();
    showCard('menu');
}

function showSound() {
    btnSound.textContent = `Sound: ${loadSound() ? 'on' : 'off'}`;
}

function switchSound() {
    saveSound(!loadSound());
    showSound();
    say(btnSound.textContent);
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
    case 'cleared': play(newRun(run.call + 1, run.score)); break;
    case 'over': startRun(run.call); break;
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
onPress(btnSound, switchSound);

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
const SWEEP = 1.3;            // radians a second once it is held
const SWEEP_AFTER = 0.18;     // seconds
const TURN_KEYS = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };

let turning = null;           // { key, held }: the turning key that is down
let finger = null;            // the pointer that is aiming: it fires when lifted

function letGo() {
    turning = null;
    finger = null;
}

function turn(dt) {
    if (!turning) return;
    turning.held += dt;
    if (turning.held > SWEEP_AFTER) setAim(run, run.aim + TURN_KEYS[turning.key] * SWEEP * dt);
}

function pointAt(e) {
    const { x, y } = toBoard(e.clientX, e.clientY);
    aimAt(run, x, y);
}

canvas.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing' || e.button !== 0 || finger !== null) return;
    e.preventDefault();
    finger = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    pointAt(e);
});
canvas.addEventListener('pointermove', (e) => {
    if (screen !== 'playing') return;
    if (finger === null ? e.pointerType === 'mouse' : finger === e.pointerId) pointAt(e);
});
canvas.addEventListener('pointerup', (e) => {
    if (finger !== e.pointerId || e.button !== 0) return;
    finger = null;
    shoot();
});
canvas.addEventListener('pointercancel', (e) => { if (finger === e.pointerId) finger = null; });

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
    } else if (key === 'm') {
        if (!e.repeat) switchSound();
    } else if (screen === 'playing' && Object.hasOwn(TURN_KEYS, key)) {
        e.preventDefault();
        if (e.repeat) return;
        turning = { key, held: 0 };
        setAim(run, run.aim + TURN_KEYS[key] * NUDGE);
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

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let owed = 0; // time gone by that the simulation has yet to catch up with

function frame(time) {
    const dt = Math.min(0.05, Math.max(0, (time - now) / 1000));
    now = time;
    if (screen === 'playing') {
        turn(dt);
        owed += autoRun ? dt : 0;
        for (; owed >= DT && screen === 'playing'; owed -= DT) tick();
    }
    if (screen !== 'playing') owed = 0;
    fitCanvas();
    draw(run, screen === 'playing' || screen === 'paused');
    requestAnimationFrame(frame);
}

showSound();
showCard('menu');
requestAnimationFrame(frame);
