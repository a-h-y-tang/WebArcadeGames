// Count the Cost: the header, the cards, input and the main loop.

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

let run = newRun(0);       // the tower on the board
let screen = 'menu';       // 'menu' | 'scores' | 'playing' | 'paused' | 'over' | 'won'
let pick = loadReached() - 1; // the storey chosen on the menu, from 0
let signing = null;        // { rank, score }: a new top five score waiting for its name
let autoSlide = true;      // the tests turn this off to place the block themselves

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    const storey = STOREYS[run.stage];
    setText('score', run.score);
    setText('best', Math.max(loadBest(), run.score));
    setText('lives', run.lives);
    setText('storey', `${run.stage + 1}/${STOREYS.length}`);
    setText('courses', `${run.placed}/${storey.courses}`);
    setText('storey-name', storey.name);
}

const say = (text) => setText('live', text);

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

// Play can end between a player's press and its landing. Presses in the first
// moment after that are left over from play, so they are ignored.
const SETTLE_MS = 500;
let endedAt = -Infinity;
const settling = () => performance.now() - endedAt < SETTLE_MS;

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const GOAL = {
    verse: 'Which of you, intending to build a tower, sitteth not down first, and counteth the cost, whether he have sufficient to finish it?',
    ref: 'Luke 14:28',
};
const FINISHED = { verse: 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.', ref: 'Proverbs 18:10' };

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const storey = STOREYS[run.stage];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(storey), sub: `Storey ${run.stage + 1}, ${storey.name}`, action: 'Resume' };
    case 'over':
        return { title: 'The work rests here', score: points, sub: `You built up to storey ${run.stage + 1}, ${storey.name}.`, action: 'Build again' };
    case 'won':
        return { title: 'The tower is finished!', score: points, sub: quote(FINISHED), action: 'Build again' };
    default:
        return {
            title: 'Count the Cost',
            verse: quote(GOAL),
            sub: 'Press Space, click or tap to drop each block on the tower. What hangs over is cut away; three misses end the work.',
            action: 'Start building',
        };
    }
}

function showCard(name) {
    screen = name;
    const saved = name === 'menu' && loadRun();
    const { title, verse = '', score = '', sub, action = '' } = cardText();
    setText('overlay-title', title);
    setText('overlay-verse', verse);
    setText('overlay-score', score);
    setText('overlay-sub', sub);

    btnContinue.hidden = !saved;
    btnStart.hidden = !action;
    btnStart.textContent = saved ? 'New tower' : action;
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
        for (const text of [i + 1, s.name, s.score, s.storey]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = Math.max(0, Math.min(last, pick));
    setText('pick-name', `${pick + 1}. ${STOREYS[pick].name}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun(pick); // the tower behind the menu
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a run
// ---------------------------------------------------------------------------

let mine = -1; // the row of the high score list this run has just taken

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
    showBanner(STOREYS[run.stage].name);
    say(`Storey ${run.stage + 1}, ${STOREYS[run.stage].name}`);
}

function startRun(stage) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.stage + 1); // a tower left behind still counts
    const next = newRun(stage);
    saveRun(next);
    play(next);
}

function dropBlock() {
    const row = run.tower.length;
    const result = drop(run, lastFrame);
    showDrop(result, row, run.tower.at(-1));
    if (result.end) {
        finish(result.end);
        return;
    }
    saveRun(run);
    updateHud();
    if (result.storeyDone) {
        saveReached(run.stage + 1);
        showBanner(STOREYS[run.stage].name);
        say(`Storey ${run.stage + 1}, ${STOREYS[run.stage].name}`);
    } else if (result.kind === 'missed') {
        say(`Missed. Lives left: ${run.lives}`);
    }
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(how) {
    clearRun();
    endedAt = performance.now();
    mine = addScore(loadName(), run.score, run.stage + 1);
    signing = mine < 0 ? null : { rank: mine, score: run.score };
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
    if (screen !== 'scores') pick = run.stage;
    clearEffects();
    showCard('menu');
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** A button that ignores presses left over from play. */
function onPress(button, act) {
    button.addEventListener('click', (e) => { if (!settling()) act(e); });
}

onPress(btnStart, () => {
    if (screen === 'paused') resume();
    // After a loss, the same storey again; after the last one, from the ground.
    else startRun({ menu: pick, over: run.stage, won: 0 }[screen]);
});
onPress(btnContinue, () => {
    const saved = loadRun();
    if (saved) play(saved);
    else goHome(); // finished or left behind in another tab
});
onPress(btnHome, goHome);
onPress(btnScores, () => showCard('scores'));
onPress(byId('btn-pause'), pause);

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

canvas.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing' || e.button !== 0) return;
    e.preventDefault();
    dropBlock();
});

const DROP_KEYS = [' ', 'Enter', 'ArrowDown'];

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
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (key === 'p' || key === 'Escape') {
        if (e.repeat) return;
        if (screen === 'playing') pause();
        else if (screen === 'paused') resume();
    } else if (DROP_KEYS.includes(key) && screen === 'playing') {
        if (e.target === byId('btn-pause') && key !== 'ArrowDown') return; // the button answers itself
        e.preventDefault();
        if (!e.repeat) dropBlock();
    } else if ((key === ' ' || key === 'Enter') && screen !== 'playing') {
        if (e.target instanceof HTMLButtonElement) {
            if (e.repeat) e.preventDefault(); // not a key still held from before
            return;
        }
        // The focus has wandered off the card: the main button answers.
        e.preventDefault();
        if (!e.repeat) overlay.querySelector('.primary').click();
    }
});

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastFrame = 1 / 60; // how long the last frame took, in seconds

function frame(time) {
    const dt = Math.min(0.05, Math.max(0, (time - now) / 1000));
    now = time;
    if (dt > 0) lastFrame = dt;
    if (screen === 'playing' && autoSlide) slide(run, dt);
    fitCanvas();
    draw(run, screen === 'playing' || screen === 'paused');
    requestAnimationFrame(frame);
}

showCard('menu');
requestAnimationFrame(frame);
