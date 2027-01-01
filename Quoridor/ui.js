// Hedge of Thorns: the words around the board, the menus, input and fitting
// the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

// ---------------------------------------------------------------------------
// Around the board
// ---------------------------------------------------------------------------

const hasMouse = () => !document.documentElement.classList.contains('tc-touch');

let notice = '';       // why something was refused, until the next thing is done
let roundWay = null;   // the way pressed when there are two ways round the other traveller

/** Forgets what was half done or said about a position or hint that is no longer there. */
let shown = {};
function forgetStale() {
    if (shown.pos !== game.pos) ghost = null;
    if (shown.pos !== game.pos || shown.hint !== game.hint) {
        notice = '';
        roundWay = null;
    }
    shown = { pos: game.pos, hint: game.hint };
}

function tipText() {
    const { pos, past, hint } = game;
    if (game.state !== 'playing') return '';
    if (notice) return notice;
    if (hint) return hint.walk === undefined ? 'The orange hedge is a strong move.' : 'The ringed square is a strong move.';
    if (!yourTurn()) return 'The other traveller is thinking…';
    if (ghost) {
        if (!canPlant(pos, held())) return whyNot(held());
        return hasMouse() ? 'Plant it here, turn it, or move it.' : 'Tap it again or Plant to plant it. Drag to move it.';
    }
    const [mine, theirs] = [pos.turn, 1 - pos.turn].map((side) => plural(distance(pos, side), 'step'));
    if (twoPlayers) return `${sideName(pos.turn)} to play: ${mine} from home, ${sideName(1 - pos.turn)} ${theirs}.`;
    if (!past.length) return FIELDS[journey.field - 1].tip;
    return `Your turn. You are ${mine} from home, they are ${theirs}.`;
}

/** The hedge being held out, as a move. */
const held = () => ({ ...ghost, o: aim });

/** Why a hedge may not be planted. */
function whyNot(hedge) {
    if (!game.pos.left[game.pos.turn]) return 'You have no hedges left. You can only walk.';
    if (!fits(game.pos, hedge)) return 'Another hedge is in the way there.';
    return 'That would shut a traveller in. There must always be a way home.';
}

function render() {
    const { pos } = game;
    const playing = game.state === 'playing';
    forgetStale();
    if (!yourTurn()) ghost = null;
    byId('hedges-you').textContent = pos.left[YOU];
    byId('hedges-them').textContent = pos.left[THEM];
    byId('label-you').textContent = twoPlayers ? 'Blue' : 'Your hedges';
    byId('label-them').textContent = twoPlayers ? 'Rose' : 'Theirs';
    byId('chip-you').classList.toggle('active', playing && pos.turn === YOU);
    byId('chip-them').classList.toggle('active', playing && pos.turn === THEM);

    // Once a game is over the journey has moved on; show the field just played.
    const from = twoPlayers ? null : { tries: TRIES, score: 0, field: pick, ...journey, ...result };
    byId('field').textContent = from ? `${from.field}/${FIELDS.length}` : '—';
    byId('score').textContent = from ? from.score : '—';
    byId('tries').textContent = from ? from.tries : '—';
    const field = from && FIELDS[from.field - 1];
    byId('field-name').textContent = field ? `${field.name} · ${field.ref}` : 'Two players';

    byId('tip').textContent = tipText();
    byId('btn-turn').disabled = !yourTurn();
    byId('btn-plant').disabled = !ghost || !canPlant(pos, held());
    byId('btn-undo').disabled = !canUndo();
    byId('btn-hint').disabled = !yourTurn();
    byId('btn-restart').disabled = !playing;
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

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help'
let pick = 1;          // the field chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'You are the traveller in blue. Reach any square of the far row before the other traveller '
            + 'reaches yours. On your turn, either walk one square or plant a hedge two squares long to make their way longer. '
            + `${hasMouse() ? 'Click a marked square to walk, or a gap between squares to plant.'
                : 'Tap a marked square to walk. Tap anywhere else to hold out a hedge, then drag it, turn it, and plant it.'} `
            + 'Nobody may be shut in. If you meet face to face, you can pass straight over. '
            + 'Win a field to go on to the next; you have three tries to lose. Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Hedge of Thorns', quote(FIELDS[FIELDS.length - 1]), 'Two travellers, one field. Be first across it.',
        journey ? `Continue field ${journey.field}` : 'Begin'];
}

