// Mini Golf: the page. Shows `game` from game.js and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

const DEFAULT_POWER = 0.45;
const FULL_PULL = 120;     // a pull this long, in units of the green, is full power
const LEAST_PULL = 10;     // and a shorter one than this is no putt at all
const HOLD_DELAY = 300;    // ms before a held key or button goes on by itself
const AIMING = {           // what one touch of a key does, and a held one in each ms
    left: { angle: -Math.PI / 180, turning: -0.001 },
    right: { angle: Math.PI / 180, turning: 0.001 },
    less: { power: -0.032, rising: -0.0004 },
    more: { power: 0.032, rising: 0.0004 },
};
const SUNK_TIME = 500;     // how long the empty green is on show before the card
const SETTLE_TIME = 600;   // how long a card that comes by itself takes no answer
const MAX_FRAME = 100;     // a slow frame counts for no more than this

let screen = 'menu';   // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = 0;        // the hole in the picker
let asking = false;    // has New round been pressed once with a round in hand?
let aim = { angle: 0, power: DEFAULT_POWER };
let drag = null;       // the pull: { id, x, y, before, pull }
let held = null;       // the aiming key or button held down: { way, source, time }
let note = '';         // said beside the hole's name until the player aims
let lastFrame = 0;
let ending = 0;        // milliseconds since the ball went in
let settling = 0;      // the timer behind SETTLE_TIME
let best = 0;          // the best round kept, read when the green is opened
let myRow = -1;        // the row of the score just added

const inHand = () => game.phase !== 'idle' && game.phase !== 'over';
const holeTitle = (n) => `${n + 1}. ${HOLES[n].name}`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const isTouch = () => document.documentElement.classList.contains('tc-touch');
const toPar = (n) => (n === 0 ? 'level' : n > 0 ? `+${n}` : `−${-n}`);
const againstPar = (n) => (n === 0 ? 'level with par' : `${Math.abs(n)} ${n > 0 ? 'over' : 'under'} par`);
const percent = () => `${Math.round((aim.power / MAX_POWER) * 100)}%`;

function setText(selector, text) {
    const el = $(selector);
    if (el.textContent !== String(text)) el.textContent = text;
}

function say(text) { $('#live').textContent = text; }

// ---------------------------------------------------------------------
// The green
// ---------------------------------------------------------------------

function render() {
    const aiming = game.phase === 'aiming';
    setText('#hole', `${game.hole + 1}/${HOLES.length}`);
    setText('#par', HOLES[game.hole].par);
    setText('#strokes', game.strokes);
    setText('#total', game.practice ? '–' : total());
    setText('#best', best || '–');
    setText('#hole-name', holeTitle(game.hole) + (game.practice ? ' (practice)' : ''));
    setText('#message', aiming ? note || `Power ${percent()}` : '');
    for (const button of document.querySelectorAll('#controls button')) button.setAttribute('aria-disabled', !aiming);
    drawGreen($('#canvas'), aiming ? aim : null, aiming && drag ? drag.pull : null);
}

function bearing() {
    const { ball } = game;
    const { cup } = HOLES[game.hole];
    return Math.atan2(cup.y - ball.y, cup.x - ball.x);
}

function aimText() {
    let off = Math.round(((aim.angle - bearing()) * 180) / Math.PI) % 360;
    if (off > 180) off -= 360;
    if (off < -180) off += 360;
    const where = off === 0 ? 'Straight at the cup' : `${count(Math.abs(off), 'degree')} to the ${off > 0 ? 'right' : 'left'} of the cup`;
    return `${where}, power ${percent()}`;
}

/** The ball lies still: the next putt points at the cup to begin with. */
function readyToAim() {
    aim = { angle: bearing(), power: DEFAULT_POWER };
}

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

function frame(now) {
    requestAnimationFrame(frame);
    const ms = Math.min(now - lastFrame, MAX_FRAME);
    lastFrame = now;
    if (screen !== 'play') return;
    if (game.phase === 'aiming') {
        if (!held) return; // nothing moves, so nothing needs drawing
        keepAiming(ms);
    } else if (game.phase === 'rolling') {
        advance(ms);
        if (game.phase === 'aiming') comeToRest();
    } else {
        ending += ms;
        if (ending >= SUNK_TIME) return showEnd();
    }
    render();
}

