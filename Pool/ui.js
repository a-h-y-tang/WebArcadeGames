// 8-Ball Pool: the words round the table, the menus, input and fitting the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const btnShoot = byId('btn-shoot');
const nameForm = byId('name-form');
const nameInput = byId('name-input');
const powerBar = byId('power');

const onTouch = () => document.documentElement.classList.contains('tc-touch');

// ---------------------------------------------------------------------------
// Round the table
// ---------------------------------------------------------------------------

// What has just happened, by game.note.key.
const NOTES = {
    hold: () => 'Hold to build up power, then let go.',
    rack: () => 'Press R again to rack up afresh.',
    cue: () => 'Foul: the cue ball went down.',
    none: () => 'Foul: no ball was hit.',
    wrong: () => 'Foul: the wrong ball was hit first.',
    respot: () => 'The 8 went down on the break, so it is put back.',
    groups: (side) => `${sideName(side)} ${isPlural(side) ? 'have' : 'has'} the ${GROUPS[game.match.groups[side]].toLowerCase()}.`,
    again: () => 'Down it goes!',
    missed: () => '',
};
const GROUPS = { solid: 'Solids', stripe: 'Stripes' };
const isPlural = (side) => !duo && side === 0; // "You have", but "Ruth has"

/** Whose turn it is, and for what. */
function turnText() {
    const { world, match } = game;
    const due = mustHit(match, world, match.turn);
    const what = !match.broken ? 'to break' : due === 'eight' ? 'to play for the 8 ball' : 'to play';
    return isPlural(match.turn) ? `Your turn${what === 'to play' ? '' : ` ${what}`}.` : `${sideName(match.turn)} ${what}.`;
}

function messageText() {
    if (game.state === 'over') return `${sideName(game.winner)} ${isPlural(game.winner) ? 'win' : 'wins'}!`;
    if (game.state !== 'aiming') return '';
    const note = game.note ? NOTES[game.note.key](game.note.side) : '';
    return game.note && ['hold', 'rack'].includes(game.note.key) ? note : `${note} ${turnText()}`.trim();
}

function setText(el, text) {
    if (el.textContent !== String(text)) el.textContent = text;
}

/** Everything that changes between shots. What moves is drawn in drawFrame(). */
function render() {
    const { score = 0, tries = TRIES } = (duo ? null : result || journey) || {};
    const room = duo ? 1 : roomNumber();
    for (const el of document.querySelectorAll('.solo')) el.hidden = duo;
    setText(byId('room'), `${room}/${ROOMS.length}`);
    setText(byId('score'), score);
    setText(byId('tries'), tries);
    setText(byId('p1-name'), duo ? 'Player 1' : 'You');
    setText(byId('p2-name'), duo ? 'Player 2' : ROOMS[room - 1].rival);
    for (const side of [0, 1]) renderSide(side);
    setText(byId('message'), messageText());
    renderFrame();
    maybeFit();
}

function renderSide(side) {
    const { world, match, state } = game;
    const group = match.groups[side];
    const panel = byId(`p${side + 1}`);
    panel.classList.toggle('active', state !== 'over' && match.turn === side);
    const left = group ? leftOf(world, group) : 7;
    setText(byId(`p${side + 1}-group`), !group ? 'Open table' : left ? `${GROUPS[group]}, ${left} left` : 'The 8 ball');
    const ids = world.balls.filter((b) => b.kind === group).map((b) => b.id);
    byId(`p${side + 1}-pips`).replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const pip = document.createElement('i');
        const id = ids[i];
        if (id) pip.style.setProperty('--ball', colorOf(id));
        pip.className = !id ? 'open' : world.balls[id].potted ? 'down' : group;
        return pip;
    }));
}

/** The controls that follow the cue. */
function renderFrame() {
    const yours = yourTurn();
    const percent = Math.round(game.power * 100);
    if (powerBar.value !== String(percent)) powerBar.value = percent;
    setText(byId('power-text'), `${percent}%`);
    for (const el of [btnShoot, powerBar, byId('btn-left'), byId('btn-right')]) {
        if (el.disabled === yours) el.disabled = !yours;
    }
}

// Everything said in one go is read out together.
let spoken = [];
function say(text) {
    if (!spoken.length) {
        queueMicrotask(() => {
            byId('live').textContent = spoken.join(' ');
            spoken = [];
        });
    }
    spoken.push(text);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help', or '' over a game
let pick = 1;          // the room chosen on the menu
let ending = false;    // End journey has been pressed once
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const HELP = 'Pot all seven of your balls, solids or stripes, and then the 8 ball. '
    + 'The first ball down decides who has which. Pot one of yours and you play again. '
    + 'It is a foul, and ends your turn, if the cue ball goes down, hits nothing, or hits the wrong ball first. '
    + 'Potting the 8 ball too early, or with a foul, loses the game, except on the break, when it is put back. ';
const HELP_KEYS = 'Aim with the mouse, hold the button to build up power, and let go to shoot. Escape lets you think again. '
    + 'Or turn the cue with the left and right arrows, set the power with up and down, and press Enter.';
const HELP_TOUCH = 'Touch the table where you want to aim. Turn the cue finely with the arrows, set the power, and tap Shoot.';

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') return ['How to play', '', HELP + (onTouch() ? HELP_TOUCH : HELP_KEYS), ''];
    if (name === 'result') return resultText();
    return ['8-Ball Pool', quote(ROOMS[(journey ? journey.room : pick) - 1]),
        'Twelve friendly tables, each with a better player waiting. Or two players on one screen.',
        journey ? `Continue in room ${journey.room}` : 'Begin'];
}

