// Two Great Lights: the words around the board, the menus, input and fitting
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

function tipText() {
    if (game.state !== 'playing') return '';
    if (game.hint) return 'The ringed square is a strong move.';
    if (game.notice) return game.notice;
    if (twoPlayers) return `${sideName(game.currentPlayer)} to play.`;
    if (game.currentPlayer === MOON) return 'The moon is thinking…';
    const { sun, moon } = game.scores();
    return sun + moon < 10 ? SKIES[journey.sky - 1].tip : 'Your turn: choose a marked square.';
}

function render() {
    const { sun, moon } = game.scores();
    const playing = game.state === 'playing';
    byId('sun-score').textContent = sun;
    byId('moon-score').textContent = moon;
    byId('chip-sun').classList.toggle('active', playing && game.currentPlayer === SUN);
    byId('chip-moon').classList.toggle('active', playing && game.currentPlayer === MOON);

    // Once a game is over the journey has moved on; show the sky just played.
    const from = twoPlayers ? null : { ...journey, ...result };
    const sky = from && (from.sky || pick);
    byId('sky').textContent = sky ? `${sky}/${SKIES.length}` : '—';
    byId('score').textContent = from ? from.score || 0 : '—';
    byId('tries').textContent = from ? from.tries ?? (result ? 0 : TRIES) : '—';
    byId('sky-name').textContent = sky ? `${SKIES[sky - 1].name} · ${SKIES[sky - 1].ref}` : 'Two players';

    byId('tip').textContent = tipText();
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
let pick = 1;          // the sky chosen on the menu
let signing = false;   // a top five score is waiting for a name

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'You play the suns. Choose a marked square so that one or more moons are caught in a straight '
            + 'line between two of your suns: they all turn over. The moon does the same to you. If you cannot play, you miss a turn. '
            + 'When neither side can play, the side with more discs wins. '
            + 'Win a sky to go on to the next; you have three tries to lose. Each hint, undo or restart costs a few points.', ''];
    }
    if (name === 'result') return resultText();
    return ['Two Great Lights', quote(SKIES[1]), 'Turn the night to day, one disc at a time.', journey ? `Continue sky ${journey.sky}` : 'Begin'];
}

function resultText() {
    const { kind, sun, moon, sky, points, score, tries, ended, finished } = result;
    const discs = `${plural(sun, 'sun')} to ${plural(moon, 'moon')}.`;
    if (result.twoPlayers) return [kind === 'draw' ? 'A draw' : `The ${kind} wins`, '', discs, 'Play again'];
    if (finished) return ['All twelve skies', quote(SKIES[sky - 1]), `${discs} Your score is ${score}.`, 'New journey'];
    if (ended) return ['The journey ends', '', `You reached sky ${sky}, ${SKIES[sky - 1].name}. Your score is ${score}.`, `Begin at sky ${sky}`];
    if (kind === 'sun') return [`${SKIES[sky - 1].name}`, quote(SKIES[sky - 1]), `You win, ${discs} ${points} points.`, `On to sky ${sky + 1}`];
    if (kind === 'moon') return ['The moon has this one', '', `${discs} ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
    return ['A draw', '', `${discs} It costs you nothing.`, 'Play it again'];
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
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the board
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${SKIES[pick - 1].name}`;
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
        for (const text of [i + 1, s.name, s.score, s.sky]) row.insertCell().textContent = text;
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
    if (game.state === 'gameover' && !paused) { // the result is on its way: show it now
        showScreen('result');
        return;
    }
    if (screen === 'result' && result && result.sky) pick = Math.min(result.sky, loadReached());
    showScreen('menu');
}

/** Closes the menu over a game still being played. */
function resume() {
    paused = false;
    hideOverlay();
    awaitMoon();
    render();
}

const canResume = () => game.state === 'playing' && paused;

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'result' && result.twoPlayers) playTwo();
    else if (screen === 'result' && result.ended) newJourney(result.finished ? 1 : result.sky);
    else if (!journey) newJourney(pick);
    else if (canResume() && !twoPlayers) resume();
    else playSky();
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

canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    const square = squareAt(((e.clientX - box.left) * viewSize) / box.width, ((e.clientY - box.top) * viewSize) / box.height);
    cursor = null;
    if (square) choose(...square);
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

function moveCursor([dr, dc]) {
    const last = game.size - 1;
    const [r, c] = cursor || [game.size / 2, game.size / 2];
    cursor = [Math.max(0, Math.min(last, r + dr)), Math.max(0, Math.min(last, c + dc))];
    const what = ['empty', 'sun', 'moon', 'cloud'][game.cells[cellIndex(...cursor)]];
    say(`${squareName(...cursor)}, ${what}${game.isLegalMove(...cursor, game.currentPlayer) ? ', you can play here' : ''}`);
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
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && cursor && yourTurn()) {
        e.preventDefault();
        choose(...cursor);
    } else if (e.key === 'Escape' && !overlay.hidden) {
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
Object.assign(game, parseSky(SKIES[(journey ? journey.sky : pick) - 1].map)); // the board behind the menu
showScreen('menu');
maybeFit();
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
