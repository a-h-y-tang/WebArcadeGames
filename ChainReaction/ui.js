// Chain Reaction: the words around the field, the menus, input and fitting the
// screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnPair = byId('btn-pair');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Around the field
// ---------------------------------------------------------------------------

function tipText() {
    if (game.state !== 'playing') return '';
    if (game.notice) return game.notice;
    if (game.hint >= 0) return 'The ringed plot is a strong one.';
    const side = sideToMove(game.pos);
    if (game.pair) return `${NAMES[side]}’s turn: plant in an empty plot or a ${NAMES[side].toLowerCase()} one.`;
    if (side === BLUE) return 'Blue is thinking…';
    return isFresh() ? FIELDS[journey.field - 1].tip : 'Your turn: plant in an empty plot or a red one.';
}

/** How many plots each side has on the screen, which during bursts is behind the real position. */
function renderCounts() {
    const pos = shownPosition();
    byId('red-left').textContent = plotsOf(pos, RED);
    byId('blue-left').textContent = plotsOf(pos, BLUE);
}

function render() {
    renderCounts();
    const side = sideToMove(game.pos);
    byId('chip-red').classList.toggle('active', game.state === 'playing' && side === RED);
    byId('chip-blue').classList.toggle('active', game.state === 'playing' && side === BLUE);
    byId('red-label').textContent = game.pair ? 'Red' : 'You';
    wrap.classList.toggle('pair', game.pair);

    // Once a field is over the journey has moved on; show the one just played.
    const { field = pick, score = 0, tries = TRIES } = (!game.pair && result) || journey || {};
    byId('field').textContent = `${field}/${FIELDS.length}`;
    byId('score').textContent = score;
    byId('tries').textContent = tries;
    byId('field-name').textContent = game.pair ? 'Two players' : FIELDS[field - 1].name;

    byId('tip').textContent = tipText();
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = !canRestart();
    maybeFit();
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
let pick = 1;          // the field chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'You are red. Take turns with blue to plant a flower, in an empty plot or one of your own. '
            + 'The dots in a plot show how many flowers it needs. When it has them all it bursts: one flower goes into each '
            + 'plot beside it, and any flowers there become yours. That can make those plots burst too. '
            + 'Take every blue flower to win and go on to the next field. You have three tries to lose. '
            + 'Winning in fewer turns pays more; each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Chain Reaction', quote(FIELDS[(journey ? journey.field : pick) - 1]),
        'Plant flowers until a plot is full. It bursts, and its flowers take over the plots around it.',
        journey ? `Continue field ${journey.field}` : 'Begin'];
}

function resultText() {
    const { kind, winner, field, points, score, tries, ended, finished } = result;
    if (kind === 'pair') return [`${NAMES[winner]} wins!`, '', `Every flower on the field is ${NAMES[winner].toLowerCase()}.`, 'Play again'];
    const { name } = FIELDS[field - 1];
    if (finished) return ['All twelve fields', quote(FIELDS[field - 1]), `Every one of them is red. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `You reached field ${field}, ${name}. Your score is ${score}.`, `Begin at field ${field}`];
    if (kind === 'won') return [`${name}: all red`, quote(FIELDS[field - 1]), `${points} points.`, `On to field ${field + 1}`];
    return ['Blue has this one', '', `${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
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
    btnPair.hidden = !menu;
    btnPair.textContent = loadPair() ? 'Continue two players' : 'Two players';
    byId('btn-scores').hidden = !menu;
    byId('btn-help').hidden = !menu;
    byId('btn-end').hidden = !menu || !journey;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && Boolean(result.ended);
    signing = ended && rankOf(result.score) >= 0;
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
    paused = false;
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the field
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    showPick();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(FIELDS[pick - 1]);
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
        for (const text of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = text;
        return row;
    }));
}

/** Signs with the name in the box and remembers it, or if it is blank with `otherwise`. Returns the rank. */
function sign(otherwise) {
    signing = false;
    const name = nameInput.value.trim();
    if (name) store.set(NAME_KEY, cleanName(name));
    return signScore(name || otherwise);
}