function resultText() {
    const { kind, room, points, score, tries, ended, finished, winner } = result;
    if (kind === 'duo') return [`Player ${winner + 1} wins`, '', 'Well played, both.', 'Play again'];
    const { name, rival } = ROOMS[room - 1];
    if (finished) return ['All twelve rooms', quote(ROOMS[room - 1]), `You have won at every table. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `${kind === 'lost' ? `${rival} wins. ` : ''}You reached room ${room}, ${name}. Your score is ${score}.`, `Begin in room ${room}`];
    if (kind === 'won') return ['You win', quote(ROOMS[room - 1]), `${name}: ${points} points.`, `On to room ${room + 1}`];
    return [`${rival} wins`, '', `${points} points for your balls. ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
}

function showScreen(name) {
    dropCharge();
    turnCue(0);
    paused = true;
    screen = name;
    const [title, verse, text, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-verse').textContent = verse;
    byId('overlay-text').textContent = text;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    byId('btn-scores').hidden = !menu;
    byId('btn-help').hidden = !menu;
    byId('btn-duo').hidden = !menu;
    byId('btn-duo').textContent = loadDuo() ? 'Two players: continue' : 'Two players';
    byId('btn-end').hidden = !menu || !journey;
    byId('btn-end').textContent = 'End journey';
    ending = false;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended) && rankOf(result.score) >= 0;
    if (ended && !signing) signScore(''); // not a top score: only clears the save
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the name would throw the keyboard over the result.
    (signing && !onTouch() ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the table
}

function choosePick(n) {
    pick = clamp(n, 1, loadReached());
    showPick();
    render();
    draw();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${ROOMS[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(ROOMS[pick - 1]);
    // Not `disabled`, which would drop the focus.
    byId('btn-prev').setAttribute('aria-disabled', pick === 1);
    byId('btn-next').setAttribute('aria-disabled', pick === loadReached());
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.room]) row.insertCell().textContent = text;
        return row;
    }));
}

/** A top five score left without signing is kept under the last name used. */
function keepUnsignedScore() {
    if (!signing) return;
    signing = false;
    signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function showMenu() {
    keepUnsignedScore();
    if (game.state === 'over' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result') {
        if (result.room) pick = Math.min(result.room, loadReached());
        result = null;
        duo = false;
        game.state = 'idle';
    }
    showScreen('menu');
}

const canResume = () => paused && (game.state === 'aiming' || game.state === 'rolling');

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.kind === 'duo') startDuo();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.room);
    else if (!journey) newJourney(pick);
    else if (canResume() && !duo) resume();
    else playRoom();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-duo').addEventListener('click', () => { if (canResume() && duo) resume(); else startDuo(); });
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
// Asked twice, as it cannot be undone.
byId('btn-end').addEventListener('click', () => {
    if (ending) {
        endJourney();
    } else {
        ending = true;
        byId('btn-end').textContent = 'Press again to end';
    }
});
byId('btn-prev').addEventListener('click', () => choosePick(pick - 1));
byId('btn-next').addEventListener('click', () => choosePick(pick + 1));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    signing = false;
    const name = nameInput.value.trim();
    if (name) store.set(NAME_KEY, cleanName(name));
    const rank = signScore(name);
    nameForm.hidden = true;
    showScores(true, rank);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

function aimAt(e) {
    if (game.charging && e.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    const at = toTable(e.clientX - box.left, e.clientY - box.top);
    const cue = game.world.balls[0];
    if (Math.hypot(at.x - cue.x, at.y - cue.y) > R) setAim(Math.atan2(at.y - cue.y, at.x - cue.x));
}

let mouseCharging = false; // and not the Space key

function endMouseCharge() {
    mouseCharging = false;
    releaseCharge();
}

// The mouse aims as it moves and charges while its button is down. A finger
// covers what it points at, so it only aims: Shoot plays the shot.
canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId); // so that letting go off the table is noticed
    aimAt(e);
    if (e.pointerType !== 'mouse') return;
    beginCharge();
    mouseCharging = game.charging;
});
canvas.addEventListener('pointermove', (e) => {
    // While one button is down, others come and go as moves.
    if (mouseCharging && e.button === 2) dropCharge();
    else if (mouseCharging && !(e.buttons & 1)) endMouseCharge();
    if (e.isPrimary && (e.pointerType === 'mouse' || e.buttons)) aimAt(e);
});
canvas.addEventListener('pointerup', () => { if (mouseCharging) endMouseCharge(); });
canvas.addEventListener('pointercancel', dropCharge);
// A laptop with a touch screen gets the touch buttons once a finger or pen is used.
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') document.documentElement.classList.add('tc-touch');
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