function comeToRest() {
    readyToAim();
    const { ball, strokes, splash } = game;
    const { cup } = HOLES[game.hole];
    note = splash ? 'In the water: one stroke more' : '';
    say(`${splash ? `${note}. ` : ''}${count(strokes, 'stroke')}. The cup is ${Math.round(Math.hypot(cup.x - ball.x, cup.y - ball.y))} away.`);
}

function play() {
    screen = 'play';
    asking = false;
    ending = 0;
    held = null;
    best = loadScores()[0]?.strokes || 0;
    document.activeElement?.blur(); // at once, or a quick Space would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
    render();
}

/** On the tee of a hole. */
function arrive() {
    readyToAim();
    note = game.hole === 0 ? 'Pull back and let go to putt' : '';
    play();
    say(`Hole ${holeTitle(game.hole)}. Par ${HOLES[game.hole].par}.`);
}

function startRound() {
    newRound();
    arrive();
}

function startPractice(hole) {
    picked = hole;
    practise(hole);
    arrive();
}

/** The Continue button: back to the green, or on from a hole that is done. */
function carryOn() {
    if (game.phase !== 'sunk') return play();
    if (screen === 'menu') return showEnd(); // its card may not have been seen
    nextHole();
    arrive();
}

function strike() {
    if (screen !== 'play' || game.phase !== 'aiming') return;
    note = '';
    held = null;
    drag = null;
    putt(aim.angle, aim.power);
    render();
}

// Aiming with keys and buttons ---------------------------------------------

function turn(angle, power) {
    aim.angle += angle;
    aim.power = clamp(aim.power + power, MIN_POWER, MAX_POWER);
    note = '';
}

function startAiming(way, source) {
    if (screen !== 'play' || game.phase !== 'aiming' || drag) return;
    const { angle = 0, power = 0 } = AIMING[way];
    turn(angle, power);
    held = { way, source, time: 0 };
    say(aimText());
    render();
}

function keepAiming(ms) {
    held.time += ms;
    if (held.time < HOLD_DELAY) return;
    const { turning = 0, rising = 0 } = AIMING[held.way];
    turn(turning * ms, rising * ms);
}

function stopAiming(source) {
    if (held?.source !== source) return;
    if (held.time >= HOLD_DELAY) say(aimText());
    held = null;
}

// Pulling back ---------------------------------------------------------------

function startPull(e) {
    if (e.button !== 0 || drag || screen !== 'play' || game.phase !== 'aiming') return;
    held = null;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, before: { ...aim }, pull: null };
    $('#canvas').setPointerCapture(e.pointerId); // the finger may leave the green
}

/** Only the pull counts and not where it began, so the ball is never under the finger. */
function movePull(e) {
    if (drag?.id !== e.pointerId) return;
    const scale = SIZE / $('#canvas').clientWidth;
    const pull = { x: (e.clientX - drag.x) * scale, y: (e.clientY - drag.y) * scale };
    const length = Math.hypot(pull.x, pull.y);
    if (length < LEAST_PULL) {
        drag.pull = null;
        aim = { ...drag.before };
    } else {
        drag.pull = pull;
        note = '';
        aim = {
            angle: Math.atan2(-pull.y, -pull.x),
            power: MIN_POWER + Math.min(length / FULL_PULL, 1) * (MAX_POWER - MIN_POWER),
        };
    }
    render();
}

function endPull(e) {
    if (drag?.id !== e.pointerId) return;
    const { pull } = drag;
    drag = null;
    if (pull) strike();
}

function dropPull() {
    if (!drag) return;
    aim = drag.before;
    drag = null;
    render();
}

// ---------------------------------------------------------------------
// Menu, high scores and results, all in one card
// ---------------------------------------------------------------------

/**
 * `sudden` is for cards that come by themselves: a click or key meant for the
 * green would otherwise dismiss them unread.
 */
