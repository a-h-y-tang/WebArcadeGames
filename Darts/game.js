// Jonathan's Arrows: the state of the game, the panels and the controls.
// The rules are in rules.js, saving in scores.js and drawing in view.js.

const $ = (id) => document.getElementById(id);

const REST = 250;                // ms the line waits before it moves; presses are ignored
const MAX_FRAME = 50;            // ms; a longer gap (a hidden tab) is not caught up
const LAST_LOOK = 900;           // ms to see the last arrow before the panel opens
const MIN_WIDTH = 160;
const MAX_WIDTH = 720;
const MARGIN = 16;
const GAP = 8;                   // between the parts of the page, as in style.css
const SIDE_COLUMN = 254;         // the column beside the target on a phone on its side

// --- State -------------------------------------------------------------------
let state = 'idle';              // idle | running | paused | over (the field has ended)
let run = null;                  // { field, points, quivers, classic, signed }
let remaining = 0;
let turnStart = 0;               // what a bust goes back to
let turns = 0;                   // turns finished on this field; the wind depends on it
let arrowsShot = 0;
let turnMarks = [];              // arrows standing in the target: { x, y, label, age }
let turnDone = false;            // the marks belong to a finished turn
let phase = 'x';                 // which line is moving
let travel = 0;                  // how far it has moved, in pixels
let resting = 0;
let aimX = 0;
let aimY = 0;
let panelTimer = 0;
let frame = 0;
let lastTime = null;
let pending = null;              // a high score waiting for its name: { score, field }

const fieldIndex = () => (run ? run.field : 0);   // before the first run, the first field shows
const rules = () => (run && run.classic ? CLASSIC : FIELDS[fieldIndex()]);
const currentWind = () => windFor(rules(), turns);
const aimRange = () => R * rules().size + 30; // room to aim off for the wind
const adviceNow = () => adviceFor(rules().stones)[remaining].bed;

// --- Words -------------------------------------------------------------------
function bedName(label) {
    const names = { Bull: 'the bullseye', 25: 'the outer bull' };
    return names[label] || label.replace('D', 'double ').replace('T', 'treble ');
}

function shotName(shot) {
    if (shot.label === 'Miss') return 'Missed';
    if (shot.label === 'Stone') return 'Struck stone';
    const name = bedName(shot.label);
    return name[0].toUpperCase() + name.slice(1);
}

const adviceText = () => `Aim for ${bedName(adviceNow().label)}.`;

function openingText() {
    if (run.field === 0 || run.classic) {
        return `Press Space or click to set the line, then again to shoot. ${adviceText()}`;
    }
    const { wind, stones, size } = rules();
    const notes = [];
    if (stones.length) notes.push('Grey numbers are stone and count nothing.');
    if (size < 1) notes.push('The target is farther off.');
    if (wind) notes.push('Wind carries the arrow: aim against it.');
    return [...notes, adviceText()].join(' ');
}

function windText({ x, y }) {
    if (!x && !y) return '';
    const parts = [y < 0 ? 'up' : y > 0 ? 'down' : '', x < 0 ? 'left' : x > 0 ? 'right' : ''];
    return `Wind blows ${parts.filter(Boolean).join(' and ')}`;
}

// --- The page ------------------------------------------------------------------
function updateHUD() {
    const classic = Boolean(run && run.classic);
    $('remaining').textContent = remaining;
    $('arrows-label').textContent = classic ? 'Arrows shot' : 'Arrows left';
    $('arrows').textContent = classic ? arrowsShot : rules().arrows - arrowsShot;
    $('quivers-stat').hidden = classic;
    $('points-stat').hidden = classic;
    $('quivers').textContent = run ? run.quivers : QUIVERS;
    $('points').textContent = run ? run.points : 0;
    $('field-name').textContent = classic ? 'Classic 501' : `${fieldIndex() + 1}. ${rules().name}`;
    $('wind').textContent = windText(currentWind());
    $('btn-shoot').textContent = phase === 'x' ? 'Set the line' : 'Shoot';
}

function draw() {
    const { size, stones } = rules();
    const aiming = state === 'running' || state === 'paused';
    drawScene({
        field: fieldIndex(),
        size,
        stones,
        advice: aiming ? adviceNow() : null,
        arrows: turnMarks,
        aim: aiming ? { phase, x: aimX, y: aimY, range: aimRange() } : null,
        wind: currentWind(),
    });
}

let lastFit = '';

