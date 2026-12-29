// Seedtime and Harvest: words, cards, input, fitting the screen and the main loop.

const byId = (id) => document.getElementById(id);
const overlay = byId('overlay');
const boardWrap = byId('board-wrap');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnScores = byId('btn-scores');
const btnHelp = byId('btn-help');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const btnHint = byId('btn-hint');
const btnUndo = byId('btn-undo');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const stillness = () => reduced.matches;

let aimed = -1;     // the furrow being pointed at or focused
let stale = true;   // the picture needs drawing again
const repaint = () => { stale = true; };

function say(text) {
    byId('status').textContent = text;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

const furrows = [0, 1, 2, 3, 4, 5].map((pit) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.pit = pit;
    const aim = (on) => () => {
        if (on) aimed = pit;
        else if (aimed === pit) aimed = -1;
        repaint();
    };
    b.addEventListener('pointerenter', aim(true));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) aim(true)(); }); // not after a tap
    b.addEventListener('pointerleave', aim(false));
    b.addEventListener('blur', aim(false));
    b.addEventListener('click', () => sow(pit));
    byId('furrows').append(b);
    return b;
});

function furrowLabel(pit) {
    const result = sowPit(journey ? journey.board : shown, pit, 1);
    const n = (journey ? journey.board : shown)[pit];
    const name = `Furrow ${pit + 1}, ${n ? seeds(n) : 'empty'}`;
    if (!result) return name;
    if (result.again) return `${name}. The last falls in your barn: another turn`;
    return result.reaped ? `${name}. Reaps ${seeds(result.reaped)}` : name;
}

const setDisabled = (b, off) => b.setAttribute('aria-disabled', off); // `disabled` would drop the focus

/** Brings everything but the picture's motion up to date with the game. */
function refresh() {
    byId('stat-field').textContent = `${journey ? journey.field : 1}/${FIELDS.length}`;
    byId('stat-score').textContent = journey ? journey.score : 0;
    byId('stat-tries').textContent = journey ? journey.tries : START_TRIES;
    const mine = yourTurn();
    furrows.forEach((b, pit) => {
        setDisabled(b, !mine || !journey.board[pit]);
        b.setAttribute('aria-label', furrowLabel(pit));
    });
    setDisabled(btnHint, !mine);
    setDisabled(btnUndo, !canUndo());
    repaint();
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

let card = 'menu';
let pick = loadReached();  // the field chosen on the menu
let shownAt = -Infinity;   // when a result last came up by itself

// A press meant for the board can land just as the result appears, so for the
// first moment the result takes none.
const SETTLE_MS = 500;
const settling = () => performance.now() - shownAt < SETTLE_MS;
const cardOpen = () => !overlay.hidden;
const goingOn = () => !!journey && !isOver();

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** [title, line, words, main button] for a card. */
function cardWords(name) {
    if (name === 'scores') return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') return ['How to Play', '', '', ''];
    if (name === 'menu') {
        const go = goingOn() ? `Go on: ${field().name}` : 'Start';
        return ['Seedtime and Harvest', '', quote(FIELDS[0]), go];
    }
    const [yours, theirs] = [journey.board[YOUR_BARN], journey.board[THEIR_BARN]];
    const barns = `You gathered ${yours}, your neighbour ${theirs}.`;
    const total = `Score ${journey.score}`;
    if (journey.phase === 'won') {
        if (isOver()) {
            const spare = `${TRY_POINTS * journey.tries} of it for tries to spare.`;
            return ['Harvest home!', total, `${barns} The last field paid ${earned}, ${spare}`, 'New journey'];
        }
        return ['A good harvest!', `+${earned}`, `${barns} ${quote(field())}`, `On to ${FIELDS[journey.field].name}`];
    }
    if (journey.phase === 'tied') return ['An even harvest', '', `${barns} No try is lost. Sow the field again.`, 'Sow again'];
    if (isOver()) return ['Journey’s end', total, `${barns} You came to ${field().name}, field ${journey.field} of ${FIELDS.length}.`, 'New journey'];
    const left = journey.tries === 1 ? '1 try' : `${journey.tries} tries`;
    return ['A lean harvest', '', `${barns} You have ${left} left.`, 'Sow again'];
}

function showCard(name) {
    card = name;
    const [title, line, words, action] = cardWords(name);
    byId('card-title').textContent = title;
    byId('card-line').textContent = line;
    byId('card-words').textContent = words;
    const menu = name === 'menu';
    const ended = name === 'result' && isOver();
    btnStart.textContent = action;
    btnStart.hidden = !action;
    btnNew.hidden = !(menu && goingOn());
    btnScores.hidden = btnHelp.hidden = !menu;
    btnHome.hidden = menu;
    byId('help').hidden = name !== 'help';
    byId('picker').hidden = !menu || loadReached() < 2;
    if (menu) showPick();
    nameForm.hidden = !(ended && place >= 0);
    showScores(name === 'scores' || (ended && place < 0));

    overlay.hidden = false;
    byId('play').inert = true;
    overlay.scrollTop = 0;
    if (name === 'result') shownAt = performance.now();
    refresh();
    if (nameForm.hidden) {
        (action ? btnStart : btnHome).focus({ preventScroll: true });
    } else {
        nameInput.value = store.get(NAME_KEY) ? lastName() : '';
        // On a phone this would throw the keyboard over the result.
        if (!TouchControls.enabled) nameInput.focus();
    }
}

function hideCard() {
    overlay.hidden = true;
    byId('play').inert = false;
    refresh();
}

function showPick() {
    const reached = loadReached();
    pick = Math.max(1, Math.min(pick, reached));
    btnNew.textContent = `New journey from field ${pick}`;
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
    setDisabled(btnPrev, pick === 1);
    setDisabled(btnNext, pick === reached);
}

function showScores(visible, mine = -1) {
    const list = visible ? loadScores() : [];
    const table = byId('scores');
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.field]) row.insertCell().textContent = text;
        return row;
    }));
}