function showCard(name, { title, verse = '', score = '', sub = '', go = 'Continue', again = 'New round', card = false, form = false, table = false, sudden = false }) {
    screen = name;
    const menu = name === 'menu';
    // A card that opens is read out with its button. One that only changes is not, so it is said.
    $('#card-live').textContent = $('#overlay').hidden ? '' : [title, score, sub].filter(Boolean).join('. ');
    $('#overlay').hidden = false;
    $('#game').inert = true;
    $('#overlay-title').textContent = title;
    $('#overlay-verse').textContent = verse;
    $('#overlay-score').textContent = score;
    $('#overlay-sub').textContent = sub;
    $('#name-form').hidden = !form;
    $('#card-table').hidden = !card;
    $('#scores').hidden = !table;
    $('#picker').hidden = !menu;
    $('#btn-continue').hidden = !inHand() || name === 'scores';
    $('#btn-continue').textContent = go;
    $('#btn-start').hidden = name === 'scores' || (name === 'result' && inHand() && !game.practice);
    $('#btn-start').textContent = again;
    $('#btn-scores').hidden = !menu;
    $('#btn-home').hidden = menu;
    if (card) renderCard();
    if (table) renderScores();

    clearTimeout(settling);
    settling = sudden ? setTimeout(settle, SETTLE_TIME) : 0;
    $('#overlay').classList.toggle('settling', sudden);

    const main = [$('#btn-continue'), $('#btn-start'), $('#btn-home')].find((b) => !b.hidden);
    for (const b of document.querySelectorAll('.actions button')) b.classList.toggle('primary', b === main);
    (form ? $('#name-input') : main).focus();
    $('#overlay').scrollTop = 0;
}

function settle() {
    settling = 0;
    $('#overlay').classList.remove('settling');
}

/** A table row. The first cell names the row if `head` is set. */
function row(cells, head) {
    const tr = document.createElement('tr');
    tr.append(...cells.map((value, i) => {
        const cell = document.createElement(head && i === 0 ? 'th' : 'td');
        if (head && i === 0) cell.scope = 'row';
        cell.textContent = value;
        return cell;
    }));
    return tr;
}

function renderCard() {
    $('#card-table tbody').replaceChildren(
        row(['Hole', ...HOLES.map((_, i) => i + 1)], true),
        row(['Par', ...HOLES.map((hole) => hole.par)], true),
        row(['You', ...HOLES.map((_, i) => game.card[i] ?? '')], true),
    );
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map(({ name, strokes }, i) => {
        const tr = row([i + 1, name, strokes, toPar(strokes - COURSE_PAR)]);
        if (i === myRow) tr.className = 'mine';
        return tr;
    }));
}

/** The menu. Practice ends here, and the round that waited for it is taken up again. */
function showMenu() {
    asking = false;
    if (game.practice) {
        restoreRound();
        readyToAim();
        note = '';
    }
    best = loadScores()[0]?.strokes || 0;
    setText('#pick-name', holeTitle(picked));
    showCard('menu', {
        title: 'Mini Golf',
        verse: '“He maketh me to lie down in green pastures: he leadeth me beside the still waters.” Psalm 23:2',
        sub: inHand()
            ? `Your round is at hole ${game.hole + 1}, with ${count(total(), 'stroke')} so far.`
            : `Twelve holes in as few strokes as you can. Par for the round is ${COURSE_PAR}. Pull back and let go to putt. The ball has to be slow to drop into the cup.`,
        again: inHand() ? 'New round' : 'Start round',
    });
    render();
}

function showScores() {
    const any = loadScores().length > 0;
    myRow = -1;
    showCard('scores', { title: 'High scores', sub: any ? `The fewest strokes for the round. Par is ${COURSE_PAR}.` : 'No scores yet. They are kept for whole rounds.', table: any });
}

function resultName(strokes, par) {
    if (strokes === 1) return 'Hole in one!';
    return { '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' }[strokes - par] || 'In the cup';
}

/** The card after a hole, or after the round. */
function showEnd() {
    if (game.phase === 'over') return showResult(true);
    const { par, verse, ref } = HOLES[game.hole];
    const strokes = game.card.at(-1);
    const parSoFar = sum(HOLES.slice(0, game.hole + 1).map((hole) => hole.par));
    showCard('result', {
        title: resultName(strokes, par),
        verse: `“${verse}” ${ref}`,
        score: `${count(strokes, 'stroke')}, par ${par}`,
        sub: game.practice ? '' : `${count(total(), 'stroke')} so far, ${againstPar(total() - parSoFar)}.`,
        go: 'Next hole',
        again: 'Once more',
        card: !game.practice,
        sudden: true,
    });
}

function showResult(sudden) {
    const { verse, ref } = HOLES.at(-1);
    const strokes = total();
    const top = rankOf(strokes) >= 0;
    myRow = -1;
    $('#name-input').value = store.get(NAME_KEY) || '';
    showCard('result', {
        title: 'The round is done',
        verse: `“${verse}” ${ref}`,
        score: `${strokes} strokes, ${againstPar(strokes - COURSE_PAR)}`,
        again: 'Play again',
        card: true,
        form: top,
        table: !top,
        sudden,
    });
}

