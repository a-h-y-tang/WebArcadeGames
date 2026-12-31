// Nine Men's Morris: the words around the board, the menus, input and fitting
// the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Around the board
// ---------------------------------------------------------------------------

function tipText() {
    if (game.state !== 'playing') return '';
    if (game.notice) return game.notice;
    if (game.pos.turn === BLACK) return 'Black is thinking…';
    if (game.hint) return game.draft ? 'Taking the ringed stone is best.' : 'The ringed move is a strong one.';
    if (game.draft) return 'A mill! Take one of the ringed black stones.';
    if (isFresh()) return PLACES[journey.place - 1].tip;
    if (game.pos.hand[WHITE]) return 'Your turn: place a stone on any empty point.';
    const left = QUIET_LIMIT - game.pos.trail.length;
    if (left <= 10) return `Without a mill the game is a draw in ${plural(left, 'turn')}.`;
    if (game.selected >= 0) return 'Now choose where it goes.';
    if (phaseOf(game.board, game.pos, WHITE) === 'flying') return 'Three stones left: they can fly to any empty point.';
    return 'Choose a stone to slide along a line.';
}

function render() {
    const { pos } = game;
    for (const [side, name] of [[WHITE, 'white'], [BLACK, 'black']]) {
        byId(`${name}-left`).textContent = stonesLeft(pos, side);
        byId(`${name}-hand`).textContent = pos.hand[side] ? `${pos.hand[side]} to place` : '';
        byId(`chip-${name}`).classList.toggle('active', game.state === 'playing' && pos.turn === side);
    }

    // Once a game is over the journey has moved on; show the place just played.
    const { place = pick, score = 0, tries = TRIES } = result || journey || {};
    byId('place').textContent = `${place}/${PLACES.length}`;
    byId('score').textContent = score;
    byId('tries').textContent = tries;
    byId('place-name').textContent = `${PLACES[place - 1].name} · ${game.board.label}`;

    byId('tip').textContent = tipText();
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = game.state !== 'playing' || isFresh();
    draw();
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
let pick = 1;          // the place chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

const WHY = {
    won: { few: 'Black is down to two stones.', stuck: 'Black has no move left.' },
    lost: { few: 'You are down to two stones.', stuck: 'You have no move left.' },
    draw: {
        full: 'The board filled up.',
        repeat: 'The same position came up three times.',
        quiet: `There were ${QUIET_LIMIT} turns without a mill.`,
    },
};

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'You play white. Take turns placing stones, then slide them one step along the lines. '
            + 'Three of yours along one line make a mill, and each mill you make takes a black stone. Stones in a mill are safe '
            + 'while there are others to take. With three stones left you may fly to any empty point, except in six men’s morris. '
            + 'A side with two stones, or with no move, has lost. '
            + 'Win a place to go on to the next; you have three tries to lose. Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ["Nine Men's Morris", quote(PLACES[(journey ? journey.place : pick) - 1]),
        'Boards for this old game are still to be seen cut into the cloister seats of English cathedrals. Play it through twelve places of an abbey.',
        journey ? `Continue place ${journey.place}` : 'Begin'];
}

function resultText() {
    const { kind, why, place, points, score, tries, ended, finished } = result;
    const reason = kind === 'left' ? '' : `${WHY[kind][why]} `;
    if (finished) return ['The whole abbey', quote(PLACES[place - 1]), `${reason}You have won all the way through. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `${reason}You reached place ${place}, ${PLACES[place - 1].name}. Your score is ${score}.`, `Begin at place ${place}`];
    if (kind === 'won') return [`${PLACES[place - 1].name} is yours`, quote(PLACES[place - 1]), `${reason}${points} points.`, `On to place ${place + 1}`];
    if (kind === 'lost') return ['Black has this one', '', `${reason}${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', `${reason}It costs you nothing.`, 'Play it again'];
}

function showScreen(name) {
    clearTimeout(timer);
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
    byId('btn-end').hidden = !menu || !journey;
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
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    showPick();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(PLACES[pick - 1]);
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
        for (const text of [i + 1, s.name, s.score, s.place]) row.insertCell().textContent = text;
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
    if (screen === 'result') pick = Math.min(result.place, loadReached());
    showScreen('menu');
}

const canResume = () => game.state === 'playing' && paused;

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitBlack();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.place);
    else if (!journey) newJourney(pick);
    else if (canResume()) resume();
    else playPlace();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-undo').addEventListener('click', undo);
byId('btn-hint').addEventListener('click', showHint);
byId('btn-restart').addEventListener('click', restart);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endJourney);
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
// Playing
// ---------------------------------------------------------------------------

canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    const i = pointNear(((e.clientX - box.left) * viewSize) / box.width, ((e.clientY - box.top) * viewSize) / box.height);
    cursor = -1;
    if (i >= 0) choose(i); else render();
});

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The next point that way: along the same row or column if there is one, or else the nearest. */
function pointToward(board, from, [dx, dy]) {
    const [x, y] = board.points[from];
    let best = from, least = Infinity;
    board.points.forEach(([px, py], i) => {
        const ahead = (px - x) * dx + (py - y) * dy;
        const aside = Math.abs((px - x) * dy) + Math.abs((py - y) * dx);
        const cost = ahead + aside * 10;
        if (ahead > 0 && cost < least) { best = i; least = cost; }
    });
    return best;
}

function moveCursor(direction) {
    document.activeElement.blur(); // or Enter would press the last button clicked
    const count = game.board.points.length;
    // The first press only shows where the keys are.
    cursor = cursor < 0 || cursor >= count ? game.board.near[0][0] : pointToward(game.board, cursor, direction);
    const what = ['empty', 'your stone', 'black stone'][shownCells()[cursor]];
    say(`${pointName(cursor)}, ${what}${targets().includes(cursor) ? ', you can choose it' : ''}.`);
    draw();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    if (ARROWS[e.key] && yourTurn()) {
        e.preventDefault();
        moveCursor(ARROWS[e.key]);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from the last move
        return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && cursor >= 0 && yourTurn()) {
        e.preventDefault();
        choose(cursor);
    } else if (e.key === 'Escape' && screen) {
        if (screen !== 'menu') showMenu();
        else if (canResume()) resume();
    }
    const act = { u: undo, h: showHint, r: restart, m: toggleMenu }[e.key.toLowerCase()];
    if (act) act();
});

function toggleMenu() {
    if (screen === 'menu' && canResume()) resume(); else showMenu();
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MIN_VIEW = 160;
const MAX_VIEW = 800;

/**
 * Makes the board the largest square the window has room for. In a short, wide
 * window, such as a phone on its side, everything else goes beside it.
 */
function fitBoard() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    wrap.classList.toggle('side', side);
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    let roomW = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let roomH = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (side) {
        roomW -= num(getComputedStyle(wrap).getPropertyValue('--column')) + num(getComputedStyle(wrap).columnGap);
    } else {
        for (const part of wrap.children) {
            if (part !== canvas && part.offsetHeight) roomH -= part.offsetHeight + num(getComputedStyle(wrap).rowGap);
        }
    }
    viewSize = Math.max(MIN_VIEW, Math.min(MAX_VIEW, Math.floor(Math.min(roomW, roomH))));
    wrap.style.setProperty('--view', `${viewSize}px`);
    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(viewSize * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) canvas.width = canvas.height = px;
    draw();
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event: compare a cheap key and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

restoreJourney();
pick = loadReached();
game.board = BOARDS[PLACES[(journey ? journey.place : pick) - 1].board]; // the board behind the menu
game.pos = (journey && journey.pos) || newPosition(game.board);
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