/** The width the window leaves for the target, with the page as it is laid out now. */
function roomForTarget() {
    const play = $('play');
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 480;
    play.classList.toggle('side', side);
    let availW = innerWidth - MARGIN;
    let availH = innerHeight - MARGIN;
    if (side) {
        availW -= SIDE_COLUMN;
    } else {
        for (const child of play.children) {
            if (child !== canvas && child.offsetHeight) availH -= child.offsetHeight + GAP;
        }
    }
    return Math.floor(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, availW, availH)));
}

const setWidth = (width) => document.documentElement.style.setProperty('--w', `${width}px`);

/** Makes the target as large as the window allows. */
function fitBoard() {
    let width = roomForTarget();
    setWidth(width);
    // A narrower page can wrap its words onto more lines, which leaves less room.
    for (let i = 0; i < 4 && roomForTarget() < width; i++) {
        width = roomForTarget();
        setWidth(width);
    }
    const dpr = window.devicePixelRatio || 1;
    const fit = `${width} ${dpr}`;
    if (fit === lastFit) return;
    lastFit = fit;
    canvas.width = Math.round(width * dpr);
    canvas.height = canvas.width;
    draw();
}

// --- Aiming ---------------------------------------------------------------------
/** Sends a line off from its starting edge, after a short rest. */
function restLine(next) {
    phase = next;
    travel = 0;
    resting = REST;
    if (next === 'x') aimX = CX - aimRange();
    aimY = CY - aimRange();
}

/** Moves the line. Working from the distance covered keeps every frame rate alike. */
function step(ms) {
    if (state !== 'running') return;
    const waited = Math.min(resting, ms);
    resting -= waited;
    const range = aimRange();
    travel += rules().speed * (ms - waited) / 1000;
    const along = travel % (4 * range);
    const offset = (along < 2 * range ? along : 4 * range - along) - range;
    if (phase === 'x') aimX = CX + offset;
    else aimY = CY + offset;
}

function loop(time) {
    const ms = lastTime === null ? 0 : Math.min(MAX_FRAME, time - lastTime);
    lastTime = time;
    step(ms);
    turnMarks.forEach((mark) => { mark.age += ms; });
    draw();
    frame = state === 'running' || state === 'over' ? requestAnimationFrame(loop) : 0;
}

function startLoop() {
    cancelAnimationFrame(frame);
    lastTime = null;
    frame = requestAnimationFrame(loop);
}

/** The one control: sets the first line, then shoots. */
function press() {
    if (state !== 'running' || resting > 0) return;
    if (phase === 'x') {
        if (turnDone) {
            turnMarks = [];
            turnDone = false;
        }
        restLine('y');
        updateHUD();
        return;
    }
    const { x, y } = landing(aimX, aimY, rules().size, currentWind());
    throwDart(x, y);
}

// --- Shooting -------------------------------------------------------------------
/** An arrow lands at a point of the full-sized target. */
function throwDart(x, y) {
    if (state !== 'running') return;
    if (turnDone) turnMarks = [];
    const shot = scoreDart(x, y, rules().stones);
    arrowsShot += 1;
    turnMarks.push({ x, y, label: shot.label, age: 0 });
    const result = outcome(remaining, shot);

    remaining = result === 'bust' ? turnStart : remaining - shot.value;
    turnDone = result !== 'on' || turnMarks.length === TURN;
    if (result === 'out') {
        $('message').textContent = `${shotName(shot)}. Finished!`;
        winField();
        return;
    }
    if (turnDone) {
        turnStart = remaining;
        turns += 1;
    }
    if (arrowsShot >= rules().arrows) {
        $('message').textContent = `${shotName(shot)}. The quiver is empty.`;
        loseField();
        return;
    }
    const news = result === 'bust' ? `${shotName(shot)} is a bust: back to ${remaining}.` : `${shotName(shot)}.`;
    $('message').textContent = `${news} ${adviceText()}`;
    restLine('x');
    updateHUD();
}

/** Ends the field, and opens the panel once the last arrow has been seen. */
function closeField(openPanel) {
    state = 'over';
    updateHUD();
    panelTimer = setTimeout(openPanel, LAST_LOOK);
}

function winField() {
    if (run.classic) {
        const isBest = saveBest(arrowsShot);
        closeField(() => showClassicEnd(isBest));
        return;
    }
    const left = rules().arrows - arrowsShot;
    const earned = fieldPoints(left);
    run.points += earned;
    if (run.field === FIELDS.length - 1) {
        holdScore();
        closeField(() => endRun('won'));
        return;
    }
    saveReached(run.field + 2);
    closeField(() => showCleared(earned, left));
}