/** Puts a finished round in the list, if it belongs there, and closes it. */
function settleScore() {
    if (game.phase !== 'over') return;
    const waiting = store.getJSON(ROUND_KEY)?.phase === 'over'; // or another tab has dealt with it
    if (waiting && rankOf(total()) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        myRow = addScore(name, total());
    }
    closeRound();
}

function saveName(e) {
    e.preventDefault();
    if (settling || game.phase !== 'over') return;
    const title = $('#overlay-title').textContent;
    const score = $('#overlay-score').textContent;
    settleScore();
    showCard('result', { title, score, again: 'Play again', table: true });
}

function pressStart() {
    if (game.practice) return startPractice(game.hole);
    if (inHand() && total() > 0 && !asking) {
        asking = true;
        $('#overlay-sub').textContent = `This ends the round in hand. ${isTouch() ? 'Tap' : 'Press'} New round again if you are sure.`;
        $('#card-live').textContent = $('#overlay-sub').textContent;
        return;
    }
    settleScore();
    startRound();
}

function pick(step) {
    picked = (picked + step + HOLES.length) % HOLES.length;
    setText('#pick-name', holeTitle(picked));
}

/** To the menu, from anywhere. */
function goHome() {
    dropPull();
    if (screen === 'play' && game.phase === 'over') return showResult(true); // not past the name box
    settleScore();
    showMenu();
}

// ---------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------

const AIM_KEYS = {
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
    arrowup: 'more', w: 'more', arrowdown: 'less', s: 'less',
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (settling && e.key !== 'Tab') return e.preventDefault(); // meant for the green, not for the card
    const key = e.key.toLowerCase();
    const go = key === 'enter' || key === ' ';
    if (go && e.repeat) return e.preventDefault(); // a held key counts once
    const typing = e.target.closest('input');
    const naming = screen === 'result' && !$('#name-form').hidden;
    if (key === 'escape' || (key === 'p' && !typing && !naming)) {
        if (e.repeat) return;
        if (screen === 'menu' && inHand()) carryOn();
        else if (screen !== 'menu') goHome();
        return;
    }
    if (typing || (go && e.target.closest('button'))) return; // they answer for themselves
    if (screen !== 'play') {
        if (go) {
            e.preventDefault();
            if (naming) $('#name-form').requestSubmit();
            else $('.actions .primary').click();
        }
        return;
    }
    if (AIM_KEYS[key]) { if (!held || !e.repeat) startAiming(AIM_KEYS[key], key); }
    else if (go) { if (!drag) strike(); }
    else return;
    e.preventDefault();
});
document.addEventListener('keyup', (e) => stopAiming(e.key.toLowerCase()));
window.addEventListener('blur', () => { held = null; dropPull(); });

const canvas = $('#canvas');
canvas.addEventListener('pointerdown', startPull);
canvas.addEventListener('pointermove', movePull);
canvas.addEventListener('pointerup', endPull);
canvas.addEventListener('pointercancel', (e) => { if (drag?.id === e.pointerId) dropPull(); });

for (const button of document.querySelectorAll('[data-aim]')) {
    let done = false; // has the finger going down aimed already, so that the click must not?
    button.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        done = true;
        startAiming(button.dataset.aim, button);
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(end, () => stopAiming(button));
    button.addEventListener('click', (e) => { // alone when it comes from Enter (detail 0) or a screen reader
        if (!done || e.detail === 0) startAiming(button.dataset.aim, button);
        stopAiming(button);
        done = false;
    });
}
// A clicked button must not take the focus, or the next Space would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
// Nor must a click beside the name box take the focus from it.
$('#overlay').addEventListener('mousedown', (e) => {
    if (!$('#name-form').hidden && !e.target.closest('button, input')) e.preventDefault();
});
$('#game').addEventListener('contextmenu', (e) => e.preventDefault()); // a long press is for aiming

$('#btn-putt').addEventListener('click', strike);
$('#btn-menu').addEventListener('click', goHome);
$('#btn-continue').addEventListener('click', carryOn);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-practise').addEventListener('click', () => startPractice(picked));
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);
window.addEventListener('resize', render);

restoreRound();
readyToAim();
if (game.phase === 'over') {
    render();
    showResult(false);
} else showMenu();
requestAnimationFrame(frame);
