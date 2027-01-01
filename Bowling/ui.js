// Bowling: the throw, the figures, the cards, input and the main loop.

const byId = (id) => document.getElementById(id);
const play = byId('play');
const boardWrap = byId('board-wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnAgain = byId('btn-again');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let state = 'idle';       // idle | aiming | rolling | over
let screen = 'menu';      // the card that is up: menu | scores | paused | over, or null in play
let reached = loadReached();
let pick = reached;       // the lane chosen on the menu

// ---------------------------------------------------------------------------
// The throw
// ---------------------------------------------------------------------------

const ROLL_MS = 1000;     // from the hand to the head pin
const ROW_MS = 70;        // from one row of pins to the next
const HOME_MS = ROLL_MS + 3 * ROW_MS + FALL_MS; // the last pin has fallen
const DWELL_MS = 900;     // time to look at what is left

const NUDGE = 0.03;       // one tap of an arrow
const AIM_SPEED = 0.8;    // a second, with the arrow held

let aim = 0;              // -1..1
let clock = 0;            // ms of play so far; the sway follows it
let throwing = null;      // the ball on its way, and what it will do
const held = new Set();   // the aiming keys and buttons that are down: -1 and 1

const hitAt = (pin) => ROLL_MS + pin.row * ROW_MS;

/** The pins to be seen: a thrown ball has settled its pins, but not yet reached them. */
function shownPins() {
    if (!throwing) return [...standing];
    const { before, knocked, counted } = throwing;
    return [...before].filter((id) => !(counted && knocked.has(id)));
}

function setAim(to) {
    if (state === 'aiming') aim = clamp(to, -1, 1);
}

function throwBall() {
    if (state !== 'aiming') return;
    const before = new Set(standing);
    const from = markerX(aim, clock);
    const slope = slopeNow();
    const to = landing(from);
    throwing = { t: 0, from, slope, to, before, knocked: bowl(aim, clock), counted: false };
    state = 'rolling';
    say('');
}

/** What to call the last ball. */
function callBall() {
    const n = throwing.knocked.size;
    if (n && n === throwing.before.size) return n === 10 && marks(rolls).flat().at(-1) === 'X' ? 'Strike!' : 'Spare!';
    if (Math.abs(throwing.to) > LANE_HALF - 0.1) return 'In the gutter';
    return n ? `${n} pin${n > 1 ? 's' : ''}` : 'No pins';
}

function nextBall() {
    throwing = null;
    if (over) {
        finishGame();
        return;
    }
    state = 'aiming';
    aim = mouseAim ?? startAim();
    updateFigures();
}

/** Moves the game on. Nothing moves behind a card. */
function step(dt) {
    if (screen) return;
    clock += dt;
    if (state === 'aiming') {
        for (const way of held) setAim(aim + (way * AIM_SPEED * dt) / 1000);
    } else if (state === 'rolling') {
        throwing.t += dt;
        if (!throwing.counted && throwing.t >= HOME_MS) {
            throwing.counted = true;
            say(callBall());
            updateFigures();
        }
        if (throwing.t >= HOME_MS + DWELL_MS) nextBall();
    }
}

// ---------------------------------------------------------------------------
// Starting and ending
// ---------------------------------------------------------------------------

function startGame(n) {
    newGame(n);
    pick = n;
    held.clear();
    say('');
    nextBall();
    hideCard();
}

const points = () => totalScore() + handicap(lane);
const passed = () => totalScore() >= LANES[lane - 1].target;
// A gutter game is worth nothing on any lane.
const ranked = () => (totalScore() ? points() : 0);

function finishGame() {
    throwing = null;
    state = 'over';
    if (passed() && lane < LANES.length && lane + 1 > reached) {
        reached = lane + 1;
        store.set(REACHED_KEY, reached);
    }
    updateFigures();
    signing = rankOf(ranked()) >= 0;
    showCard('over');
}

function goHome() {
    keepUnsignedScore();
    if (state === 'over' && passed()) pick = Math.min(lane + 1, LANES.length);
    state = 'idle';
    throwing = null;
    newGame(pick);
    showCard('menu');
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

const say = (text) => { byId('message').textContent = text; };

/** For example "Slopes right, then left · wide sway". */
function aboutLane() {
    const { slope, turns, sway } = LANES[lane - 1];
    const [now, next] = slopeNow() > 0 ? ['right', 'left'] : ['left', 'right'];
    const parts = [
        slope && `Slopes ${now}${turns ? `, then ${next}` : ''}`,
        sway && `${sway > 0.7 ? 'wide' : 'gentle'} sway`,
    ].filter(Boolean).join(' · ');
    return parts ? parts[0].toUpperCase() + parts.slice(1) : 'Level and steady';
}

function cell(tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
}

function rowOf(cells, className) {
    const tr = document.createElement('tr');
    if (className) tr.className = className;
    tr.append(...cells);
    return tr;
}

function updateFigures() {
    const scores = frameScores(rolls);
    // The frame of the ball just seen, until the next is ready.
    const now = over ? FRAMES : splitFrames(rolls).findLastIndex((balls) => balls.length) + 1;
    const current = throwing ? now : frame;
    byId('lane-no').textContent = `${lane}/${LANES.length}`;
    byId('frame-no').textContent = `${current}/${FRAMES}`;
    byId('total').textContent = totalScore();
    byId('target').textContent = LANES[lane - 1].target;
    byId('lane-about').replaceChildren(cell('strong', LANES[lane - 1].name), ` ${aboutLane()}`);

    const table = document.createElement('table');
    table.setAttribute('aria-label', 'Scorecard');
    const here = (f) => (f + 1 === current ? 'now' : '');
    table.append(
        rowOf(scores.map((_, f) => cell('th', f + 1, here(f)))),
        rowOf(marks(rolls).map((m, f) => cell('td', m.join(' '), here(f))), 'balls'),
        rowOf(scores.map((n, f) => cell('td', n ?? '', here(f))), 'cum'),
    );
    byId('scorecard').replaceChildren(table);
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

const GUARD_MS = 300;     // a press meant for the lane must not land on a result
let shownAt = -Infinity;
let signing = false;      // a top five score is waiting for a name

const HOW = 'Aim with ← → or the mouse, and bowl with Space or a click. Ten frames, two balls to a frame.';
const THEME = '“Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.” 1 Corinthians 10:31';

/** Title, big line, verse, small print and the main button's label. */
function cardText(name) {
    if (name === 'scores') return ['High Scores', '', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'paused') return ['Paused', '', '', 'Press Esc to go on', 'Carry on'];
    if (name === 'menu') return ['Bowling', '', THEME, HOW, 'Start Game'];

    const total = totalScore();
    const bonus = handicap(lane);
    const sum = bonus ? `${total} + ${bonus} = ${points()}` : String(total);
    const explained = bonus && total ? `Lane ${lane} adds a handicap of ${bonus}. ` : '';
    const { target, name: place } = LANES[lane - 1];
    if (!passed()) return ['Game Over', sum, '', `${explained}${place} takes ${target} to pass.`, 'Bowl again'];
    const last = lane === LANES.length;
    const title = total === 300 ? 'A Perfect Game!' : last ? 'All Twelve Lanes!' : 'Lane Passed!';
    const sub = last ? `${explained}You have bowled the whole year round.` : `${explained}Next is ${LANES[lane].name}.`;
    return [title, sum, '', sub, last ? 'Bowl again' : `On to lane ${lane + 1}`];
}

function showCard(name) {
    screen = name;
    shownAt = performance.now();
    held.clear();
    finger = null;
    const [title, line, verse, sub, action] = cardText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = line;
    byId('overlay-verse').textContent = verse;
    byId('overlay-sub').textContent = sub;
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnAgain.hidden = !(name === 'over' && passed() && lane < LANES.length);
    btnScores.hidden = name !== 'menu';
    btnHome.hidden = name === 'menu';
    byId('picker').hidden = name !== 'menu' || reached < 2;
    if (name === 'menu') showPick();
    nameForm.hidden = !(name === 'over' && signing);
    showScores(name === 'scores' || (name === 'over' && !signing));

    play.inert = true;
    overlay.hidden = false;
    overlay.scrollTop = 0;
    if (!nameForm.hidden) {
        const last = store.get(NAME_KEY);
        nameInput.value = last ? cleanName(last) : '';
    }
    // On a phone, going to the name would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    if (!nameForm.hidden && !touch) nameInput.focus();
    else (action ? btnStart : btnHome).focus();
}

function hideCard() {
    screen = null;
    overlay.hidden = true;
    play.inert = false;
}

function showPick() {
    pick = clamp(pick, 1, reached);
    newGame(pick); // the lane behind the menu
    say('');
    updateFigures();
    byId('pick-name').textContent = `${pick}. ${LANES[pick - 1].name}`;
    byId('pick-about').textContent = `${aboutLane()} · ${LANES[pick - 1].target} to pass`;
    // Not `disabled`: that would drop the focus.
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
}

function choose(by) {
    pick += by;
    showPick();
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => rowOf(
        [i + 1, s.name, s.score, s.lane].map((text) => cell('td', text)), i === mine ? 'mine' : '')));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, ranked(), lane);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function pause() {
    if (!screen) showCard('paused');
}

/** The main button of whichever card is up. */
function proceed() {
    if (screen === 'paused') {
        hideCard();
    } else if (screen === 'menu') {
        startGame(pick);
    } else if (screen === 'over') {
        const next = passed() && lane < LANES.length ? lane + 1 : lane;
        keepUnsignedScore();
        startGame(next);
    } else {
        goHome();
    }
}

function restart() {
    keepUnsignedScore();
    startGame(lane);
}

const guarded = (act) => () => {
    if (screen !== 'over' || performance.now() - shownAt >= GUARD_MS) act();
};
btnStart.addEventListener('click', guarded(proceed));
btnAgain.addEventListener('click', guarded(restart));
btnHome.addEventListener('click', guarded(goHome));
btnScores.addEventListener('click', () => showCard('scores'));
btnPrev.addEventListener('click', () => choose(-1));
btnNext.addEventListener('click', () => choose(1));
nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

// Closing the page on a finished game keeps its score. Should the browser bring
// the same page back, it is at the menu.
window.addEventListener('pagehide', () => {
    if (state === 'rolling' && over) finishGame();
    if (state === 'over') goHome();
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

// Filling in a form by itself, a browser may send a key event without a key.
const wayOf = ({ key = '' }) => ({ arrowleft: -1, a: -1, arrowright: 1, d: 1 })[key.toLowerCase()];

function press(way) {
    if (held.has(way)) return;
    held.add(way);
    mouseAim = null;
    setAim(aim + way * NUDGE);
}

function keyInPlay(e) {
    const way = wayOf(e);
    if (way) press(way);
    else if (e.repeat) { if (e.key !== ' ' && e.key !== 'Enter') return; } // held, they bowl once
    else if (e.key === ' ') throwBall();
    else if (e.key === 'Escape') pause();
    else if (e.key.toLowerCase() === 'r') restart();
    else return;
    e.preventDefault();
}

function keyOnCard(e) {
    if (e.target === nameInput) return;
    const pressed = e.key === ' ' || e.key === 'Enter';
    if (pressed && e.repeat) e.preventDefault(); // still held from play
    else if (pressed && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!btnStart.hidden) btnStart.click();
    } else if (e.key === 'Escape' && !e.repeat && screen === 'paused') proceed();
    else if (screen === 'menu' && e.key === 'ArrowLeft') choose(-1);
    else if (screen === 'menu' && e.key === 'ArrowRight') choose(1);
}

document.addEventListener('keydown', (e) => {
    if (!e.key || e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen) keyOnCard(e);
    else keyInPlay(e);
});
document.addEventListener('keyup', (e) => {
    held.delete(wayOf(e));
    // Space on a focused button would press it as well as bowl.
    if (!screen && e.key === ' ') e.preventDefault();
});
window.addEventListener('blur', () => held.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

byId('btn-menu').addEventListener('click', pause);
byId('btn-bowl').addEventListener('click', throwBall);
for (const [id, way] of [['btn-left', -1], ['btn-right', 1]]) {
    const button = byId(id);
    button.addEventListener('pointerdown', (e) => { if (e.button === 0) press(way); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => held.delete(way));
    // A click without a pointer comes from the keyboard or a screen reader.
    button.addEventListener('click', (e) => { if (e.detail === 0) setAim(aim + way * NUDGE); });
    button.addEventListener('contextmenu', (e) => e.preventDefault());
}

// The ball follows a mouse. A finger would cover it, so there the ball moves as
// far as the finger does, wherever that is, and a tap bowls.
const TAP_PX = 10;
let finger = null;
let mouseAim = null;      // where a mouse resting on the lane points

const unitsPerPixel = () => VIEW_W / canvas.clientWidth;
function aimAtMouse(e) {
    const box = canvas.getBoundingClientRect();
    mouseAim = clamp(((e.clientX - box.left) * unitsPerPixel() - VIEW_W / 2) / AIM_RANGE, -1, 1);
    setAim(mouseAim);
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.pointerType === 'mouse') {
        aimAtMouse(e);
        throwBall();
    } else if (!finger) {
        finger = { id: e.pointerId, x: e.clientX, aim, moved: false };
        canvas.setPointerCapture(e.pointerId);
    }
});
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
        aimAtMouse(e);
    } else if (finger && finger.id === e.pointerId) {
        const by = e.clientX - finger.x;
        if (Math.abs(by) > TAP_PX) finger.moved = true;
        if (finger.moved) setAim(finger.aim + (by * unitsPerPixel()) / AIM_RANGE);
    }
});
canvas.addEventListener('pointerup', (e) => {
    if (!finger || finger.id !== e.pointerId) return;
    if (!finger.moved) throwBall();
    finger = null;
});
canvas.addEventListener('pointerleave', () => { mouseAim = null; });
canvas.addEventListener('pointercancel', () => { finger = null; });

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const LONGEST_STEP_MS = 50; // a busy page must not make the ball jump
let autoStep = true;        // the tests turn this off and call step() themselves
let lastTime = 0;

function loop(now) {
    if (autoStep) step(clamp(now - lastTime, 0, LONGEST_STEP_MS));
    lastTime = now;
    draw();
    requestAnimationFrame(loop);
}

new ResizeObserver(() => fitLane(boardWrap.clientWidth, boardWrap.clientHeight)).observe(boardWrap);
showCard('menu');
requestAnimationFrame(loop);