function loseField() {
    run.quivers -= 1;
    if (run.quivers > 0) {
        closeField(showEmpty);
        return;
    }
    holdScore();
    closeField(() => endRun('lost'));
}

// --- Runs -------------------------------------------------------------------------
function beginField() {
    clearTimeout(panelTimer);
    remaining = rules().start;
    turnStart = remaining;
    turns = 0;
    arrowsShot = 0;
    turnMarks = [];
    turnDone = false;
    state = 'running';
    restLine('x');
    hidePanel();
    $('message').textContent = openingText();
    updateHUD();
    fitBoard();
    startLoop();
}

function startRun(field) {
    run = { field, points: 0, quivers: QUIVERS, classic: false, signed: false };
    beginField();
}

function startClassic() {
    run = { field: 0, points: 0, quivers: 1, classic: true };
    beginField();
}

function nextField() {
    run.field += 1;
    beginField();
}

const retryField = beginField;

function pause() {
    if (state !== 'running') return;
    state = 'paused';
    showPanel({
        title: 'Paused',
        sub: run.classic ? `${remaining} to go, ${arrowsShot} arrows shot.` : `${rules().name}: ${remaining} to go.`,
        buttons: { 'btn-resume': null, 'btn-end': run.classic ? 'Give up' : 'End the run' },
    });
}

function resume() {
    if (state !== 'paused') return;
    state = 'running';
    resting = REST;
    hidePanel();
    startLoop();
}

/** Holds the run's score, if it makes the list, until it is signed. */
function holdScore() {
    const ranks = !run.signed && rankOf(run.points) >= 0;
    pending = ranks ? { score: run.points, field: run.field + 1 } : null;
    $('name-input').value = loadName();
}

/** how: 'won', 'lost', or nothing when the player ended it. */
function endRun(how) {
    clearTimeout(panelTimer);
    state = 'idle';
    holdScore();
    const ranks = Boolean(pending);
    const endings = {
        won: ['The king’s table', 'All twelve fields are finished.', FIELDS[FIELDS.length - 1]],
        lost: ['The last quiver is empty', `You came as far as ${rules().name}.`, null],
    };
    const [title, sub, verse] = endings[how] || ['The run is over', `You came as far as ${rules().name}.`, null];
    showPanel({
        title,
        sub,
        points: `${run.points} points${ranks ? ': one of the five best!' : ''}`,
        verse,
        name: ranks,
        buttons: { 'btn-start': 'New run', 'btn-scores': null, 'btn-home': null },
    });
}

/** Puts a waiting score on the list. Returns its place, or -1. */
function signScore() {
    if (!pending) return -1;
    const { score, field } = pending;
    pending = null;
    run.signed = true;
    return addScore($('name-input').value, score, field);
}

// --- Panels --------------------------------------------------------------------------
/** buttons: { id: its words, or null to leave them as they are }, the first in focus. */
function showPanel({ title, sub = '', points = '', verse = null, name = false, buttons }) {
    $('overlay-title').textContent = title;
    $('overlay-sub').textContent = sub;
    $('overlay-points').textContent = points;
    $('overlay-verse').replaceChildren();
    if (verse) {
        const cite = document.createElement('cite');
        cite.textContent = verse.ref;
        $('overlay-verse').append(`“${verse.verse}”`, cite);
    }
    $('name-form').hidden = !name;
    $('scores').hidden = true;
    $('field-select').hidden = true;
    for (const button of document.querySelectorAll('.buttons button')) {
        button.hidden = !(button.id in buttons);
        if (buttons[button.id]) button.textContent = buttons[button.id];
    }
    $('overlay').hidden = false;
    $('play').inert = true;      // Tab stays in the panel
    $('overlay').scrollTop = 0;
    if (name) {
        // On a phone, focus would bring the keyboard up over the result.
        if (matchMedia('(pointer: fine)').matches) {
            $('name-input').focus();
            $('name-input').select();
        }
    } else {
        $(Object.keys(buttons)[0]).focus();
    }
}

function hidePanel() {
    $('overlay').hidden = true;
    $('play').inert = false;
    if (document.activeElement) document.activeElement.blur();
}