/** A top five score left without signing is kept, under the last name used if none was typed. */
function keepUnsignedScore() {
    if (signing) sign(store.get(NAME_KEY));
}

function showMenu() {
    keepUnsignedScore();
    if (game.state === 'over' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result' && result.field) pick = Math.min(result.field, loadReached());
    showScreen('menu');
}

const canResume = () => game.state === 'playing' && paused;

/** Closes the menu over a game still being played. */
function resume() {
    hideOverlay();
    awaitBlue(motionLeft());
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.kind === 'pair') playPair();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.field);
    else if (!journey) newJourney(pick);
    else if (canResume() && !game.pair) resume();
    else playField();
}

btnStart.addEventListener('click', proceed);
btnPair.addEventListener('click', () => { if (canResume() && game.pair) resume(); else playPair(); });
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
    const rank = sign('');
    nameForm.hidden = true;
    showScores(true, rank);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    cursor = -1;
    choose(plotAt(e.clientX - box.left, e.clientY - box.top));
});

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The next plot that way: along the same row or column if there is one, or else the nearest. */
function plotToward(board, from, [dx, dy]) {
    const [x, y] = board.plots[from];
    let best = from, least = Infinity;
    board.plots.forEach(([px, py], i) => {
        const ahead = (px - x) * dx + (py - y) * dy;
        const aside = Math.abs((px - x) * dy) + Math.abs((py - y) * dx);
        const cost = ahead + aside * 10;
        if (ahead > 0 && cost < least) { best = i; least = cost; }
    });
    return best;
}

function moveCursor(direction) {
    document.activeElement.blur(); // or Enter would press the last button clicked
    // The first press only shows where the keys are.
    cursor = game.board.plots[cursor] ? plotToward(game.board, cursor, direction) : 0;
    const held = game.pos[cursor];
    say(`${plotName(cursor)}, ${held ? `${Math.abs(held)} ${NAMES[Math.sign(held)].toLowerCase()}` : 'empty'}, `
        + `bursts at ${game.board.near[cursor].length}.`);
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
        if (onButton) e.preventDefault(); // but not to a key still held from the last turn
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

const MIN_PLOT = 24;
const MAX_PLOT = 110;
const MIN_WIDTH = 360; // for what is around a narrow field

/**
 * Makes the plots the largest the window has room for. In a short, wide window,
 * such as a phone on its side, everything else goes beside the field.
 */
function fitField() {
    const num = (v) => parseFloat(v) || 0;
    const { cols, rows } = game.board;
    wrap.classList.toggle('side', innerWidth > innerHeight * 1.2 && innerHeight < 560);
    const body = getComputedStyle(document.body);
    const style = getComputedStyle(wrap);
    const fullW = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let roomW = fullW;
    let roomH = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (wrap.classList.contains('side')) {
        roomW -= num(style.getPropertyValue('--column')) + num(style.columnGap);
    } else {
        wrap.style.setProperty('--width', `${Math.min(fullW, MIN_WIDTH)}px`); // the narrowest it can be, so the tallest
        for (const part of wrap.children) {
            if (part !== canvas && part.offsetHeight) roomH -= part.offsetHeight + num(style.rowGap);
        }
    }
    view.size = Math.max(MIN_PLOT, Math.min(MAX_PLOT, Math.floor(Math.min(roomW / cols, roomH / rows))));
    const [width, height] = [cols * view.size, rows * view.size];
    wrap.style.setProperty('--width', `${Math.max(width, Math.min(fullW, MIN_WIDTH))}px`);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    // Back the canvas with real device pixels so it stays sharp.
    const sharp = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
    draw();
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event: compare a cheap key and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className,
        game.board.cols, game.board.rows].join();
    if (key === fitKey) return;
    fitKey = key;
    fitField();
}

restoreJourney();
pick = loadReached();
showBoard(journey ? journey.field : pick, journey && journey.pos); // behind the menu
showScreen('menu');
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
