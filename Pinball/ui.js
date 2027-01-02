// Pinball: the header, the cards, input and the main loop.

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

let run = newRun(0);          // the table on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the table chosen on the menu, from 0
let signing = null;           // { rank, score }: a new top five score waiting for its name
let mine = -1;                // the row of the high score list this run has just taken
let ready = 0;                // seconds before a ball in play moves on after a pause
let autoRun = true;           // the tests turn this off to move the clock themselves

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

let best = loadBest();        // read from storage only when it may have changed

function updateHud() {
    setText('score', run.score);
    setText('best', Math.max(best, run.score));
    setText('balls', run.balls);
    setText('lamps', lampsLeft(run));
    setText('table', `${run.table + 1}/${TABLES.length}`);
    setText('table-name', TABLES[run.table].name);
}

const say = (text) => setText('live', text);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

// Play ends while the player is still at the flippers. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 700;
let endedAt = -Infinity;
const settling = () => performance.now() - endedAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const PRAISE = { verse: 'Praise ye him, sun and moon: praise him, all ye stars of light.', ref: 'Psalm 148:3' };
const AMEN = { verse: 'Let every thing that hath breath praise the LORD. Praise ye the LORD.', ref: 'Psalm 150:6' };

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const table = TABLES[run.table];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(table), sub: `Table ${run.table + 1}, ${table.name}`, action: 'Resume' };
    case 'cleared':
        return {
            title: `Table ${run.table + 1} is alight!`,
            verse: quote(table),
            score: points,
            sub: `${CLEAR_POINTS * (run.table + 1)} points for lighting ${table.name}`
                + (run.balls < MAX_BALLS ? ', and one more ball.' : '.'),
            action: `On to ${TABLES[run.table + 1].name}`,
        };
    case 'over': {
        const left = lampsLeft(run);
        return {
            title: 'The last ball is down',
            score: points,
            sub: `${left} ${left === 1 ? 'lamp was' : 'lamps were'} still dark on table ${run.table + 1}, ${table.name}.`,
            action: 'Try again',
        };
    }
    case 'won':
        return { title: 'Every lamp is lit!', verse: quote(AMEN), score: points, sub: 'All twelve tables are alight, from the heights to the children.', action: 'Play again' };
    default:
        return {
            title: 'Pinball',
            verse: quote(PRAISE),
            sub: 'Roll the ball over every lamp to light the table. Space sends the ball up and the arrow keys work the flippers.',
            action: 'Start',
        };
    }
}