function showHome() {
    signScore();
    state = 'idle';
    const best = loadBest();
    showPanel({
        title: 'Jonathan’s Arrows',
        sub: 'Bring the count down to exactly nothing, three arrows to a turn. The last arrow must land in the outer ring (a double) or the bullseye.',
        verse: { ref: '1 Samuel 20:20', verse: 'And I will shoot three arrows on the side thereof, as though I shot at a mark.' },
        buttons: {
            'btn-start': 'Set out',
            'btn-fields': null,
            'btn-scores': null,
            'btn-classic': best === null ? 'Classic 501' : `Classic 501 (best ${best} arrows)`,
        },
    });
}

function showFields() {
    const reached = loadReached();
    showPanel({
        title: 'Fields',
        sub: 'Start a run from any field you have reached.',
        buttons: { 'btn-home': null },
    });
    $('field-select').replaceChildren(...FIELDS.map((field, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = i >= reached;
        const name = document.createElement('small');
        name.textContent = field.name;
        button.append(`${i + 1}`, name);
        button.addEventListener('click', () => startRun(i));
        return button;
    }));
    $('field-select').hidden = false;
}

/** mine: the place of the score just signed, to pick it out. */
function showScores(mine = -1) {
    const list = loadScores();
    showPanel({
        title: 'High scores',
        sub: list.length ? '' : 'No scores yet. Set out and be the first.',
        buttons: { 'btn-home': null, 'btn-start': 'New run' },
    });
    $('scores').tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const cell of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = cell;
        return row;
    }));
    $('scores').hidden = !list.length;
}

function showCleared(earned, left) {
    showPanel({
        title: rules().name,
        sub: `Finished with ${left} ${left === 1 ? 'arrow' : 'arrows'} to spare.`,
        points: `+${earned} points`,
        verse: rules(),
        buttons: { 'btn-next': `Next: ${FIELDS[run.field + 1].name}` },
    });
}

function showEmpty() {
    showPanel({
        title: 'The quiver is empty',
        sub: `${run.quivers} ${run.quivers === 1 ? 'quiver' : 'quivers'} left. ${rules().name} starts again from ${rules().start}.`,
        buttons: { 'btn-next': 'Try again' },
    });
}

function showClassicEnd(isBest) {
    showPanel({
        title: 'Finished!',
        sub: isBest ? 'That is your best yet.' : `Your best is ${loadBest()} arrows.`,
        points: `501 in ${arrowsShot} arrows`,
        buttons: { 'btn-classic': 'Classic 501 again', 'btn-home': null },
    });
}

// --- Controls ---------------------------------------------------------------------------
const isShootKey = (e) => (e.code === 'Space' && e.target !== $('btn-menu'))
    || (e.key === 'Enter' && e.target === $('btn-shoot'));

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) {
        if (state === 'paused') resume();
        else pause();
    } else if (isShootKey(e) && $('overlay').hidden) {
        e.preventDefault();      // no scrolling, and no click from the button as well
        if (!e.repeat) press();
    }
});
document.addEventListener('keyup', (e) => {
    if (isShootKey(e) && $('overlay').hidden) e.preventDefault(); // some browsers click here
});

// On the way down, not on the click that follows: the timing is the game.
for (const el of [canvas, $('btn-shoot')]) {
    el.addEventListener('pointerdown', (e) => { if (e.isPrimary && e.button === 0) press(); });
}
// A click with no pointer behind it comes from a screen reader or a switch.
$('btn-shoot').addEventListener('click', (e) => { if (e.detail === 0) press(); });

$('btn-menu').addEventListener('click', pause);
$('btn-resume').addEventListener('click', resume);
$('btn-next').addEventListener('click', () => (remaining === 0 ? nextField() : retryField()));
$('btn-start').addEventListener('click', () => { signScore(); startRun(0); });
$('btn-end').addEventListener('click', () => (run.classic ? showHome() : endRun()));
$('btn-classic').addEventListener('click', startClassic);
$('btn-fields').addEventListener('click', showFields);
$('btn-scores').addEventListener('click', () => showScores(signScore()));
$('btn-home').addEventListener('click', showHome);
$('name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    showScores(signScore());
});

window.addEventListener('resize', fitBoard);
window.addEventListener('pagehide', signScore);
// The browser can bring back the page as it was, with the name form still open.
window.addEventListener('pageshow', (e) => {
    if (e.persisted && !$('name-form').hidden) showScores();
});

// --- Start ------------------------------------------------------------------------------
remaining = rules().start;
updateHUD();
fitBoard();
showHome();
