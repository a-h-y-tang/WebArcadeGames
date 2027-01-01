// Shield of Faith: the figures, the cards, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const game = byId('game');
const hud = game.querySelector('.hud');
const overlay = byId('overlay');
const picker = byId('picker');
const nameForm = byId('name-form');
const nameInput = byId('name-input');
const btnContinue = byId('btn-continue');
const btnStart = byId('btn-start');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');

let run = newRun();           // the journey on show
let screen = 'menu';          // 'menu' | 'scores' | 'playing' | 'paused' | 'cleared' | 'won' | 'over'
let pick = loadReached() - 1; // the place chosen on the menu, from 0
let following = null;         // the run that waits behind the card of a cleared place
let paid = null;              // what the last step said of the place just cleared
let best = 0;                 // of the scores in the list; read when a card is shown, not at every step
let signing = null;           // { rank, score }: a new top five score waiting for its name
let mine = -1;                // the row of the high score list this run has just taken
let autoRun = true;           // the tests turn this off to move the clock themselves

function setText(id, value) {
    const el = byId(id);
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
}

const FEW_RAYS = 5;

function updateHud() {
    setText('score', run.score);
    setText('best', Math.max(best, run.score));
    setText('place', `${run.place + 1}/${PLACES.length}`);
    setText('villages', litCount(run));
    setText('rays', run.rays);
    setText('darts', dartsLeft(run));
    byId('rays').classList.toggle('low', run.rays <= FEW_RAYS);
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
const CALL = { verse: 'Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery darts of the wicked.', ref: 'Ephesians 6:16' };
const COMFORT = { verse: 'Though he fall, he shall not be utterly cast down: for the LORD upholdeth him with his hand.', ref: 'Psalm 37:24' };
const PROMISE = { verse: 'Quenched the violence of fire, escaped the edge of the sword, out of weakness were made strong.', ref: 'Hebrews 11:34' };

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** What a cleared place paid, and the village that may be lit again. */
function reward() {
    const { villages, rays, relit } = paid;
    const sum = `${count(villages, 'village')} still shining: ${villages * VILLAGE_POINTS}. ${count(rays, 'ray')} kept back: ${rays * RAY_POINTS}.`;
    return relit === null ? sum : `${sum} A dark village is lit again!`;
}

/** What each card says. `action` is the main button; without one, Menu is all there is. */
function cardText() {
    const place = PLACES[run.place];
    const points = `${run.score} points`;
    switch (screen) {
    case 'scores':
        return { title: 'High scores', sub: loadScores().length ? '' : 'No scores yet. Yours could be the first!' };
    case 'paused':
        return { title: 'Paused', verse: quote(place), sub: `Place ${run.place + 1}, ${place.name}`, action: 'Resume' };
    case 'cleared':
        return { title: `${capital(place.name)}: kept safe`, verse: quote(place), score: points, sub: reward(), action: `On to place ${run.place + 2}` };
    case 'over':
        return {
            title: 'The lights are out',
            verse: quote(COMFORT),
            score: points,
            sub: `You came as far as place ${run.place + 1}, ${place.name}.`,
            action: 'Try again',
        };
    case 'won':
        return { title: 'Every dart is spent', verse: quote(PROMISE), score: points, sub: `All twelve places are safe. ${reward()}`, action: 'Play again' };
    default:
        return {
            title: 'Shield of Faith',
            verse: quote(CALL),
            sub: 'Touch the sky, and a ray of light opens a shield there. It takes a moment to arrive, so aim ahead of the dart. You have 25 rays for each place. The journey is over when all six villages are dark.',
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
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
        return row;
    }));
}