function showCard(name) {
    screen = name;
    letGo();
    const saved = name === 'menu' && loadRun();
    best = loadBest();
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
        for (const text of [i + 1, s.name, s.score, s.table]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = Math.max(0, Math.min(last, pick));
    setText('pick-name', `${pick + 1}. ${TABLES[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the table behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a run
// ---------------------------------------------------------------------------

const READY = 0.8;

function play(next) {
    run = next;
    screen = 'playing';
    sign();
    mine = -1;
    best = loadBest();
    clearEffects();
    overlay.hidden = true;
    game.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the game
    wakeSound();
    updateHud();
    ready = run.ball.held ? 0 : READY;
    const { name } = TABLES[run.table];
    showBanner(ready ? 'Ready' : name);
    say(`Table ${run.table + 1}, ${name}. Lamps to light: ${lampsLeft(run)}`);
}

function startRun(table) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.table + 1); // a run left behind still counts
    const next = newRun(table);
    saveRun(next);
    play(next);
}

function shoot() {
    if (!launch(run)) return;
    sounds.launch();
    saveRun(run);
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    const did = step(run);
    const { bumpers, slings, lamps, lost, saved, end } = did;
    if (!bumpers.length && !slings.length && !lamps.length && !lost && !saved) return;

    showHits(run.table, did);
    bumpers.forEach(sounds.bumper);
    if (slings.length) sounds.sling();
    if (lamps.length) sounds.lamp(run.lit.length - lampsLeft(run));
    if (end) {
        finish(end);
        return;
    }
    updateHud();
    if (lamps.length || lost || saved) saveRun(run);
    if (lamps.length) say(`Lamps to light: ${lampsLeft(run)}`);
    if (saved) {
        showBanner('Ball saved!');
        say('Ball saved. Launch it again');
    } else if (lost) {
        sounds.lost();
        showBanner(run.balls === 1 ? 'Last ball' : `${run.balls} balls left`);
        say(`Ball lost. Balls: ${run.balls}`);
    }
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    endedAt = performance.now();
    if (how === 'over') sounds.lost();
    else sounds.cleared();
    if (how === 'cleared') {
        saveReached(run.table + 2);
        saveRun(nextRun(run));
    } else {
        clearRun();
        mine = addScore(loadName(), run.score, run.table + 1);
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
    if (screen !== 'scores') pick = run.table;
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
    case 'cleared': play(nextRun(run)); break;
    case 'over': startRun(run.table); break;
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

function showSound() {
    btnSound.setAttribute('aria-pressed', !muted);
}
onPress(btnSound, () => {
    muted = !muted;
    saveMute(muted);
    wakeSound();
    showSound();
    btnSound.blur(); // so Space goes on launching the ball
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
// The flippers and the plunger
// ---------------------------------------------------------------------------

const FLIPPER_KEYS = { ArrowLeft: 'left', z: 'left', a: 'left', ArrowRight: 'right', '/': 'right', l: 'right', d: 'right' };
const LAUNCH_KEYS = [' ', 'Enter', 'ArrowUp'];

// Every key and finger that is holding a flipper up. It drops when the last lets go.
const holding = new Map();

function setFlippers() {
    const sides = [...holding.values()];
    for (const side of ['left', 'right']) {
        const up = sides.includes(side);
        if (up && !run.held[side]) sounds.flipper();
        run.held[side] = up;
    }
}

function hold(by, side) {
    holding.set(by, side);
    setFlippers();
}

function release(by) {
    if (holding.delete(by)) setFlippers();
}

function letGo() {
    holding.clear();
    setFlippers();
}

// The whole window is the button, not just the table, so that thumbs can rest beside it.
game.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing' || e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    if (run.ball.held) {
        shoot();
        return;
    }
    game.setPointerCapture(e.pointerId); // so a mouse let go outside the window still counts
    const box = canvas.getBoundingClientRect();
    hold(e.pointerId, e.clientX < box.left + view.width / 2 ? 'left' : 'right');
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => release(e.pointerId));
game.addEventListener('contextmenu', (e) => e.preventDefault()); // a long hold on a phone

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
    } else if (screen === 'playing' && Object.hasOwn(FLIPPER_KEYS, key)) {
        e.preventDefault();
        if (!e.repeat) hold(e.code, FLIPPER_KEYS[key]);
    } else if (LAUNCH_KEYS.includes(key)) {
        if (e.target instanceof HTMLButtonElement && key !== 'ArrowUp') {
            if (e.repeat) e.preventDefault(); // not a key still held from before
            return; // the button answers itself
        }
        if (screen !== 'playing' && key === 'ArrowUp') return; // scrolls the card
        e.preventDefault();
        if (e.repeat) return;
        if (screen === 'playing') shoot();
        else overlay.querySelector('.primary').click(); // the focus has wandered off the card
    }
});
document.addEventListener('keyup', (e) => release(e.code));

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// There is one saved run. If another tab has moved it on or begun a new one, the
// run here is out of date: give it up, or it would be scored twice.
window.addEventListener('storage', (e) => {
    if (e.key === SAVE_KEY && ['menu', 'playing', 'paused', 'cleared'].includes(screen)) goHome();
});
window.addEventListener('pagehide', () => { if (screen === 'playing') saveRun(run); });

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let owed = 0; // time gone by that the simulation has yet to catch up with

function frame(time) {
    const dt = Math.min(0.05, Math.max(0, (time - now) / 1000));
    now = time;
    if (screen === 'playing' && autoRun) {
        if (ready > 0) ready -= dt;
        else owed += dt;
        for (; owed >= DT && screen === 'playing'; owed -= DT) tick();
    }
    if (screen !== 'playing') owed = 0;
    fitCanvas();
    draw(run);
    requestAnimationFrame(frame);
}

showSound();
showCard('menu');
requestAnimationFrame(frame);