/** A name typed but never saved still counts. */
function keepName() {
    if (!nameForm.hidden && nameInput.value.trim()) signScore(place, nameInput.value);
    nameForm.hidden = true;
}

/** Off to the menu from the board, by way of the result if the field is done. */
function leaveBoard() {
    if (inPlay()) goHome();
    else showCard('result');
}

function goHome() {
    // A finished field is behind you: the menu offers what comes next.
    if (goingOn() && !inPlay()) nextField();
    pick = isOver() ? loadReached() : journey.field;
    showCard('menu');
}

/** The main button of whichever card is up. */
function proceed() {
    if (settling()) return;
    keepName();
    if (card === 'result') {
        if (!isOver()) nextField();
        else startJourney(journey.phase === 'won' ? 1 : journey.field);
    } else if (goingOn()) {
        hideCard();
    } else {
        startJourney(pick);
    }
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', () => startJourney(pick));
btnScores.addEventListener('click', () => showCard('scores'));
btnHelp.addEventListener('click', () => showCard('help'));
btnHome.addEventListener('click', () => {
    if (settling()) return;
    keepName();
    if (journey) goHome(); else showCard('menu');
});
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });
nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (settling()) return;
    signScore(place, nameInput.value);
    nameForm.hidden = true;
    showScores(true, place);
    btnStart.focus();
});

btnHint.addEventListener('click', takeHint);
btnUndo.addEventListener('click', undo);
byId('btn-menu').addEventListener('click', leaveBoard);

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/** Moves the focus to the next furrow along that has seed in it. */
function walk(by) {
    const ready = legalMoves(journey.board, 1);
    const now = furrows.indexOf(document.activeElement);
    const next = by > 0 ? ready.find((i) => i > now) : ready.reverse().find((i) => now < 0 || i < now);
    if (next !== undefined) furrows[next].focus();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); // one press, one answer
    if (e.target === nameInput) return;
    const key = e.key.toLowerCase();
    if (cardOpen()) {
        if ((key === 'escape' || key === 'm') && !e.repeat && !btnHome.hidden) btnHome.click();
        else if ((key === 'escape' || key === 'm') && !e.repeat && goingOn()) hideCard();
        return;
    }
    if (/^[1-6]$/.test(key)) { if (!e.repeat) sow(Number(key) - 1); }
    else if (key === 'arrowright' || key === 'arrowdown') walk(1);
    else if (key === 'arrowleft' || key === 'arrowup') walk(-1);
    else if (key === 'h' && !e.repeat) takeHint();
    else if (key === 'u' && !e.repeat) undo();
    else if ((key === 'm' || key === 'escape') && !e.repeat) leaveBoard();
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------
// Fitting the screen, and the main loop
// ---------------------------------------------------------------------------

function fitBoard() {
    const { width, height } = layOut(boardWrap.clientWidth, boardWrap.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    byId('board').style.width = `${width}px`;
    byId('board').style.height = `${height}px`;
    furrows.forEach((b, pit) => {
        const { x, y, w, h } = cells[pit];
        Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    });
    draw();
}
new ResizeObserver(fitBoard).observe(boardWrap);
window.addEventListener('resize', fitBoard); // a new pixel ratio can leave the size alone

let autoStep = true; // the tests turn this off and call step() themselves
let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    if (stale) {
        stale = false;
        draw();
    }
    requestAnimationFrame(frame);
}

journey = loadJourney();
if (journey) {
    if (inPlay()) freshBoard(); else nextField();
    pick = journey.field;
}
// The touch layer sets itself up when the page has been read, so the first card waits for it.
document.addEventListener('DOMContentLoaded', () => {
    say(journey && journey.turn === 2 ? 'Your neighbour is thinking…' : 'Your turn. Choose a furrow to sow.');
    showCard('menu');
    fitBoard();
    requestAnimationFrame(frame);
});