powerBar.addEventListener('input', () => setPower(powerBar.value / 100));
btnShoot.addEventListener('click', shootNow);

for (const [id, way] of [['btn-left', -1], ['btn-right', 1]]) {
    const button = byId(id);
    button.addEventListener('pointerdown', (e) => {
        if (e.button === 0) turnCue(way);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
        button.addEventListener(type, () => turnCue(0));
    }
    button.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press is only a long press
    button.addEventListener('click', (e) => { // from a keyboard or a screen reader
        if (e.detail === 0) {
            turnCue(way);
            turnCue(0);
        }
    });
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

const TURN_KEYS = { ArrowLeft: -1, ArrowRight: 1 };
const POWER_KEYS = { ArrowUp: POWER_STEP, ArrowDown: -POWER_STEP };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (screen) {
        if (e.key === 'Escape') leaveScreen();
        else if (e.key.toLowerCase() === 'm' && canResume()) resume();
        return;
    }
    if (TURN_KEYS[e.key] || POWER_KEYS[e.key] || (e.key === ' ' && !onButton)) e.preventDefault();
    if (POWER_KEYS[e.key]) {
        if (!game.charging) setPower(game.power + POWER_KEYS[e.key]);
        return;
    }
    if (e.repeat) return;
    if (TURN_KEYS[e.key]) turnCue(TURN_KEYS[e.key]);
    else if (e.key === ' ' && !onButton) beginCharge();
    else if (e.key === 'Enter' && !onButton && !game.charging) shootNow();
    else if (e.key === 'Escape') dropCharge();
    else if (e.key.toLowerCase() === 'm') showMenu();
    else if (e.key.toLowerCase() === 'r') rackAgain();
});
document.addEventListener('keyup', (e) => {
    if (TURN_KEYS[e.key] === game.turning) turnCue(0);
    if (e.key === ' ') releaseCharge();
});
window.addEventListener('blur', () => {
    dropCharge();
    turnCue(0);
});

function leaveScreen() {
    if (screen !== 'menu') showMenu();
    else if (canResume()) resume();
}

/** Two people may start afresh. Asked twice, as it cannot be undone. */
function rackAgain() {
    if (!duo || !yourTurn()) return;
    if (game.note && game.note.key === 'rack') {
        saveDuo(null);
        startDuo();
    } else {
        game.note = { key: 'rack' };
        render();
    }
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_SCALE = 2;

/**
 * Makes the table as large as the window has room for, on end if that is
 * larger. In a short, wide window everything else goes beside it.
 */
function fitTable() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 500;
    wrap.classList.toggle('side', side);
    wrap.style.setProperty('--view', '0px'); // or the old width could decide how the words wrap
    const num = (v) => parseFloat(v) || 0;
    const body = getComputedStyle(document.body);
    const style = getComputedStyle(wrap);
    let roomW = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let roomH = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (side) {
        roomW -= num(style.getPropertyValue('--column')) + num(style.columnGap);
    } else {
        for (const part of wrap.children) {
            if (part !== canvas && part.offsetHeight) roomH -= part.offsetHeight + num(style.rowGap);
        }
    }
    const flat = Math.min(roomW / TABLE_W, roomH / TABLE_H);
    const onEnd = Math.min(roomW / TABLE_H, roomH / TABLE_W);
    const upright = onEnd > flat;
    const scale = clamp(Math.max(flat, onEnd), 0.3, MAX_SCALE);
    const w = Math.floor((upright ? TABLE_H : TABLE_W) * scale);
    const h = Math.floor((upright ? TABLE_W : TABLE_H) * scale);
    Object.assign(view, { w, h, scale, upright });
    wrap.style.setProperty('--view', `${w}px`);
    canvas.style.height = `${h}px`;
    // Back the canvas with real device pixels so it stays sharp.
    const sharp = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * sharp);
    canvas.height = Math.round(h * sharp);
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event: compare a cheap key and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className, duo].join();
    if (key === fitKey) return;
    fitKey = key;
    fitTable();
    draw();
}

// ---------------------------------------------------------------------------
// Starting up
// ---------------------------------------------------------------------------

let last = 0;
function frame(time) {
    const dt = Math.min(0.1, (time - last) / 1000); // a hidden page stands still
    last = time;
    maybeFit();
    if (!paused) {
        advance(dt);
        renderFrame();
        draw();
    }
    requestAnimationFrame(frame);
}

restoreJourney();
pick = loadReached();
// The table behind the menu.
const behind = journey && journey.table;
game.world = new World(ROOMS[(journey ? journey.room : pick) - 1]).rack();
game.match = newMatch();
if (behind) {
    game.world.load(behind.balls);
    Object.assign(game.match, { groups: behind.groups, turn: behind.turn, broken: behind.broken });
}
showScreen('menu');
requestAnimationFrame(frame);