function resultText() {
    const { winner, lead, field, points, score, tries, ended, finished } = result;
    const left = plural(lead, 'step');
    if (result.twoPlayers) return [`${sideName(winner)} is home first`, '', `${sideName(1 - winner)} had ${left} to go.`, 'Play again'];
    if (finished) return ['All twelve fields', quote(FIELDS[field - 1]), `They had ${left} to go. Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `You reached field ${field}, ${FIELDS[field - 1].name}. Your score is ${score}.`, `Begin at field ${field}`];
    if (winner === YOU) return [FIELDS[field - 1].name, quote(FIELDS[field - 1]), `Home first! They had ${left} to go. ${points} points.`, `On to field ${field + 1}`];
    return ['They are home first', '', `You had ${left} to go. ${plural(tries, 'try', 'tries')} left.`, 'Try again'];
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
    for (const id of ['btn-two', 'btn-scores', 'btn-help']) byId(id).hidden = !menu;
    byId('btn-two').textContent = twoPlayers && game.state === 'playing' ? 'Back to two players' : 'Two players';
    byId('btn-end').hidden = !menu || !journey;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || Boolean(journey) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended) && rankOf(result.score) >= 0;
    if (ended && !signing) signScore(null); // not a top score: only clears the save
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (ended && !signing));

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the name would throw the keyboard over the result.
    (signing && hasMouse() ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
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
    if (screen === 'result' && result && result.field) pick = Math.min(result.field, loadReached());
    showScreen('menu');
}

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitAnswer();
    render();
}

const canResume = () => game.state === 'playing' && paused;

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.twoPlayers) playTwo();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.field);
    else if (!journey) newJourney(pick);
    else if (canResume() && !twoPlayers) resume();
    else playField();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', showMenu);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-turn').addEventListener('click', turnHedge);
byId('btn-plant').addEventListener('click', plantHeld);
byId('btn-undo').addEventListener('click', undo);
byId('btn-hint').addEventListener('click', showHint);
byId('btn-restart').addEventListener('click', restart);
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-end').addEventListener('click', endJourney);
byId('btn-two').addEventListener('click', () => {
    if (canResume() && twoPlayers) resume(); else playTwo();
});
byId('btn-prev').addEventListener('click', () => { pick = Math.max(1, pick - 1); showPick(); });
byId('btn-next').addEventListener('click', () => { pick = Math.min(loadReached(), pick + 1); showPick(); });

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

/** Shows something new: whatever was said about the last thing no longer matters. */
function refresh() {
    notice = '';
    roundWay = null;
    render();
}

function turnHedge() {
    if (!yourTurn()) return;
    aim = aim === 'h' ? 'v' : 'h';
    refresh();
    say(`Hedge ${aim === 'h' ? 'across' : 'upright'}.`);
}

/** Plays a person's move, or says why it cannot be. */
function tryMove(move) {
    if (!yourTurn()) return;
    notice = '';
    roundWay = null;
    const slot = ghost;
    ghost = null;
    hover = null;
    if (choose(move) || move.walk !== undefined) return;
    ghost = slot;
    notice = whyNot(move);
    say(notice);
    render();
}

function plantHeld() {
    if (ghost) tryMove(held());
}

const sameSlot = (a, b) => Boolean(a && b) && a.r === b.r && a.c === b.c;

function pointAt(e) {
    const box = canvas.getBoundingClientRect();
    return whatIsAt(((e.clientX - box.left) * viewSize) / box.width, ((e.clientY - box.top) * viewSize) / box.height);
}

// A mouse shows the hedge as it moves and plants it with a click. A finger hides
// what is under it, so a tap or a drag only holds the hedge out, and a second tap
// on it, or Plant, plants it.
let touch = null;      // the finger that is down: { id, x, y, dragged }
let byTouch = false;   // whether the last thing to press on the field was a finger

canvas.addEventListener('pointerdown', (e) => {
    byTouch = e.pointerType === 'touch';
    if (byTouch && e.isPrimary) touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
});

canvas.addEventListener('pointermove', (e) => {
    if (!yourTurn()) return;
    const at = pointAt(e);
    if (e.pointerType !== 'touch') {
        const next = at.walk !== undefined ? { walk: at.walk } : at.inside ? null : { slot: at.slot };
        if (JSON.stringify(next) === JSON.stringify(hover)) return;
        hover = next;
        draw();
        return;
    }
    if (!touch || touch.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 12) touch.dragged = true;
    if (!touch.dragged || sameSlot(at.slot, ghost)) return;
    ghost = at.slot;
    refresh();
});

canvas.addEventListener('pointerleave', () => {
    if (!hover) return;
    hover = null;
    draw();
});

canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!byTouch) turnHedge(); // on a phone this is only a long press
});

canvas.addEventListener('click', (e) => {
    if (!yourTurn() || (byTouch && touch && touch.dragged)) return;
    const { walk, slot, inside } = pointAt(e);
    if (walk !== undefined) {
        tryMove({ walk });
    } else if (byTouch && !sameSlot(slot, ghost)) {
        ghost = slot;
        refresh();
    } else if (byTouch || !inside) {
        tryMove({ ...slot, o: aim });
    }
});

const ARROWS = {
    ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, // as in WAYS
};

/** An arrow walks, or moves the hedge if one is held out. */
function pressArrow(way) {
    const { pos } = game;
    const [dr, dc] = WAYS[way];
    if (ghost) {
        const keep = (v) => Math.max(0, Math.min(pos.size - 2, v));
        ghost = { r: keep(ghost.r + dr), c: keep(ghost.c + dc) };
        refresh();
        say(`${moveText(pos, held())}${canPlant(pos, held()) ? '' : ', not allowed'}`);
        return;
    }
    const walks = walksFor(pos, pos.turn);
    const [r, c] = cellPlace(pos, pos.at[pos.turn]);
    const [fr, fc] = cellPlace(pos, pos.at[1 - pos.turn]);
    const reach = (row, col) => walks.find((i) => i === cellIndex(pos, row, col));

    // Already leaning on the other traveller: this arrow says which way round.
    if (roundWay !== null && way % 2 !== roundWay % 2) {
        tryMove({ walk: reach(fr + dr, fc + dc) });
        return;
    }
    if (fr !== r + dr || fc !== c + dc) {
        const walk = r + dr < 0 || c + dc < 0 || c + dc >= pos.size ? undefined : reach(r + dr, c + dc);
        if (walk !== undefined) tryMove({ walk });
        return;
    }
    // Face to face: over, or round.
    const ways = walks.filter((i) => {
        const [wr, wc] = cellPlace(pos, i);
        return dr ? wr === fr || (wr === fr + dr && wc === fc) : wc === fc || (wc === fc + dc && wr === fr);
    });
    if (ways.length === 1) {
        tryMove({ walk: ways[0] });
    } else if (ways.length === 2) {
        roundWay = way;
        notice = `Two ways round: press ${dr ? '← or →' : '↑ or ↓'} to choose.`;
        say(notice);
        render();
    }
}

/** Holds out a hedge just ahead of the other traveller, where it is most often wanted. */
function holdHedge() {
    const { pos } = game;
    const [r, c] = cellPlace(pos, pos.at[1 - pos.turn]);
    const keep = (v) => Math.max(0, Math.min(pos.size - 2, v));
    ghost = { r: keep(pos.turn === YOU ? r : r - 1), c: keep(c) };
    hover = null;
    refresh();
    say(`Holding out a hedge, ${moveText(pos, held())}.`);
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const way = ARROWS[key];
    if (way !== undefined && !paused) {
        e.preventDefault();
        if (yourTurn() && (ghost || !e.repeat)) pressArrow(way);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from the last move
        return;
    }
    if ((key === 'Enter' || key === ' ') && !onButton && yourTurn()) {
        e.preventDefault();
        if (ghost) plantHeld(); else holdHedge();
    } else if (key === 'Escape') {
        if (ghost) { ghost = null; refresh(); } else if (!overlay.hidden && screen !== 'menu') showMenu(); else if (canResume()) resume();
    }
    const act = { u: undo, h: showHint, r: turnHedge, m: toggleMenu }[key];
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
game.pos = (journey && journey.board && unpackPosition(journey.field, journey.board))
    || newPosition(FIELDS[(journey ? journey.field : pick) - 1]); // the field behind the menu
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