function showPick() {
    const last = loadReached() - 1;
    pick = clamp(pick, 0, last);
    setText('pick-name', `${pick + 1}. ${capital(PLACES[pick].name)}`);
    // Not `disabled`: that would drop the focus.
    byId('btn-back').setAttribute('aria-disabled', pick === 0);
    byId('btn-forward').setAttribute('aria-disabled', pick === last);
    run = newRun({ place: pick }); // the scene behind the menu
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

/** A place at its beginning, with the darts where chance puts them. */
const journey = ({ place, score, lit }) => newRun({ place, score, lit, seed: Math.random() * 2 ** 32 });

/** Plays a place from its beginning. */
function enter(next) {
    saveRun(next);
    clearEffects();
    play(next);
    const name = capital(PLACES[run.place].name);
    showBanner(name, performance.now());
    say(`Place ${run.place + 1}, ${name}`);
}

function startRun(place) {
    const left = loadRun();
    if (left) addScore(loadName(), left.score, left.place + 1); // a journey left behind still counts
    enter(journey({ place }));
}

/** One step of the clock, and whatever comes of it. */
function tick() {
    moveAim();
    const now = step(run);
    showStep(now, performance.now());
    if (now.end) {
        finish(now);
        return;
    }
    if (now.struck.length) {
        saveRun(run); // so that closing the page does not bring the village back
        say(`A village has gone dark. Villages left: ${litCount(run)}`);
    }
    updateHud();
}

/** The score goes on the list at once, under the last name used; signing it only changes the name. */
function finish(now) {
    endedAt = performance.now();
    const cleared = now.end === 'cleared';
    paid = now;
    if (cleared && !isLast(run.place)) {
        saveReached(run.place + 2);
        following = journey({ ...run, place: run.place + 1 });
        saveRun(following);
        showCard('cleared');
        return;
    }
    clearRun();
    mine = addScore(loadName(), run.score, run.place + 1);
    signing = mine < 0 ? null : { rank: mine, score: run.score };
    showCard(cleared ? 'won' : 'over');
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
    if (screen !== 'scores') pick = run.place;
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
    case 'over': startRun(run.place); break;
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
byId('btn-pause').addEventListener('click', pause);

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
// Aiming: with the mouse, a finger or the keys
// ---------------------------------------------------------------------------

const aim = { x: WIDTH / 2, y: 200 };
let showAim = !window.matchMedia('(pointer: coarse)').matches; // a finger needs no mark to aim with

const AIM_SPEED = 430;
const WAYS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};
const held = new Set();       // the keys for aiming that are down

const letGo = () => held.clear();

function moveAim() {
    let x = 0;
    let y = 0;
    for (const key of held) {
        x += WAYS[key][0];
        y += WAYS[key][1];
    }
    const far = Math.hypot(x, y);
    if (far) Object.assign(aim, inSky(aim.x + (x / far) * AIM_SPEED * DT, aim.y + (y / far) * AIM_SPEED * DT));
}

function shoot() {
    if (screen === 'playing' && raiseShield(run, aim.x, aim.y)) updateHud();
}

function aimAt(e) {
    const box = canvas.getBoundingClientRect();
    Object.assign(aim, inSky(((e.clientX - box.left) / box.width) * WIDTH, ((e.clientY - box.top) / box.height) * HEIGHT));
    showAim = e.pointerType !== 'touch';
}

canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') aimAt(e); });
canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    aimAt(e);
    shoot();
});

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
    } else if (key === ' ' || key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) {
            if (e.repeat) e.preventDefault(); // not a key still held from before
            return; // the button answers itself
        }
        e.preventDefault();
        if (e.repeat) return;
        if (screen !== 'playing') {
            overlay.querySelector('.primary').click(); // the focus has wandered off the card
        } else if (key === ' ') {
            showAim = true;
            shoot();
        }
    } else if (screen === 'playing' && Object.hasOwn(WAYS, key)) {
        e.preventDefault();
        held.add(key);
        showAim = true;
    }
});
document.addEventListener('keyup', (e) => held.delete(keyOf(e)));

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_BOARD = 1200;

/** Gives the field the largest size there is room for beside, or under, the figures. */
function fitBoard() {
    const num = (v) => parseFloat(v) || 0;
    const body = getComputedStyle(document.body);
    const frame = getComputedStyle(game);
    let roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (frame.flexDirection === 'row') roomW -= hud.offsetWidth + num(frame.columnGap);
    else roomH -= game.offsetHeight - canvas.offsetHeight;
    const width = Math.max(120, Math.floor(Math.min(MAX_BOARD, roomW, roomH * (WIDTH / HEIGHT))));
    const height = Math.round(width * (HEIGHT / WIDTH));
    game.style.setProperty('--board-width', `${width}px`);
    game.style.setProperty('--board-height', `${height}px`);

    // Real device pixels, so that it is sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
}

// The touch layer hides the line of keys, and a phone's address bar slides away,
// without a resize event. Compare a cheap key each frame and fit again when it changes.
let fitKey = '';
function maybeFit() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, byId('controls-hint').offsetHeight].join();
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
    draw(run, performance.now(), showAim && screen === 'playing' ? aim : null);
    requestAnimationFrame(frame);
}

showCard('menu');
requestAnimationFrame(frame);
