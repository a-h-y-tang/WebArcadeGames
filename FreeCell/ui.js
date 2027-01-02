// FreeCell: the cards on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const board = byId('board');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnDeal = byId('btn-deal');
const btnRandom = byId('btn-random');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;         // the deal chosen on the menu
let signing = false;  // a top five score is waiting for a name
let myPlace = -1;     // where that score is in the list
let leaving = null;   // the button that has asked whether to give up the game in hand

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const RANKS = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUITS = [['♣', 'clubs'], ['♦', 'diamonds'], ['♥', 'hearts'], ['♠', 'spades']];
const PLAIN = '\uFE0E'; // or phones draw the suits as emoji

const cardName = (card) => `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)][1]}`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

function moveText([from, to, count]) {
    const [card] = lifted(at, from, count);
    const what = `Move the ${cardName(card)}${count > 1 ? ' and the cards on it' : ''}`;
    if (to === HOME) return `${what} home.`;
    if (isCell(to)) return `${what} to a free cell.`;
    const under = at.cols[to].at(-1);
    return under === undefined ? `${what} to the empty column.` : `${what} to the ${cardName(under)}.`;
}

function statusText() {
    if (advice) return advice.text;
    if (refused) return refused;
    if (selection) return `The ${cardName(lifted(at, selection.from, selection.count)[0])}: choose where it goes.`;
    if (!game) return '';
    if (isStuck(at)) return 'No card can move. Undo, or restart the deal.';
    return `${52 - cardsHome(at)} cards to bring home.`;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

// Where things lie: x is the column, and `up` is the top row, with the free cells in
// columns 0 to 3 and the homes in 4 to 7. Every card, and every empty place, is a button.
const spots = new Map(); // button -> { place, x, up, k }, k being how deep it is in a column

const makeButton = (className) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.tabIndex = -1;
    board.append(button);
    return button;
};
const lieAt = (button, spot) => {
    spots.set(button, spot);
    button.style.setProperty('--x', spot.x);
};
const slots = Array.from({ length: 2 * COLUMNS }, (_, i) => {
    const up = i < COLUMNS;
    const x = i % COLUMNS;
    const slot = makeButton(up ? 'slot up' : 'slot');
    lieAt(slot, { place: !up ? x : x < CELLS ? COLUMNS + x : HOME, x, up, k: -1 });
    if (up && x >= CELLS) slot.textContent = SUITS[x - CELLS][0] + PLAIN;
    return slot;
});
const cards = Array.from({ length: 52 }, (_, card) => {
    const button = makeButton(isRed(card) ? 'card red' : 'card');
    const name = RANKS[rankOf(card)];
    const mark = SUITS[suitOf(card)][0] + PLAIN;
    button.innerHTML = `<span class="corner">${name.length > 2 ? name[0].toUpperCase() : name}<i>${mark}</i></span><span class="middle">${mark}</span>`;
    return button;
});

/** The buttons lying at a place, the lowest first. `x` tells the four homes apart. */
function pileAt(place, x) {
    if (isColumn(place)) return at.cols[place].map((card) => cards[card]);
    if (isCell(place)) return at.cells[place - COLUMNS] === null ? [] : [cards[at.cells[place - COLUMNS]]];
    const suit = x - CELLS;
    return Array.from({ length: at.home[suit] }, (_, rank) => cards[rank * 4 + suit]);
}
const slotAt = ({ x, up }) => slots[up ? x : COLUMNS + x];
/** What is on top at a place: its last card, or the empty place itself. */
const topAt = (spot) => pileAt(spot.place, spot.x).at(-1) || slotAt(spot);

const placeName = ({ place, x }) => {
    if (isColumn(place)) return `column ${place + 1}`;
    return isCell(place) ? `free cell ${x + 1}` : `home of ${SUITS[x - CELLS][1]}`;
};

let cursor = slots[COLUMNS]; // the one button on the board that Tab stops at
function setCursor(button) {
    cursor.tabIndex = -1;
    cursor = button;
    cursor.tabIndex = 0;
}

let sinkTimer = 0;
function showCards() {
    const focused = board.contains(document.activeElement);
    for (const slot of slots) {
        const spot = spots.get(slot);
        const pile = pileAt(spot.place, spot.x);
        const held = selection && selection.from === spot.place ? selection.count : 0;
        slot.classList.toggle('under', pile.length > 0);
        slot.setAttribute('aria-label', `${placeName(spot)}, empty`);
        pile.forEach((button, k) => {
            const card = cards.indexOf(button);
            const old = spots.get(button);
            const moved = old && (old.place !== spot.place || old.k > k);
            lieAt(button, { ...spot, k });
            button.classList.toggle('up', spot.up);
            button.classList.toggle('under', spot.place === HOME && k < pile.length - 1);
            button.classList.toggle('held', held > 0 && k >= pile.length - held);
            button.style.setProperty('--k', k);
            button.style.setProperty('--gaps', Math.max(1, pile.length - 1));
            button.style.zIndex = k + (moved ? 101 : 1); // a card on its way passes over the others
            button.setAttribute('aria-label', `${cardName(card)}, ${placeName(spot)}`);
            button.setAttribute('aria-pressed', held > 0 && k === pile.length - held);
        });
        const top = pile.at(-1) || slot;
        const count = selection ? selection.count : 1;
        const suits = spot.place !== HOME || !selection || suitOf(lifted(at, selection.from, count)[0]) === spot.x - CELLS;
        for (const button of [slot, ...pile]) {
            button.classList.toggle('fits', Boolean(selection) && button === top && suits && !fault(at, [selection.from, spot.place, count]));
        }
    }
    clearTimeout(sinkTimer);
    sinkTimer = setTimeout(() => {
        for (const button of cards) button.style.zIndex = spots.get(button).k + 1;
    }, 250);

    const hinted = hintedButtons();
    for (const button of [...slots, ...cards]) button.classList.toggle('hinted', hinted.includes(button));

    if (cursor.classList.contains('under')) setCursor(topAt(spots.get(cursor)));
    if (focused) cursor.focus({ preventScroll: true });
}

function hintedButtons() {
    if (!advice || !advice.move) return [];
    const [from, to, count] = advice.move;
    const pile = pileAt(from);
    const [card] = lifted(at, from, count);
    const goal = to === HOME ? { place: to, x: CELLS + suitOf(card), up: true } : { place: to, x: to % COLUMNS, up: isCell(to) };
    return [...pile.slice(-count), topAt(goal)];
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    endDrag();
    const best = loadBest();
    byId('deal').textContent = !game ? '—' : game.deal ? `${game.deal}/${DEALS.length}` : 'Random';
    byId('moves').textContent = game ? game.moves : 0;
    byId('best').textContent = best || '—';
    byId('deal-name').textContent = game ? `${dealInfo(game.deal).name} (game ${game.number})` : '';
    showTime();
    // Written only when it changes, or a screen reader would say it again.
    const status = byId('status');
    if (status.textContent !== statusText()) status.textContent = statusText();
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !canUndo());
    byId('btn-restart').setAttribute('aria-disabled', !(game && game.turns.length));
    byId('btn-auto').setAttribute('aria-disabled', !safeMove(at));
    showCards();
}

const showTime = () => { byId('time').textContent = clock(game ? game.seconds : 0); };

// Time counts only while the game is in view and being played.
let lastTick = performance.now();
let part = 0;
setInterval(() => {
    const now = performance.now();
    const gone = Math.min(1000, now - lastTick);
    lastTick = now;
    if (state !== 'playing' || document.hidden) return;
    part += gone;
    if (part < 1000) return;
    part -= 1000;
    game.seconds++;
    showTime();
}, 250);

// ---------------------------------------------------------------------------
// Choosing cards: tap or click, drag, or the keyboard
// ---------------------------------------------------------------------------

const QUICK = 400; // two taps on a card within this many milliseconds send it home

/** Where a card put down at a place should go: any empty cell will do for a full one. */
function landing(place) {
    if (!isCell(place) || at.cells[place - COLUMNS] === null) return place;
    const empty = at.cells.indexOf(null);
    return empty < 0 ? place : COLUMNS + empty;
}

function choose(button) {
    if (state !== 'playing') return;
    const { place, k } = spots.get(button);
    const count = isColumn(place) ? at.cols[place].length - k : 1;
    const full = k >= 0 && place !== HOME;
    if (!selection) {
        if (full) pickUp(place, count);
    } else if (place !== selection.from) tryMove(selection.from, landing(place), selection.count);
    else if (count !== selection.count) pickUp(place, count);
    else if (performance.now() - selection.since < QUICK) tryMove(place, HOME, count);
    else putBack();
}

function putBack() {
    settle();
    refresh();
}

let drag = null;      // { button, x, y, cards }, with cards once it has begun to move
let justDragged = false;

board.addEventListener('pointerdown', (e) => {
    justDragged = false;
    const button = e.target.closest('.card');
    if (!button || drag || !e.isPrimary || e.button !== 0 || state !== 'playing' || spots.get(button).place === HOME) return;
    drag = { button, x: e.clientX, y: e.clientY, cards: null };
});

board.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.cards) {
        if (Math.hypot(dx, dy) < 8) return;
        const { button, x, y } = drag;
        const { place, k } = spots.get(button);
        const pile = pileAt(place);
        pickUp(place, pile.length - k); // this ends the drag, so it is begun again after
        if (!selection) return;
        drag = { button, x, y, cards: pile.slice(k) };
        justDragged = true;
        button.setPointerCapture(e.pointerId);
        for (const card of drag.cards) card.classList.add('dragged');
    }
    for (const card of drag.cards) card.style.translate = `${dx}px ${dy}px`;
});

board.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const { button, cards: moving } = drag;
    if (!moving) return endDrag();
    const box = button.getBoundingClientRect();
    const area = board.getBoundingClientRect();
    const x = Math.floor(((box.left + box.width / 2 - area.left) / area.width) * COLUMNS);
    const up = box.top + box.height / 2 < slots[COLUMNS].getBoundingClientRect().top;
    const { from, count } = selection;
    endDrag();
    if (x < 0 || x >= COLUMNS) return putBack();
    const to = landing(spots.get(slots[up ? x : COLUMNS + x]).place);
    if (to === from) putBack();
    else tryMove(from, to, count);
});

function endDrag() {
    if (!drag) return;
    for (const card of drag.cards || []) {
        card.classList.remove('dragged');
        card.style.translate = '';
    }
    drag = null;
}
board.addEventListener('pointercancel', () => { if (drag) putBack(); });

board.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (justDragged && e.detail) justDragged = false; // the click that ends a drag
    else if (button) choose(button);
});
board.addEventListener('focusin', (e) => setCursor(e.target));

/** Moves the focus along a row, or up and down a column. */
function moveFocus(dx, dy) {
    if (!board.contains(document.activeElement)) return cursor.focus();
    const { place, x, up, k } = spots.get(cursor);
    const topRow = (column) => spots.get(slots[column]);
    const table = (column) => spots.get(slots[COLUMNS + column]);
    let next;
    if (dx) {
        const column = (x + dx + COLUMNS) % COLUMNS;
        next = topAt(up ? topRow(column) : table(column));
    } else if (up) next = dy > 0 ? topAt(table(x)) : cursor;
    else if (dy < 0) next = k > 0 ? pileAt(place)[k - 1] : topAt(topRow(x));
    else next = pileAt(place)[k + 1] || cursor;
    next.focus();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const MENU_VERSE = {
    verse: 'For which of you, intending to build a tower, sitteth not down first, and counteth the cost?',
    ref: 'Luke 14:28',
};
const GOAL = 'Build each suit up from ace to king. Every card is in view, so look ahead before you move.';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function payText() {
    const pay = [`${PAY.win} for the win`, game.deal ? `${PAY.deal * game.deal} for deal ${game.deal}` : `${PAY.random} for a random deal`,
        `less ${PAY.move * game.moves} for ${plural(game.moves, 'move')}`];
    if (game.hints) pay.push(`less ${PAY.hint * game.hints} for ${plural(game.hints, 'hint')}`);
    return `${pay.join(', ')}. Time ${clock(game.seconds)}.`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    switch (name) {
    case 'won': return ['You win!', `${score()} points`, quote(dealInfo(game.deal)), payText(),
        game.deal && game.deal < DEALS.length ? `Next: ${DEALS[game.deal].name}` : 'Random deal'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['FreeCell', isUnderway() ? `${dealInfo(game.deal).name}, ${plural(game.moves, 'move')} so far` : '',
        quote(MENU_VERSE), GOAL, isUnderway() ? 'Continue' : 'Deal'];
    }
}

function showScreen(name) {
    screen = name;
    endDrag();
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnDeal.hidden = !(menu && isUnderway());
    btnRandom.hidden = !menu;
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || (loadReached() < 2 && !isUnderway());
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'won' ? addScore(store.get(NAME_KEY), score(), game.deal) : -1;
    signing = myPlace >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'won' && !signing));

    overlay.classList.toggle('late', name === 'won'); // time to see the last cards go home
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    main.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !document.documentElement.classList.contains('tc-touch')) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
}

function showBoard() {
    signing = false;
    overlay.classList.remove('visible');
    main.inert = false;
    refresh();
    cursor.focus({ preventScroll: true });
}

function showPick() {
    const reached = loadReached();
    pick = Math.min(Math.max(pick, 1), reached);
    const fewest = loadWins()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${DEALS[pick - 1].name}`;
    byId('pick-best').textContent = fewest ? `won in ${plural(fewest, 'move')}` : 'not yet won';
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    leaving = null;
    btnDeal.textContent = `Deal ${pick}`;
    btnRandom.textContent = 'Random deal';
}

function showScores(visible, mine = -1) {
    const scores = byId('scores');
    const list = visible ? loadScores() : [];
    scores.hidden = !list.length;
    scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.deal || 'Random']) row.insertCell().textContent = text;
        return row;
    }));
}

/** Puts a name to the score just made, if there is one to put. */
function signScore() {
    const name = nameInput.value.trim();
    if (!signing || !name) return;
    store.set(NAME_KEY, cleanName(name));
    renameScore(myPlace, score(), name);
}

function goHome() {
    signScore();
    if (state === 'playing') {
        settle();
        saveGame(); // for the time
        pick = game.deal || pick;
    } else if (state === 'won') {
        pick = loadReached();
        restoreGame();
    }
    state = 'menu';
    showScreen('menu');
    refresh();
}

/** Deals from the menu. A game that would be lost is asked about first. */
function dealFromMenu(button, deal) {
    if (isUnderway() && game.turns.length && leaving !== button) {
        showPick();
        leaving = button;
        button.textContent = 'Give up your game?';
        return;
    }
    newGame(deal);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'won') {
        signScore();
        newGame(game.deal && game.deal < DEALS.length ? game.deal + 1 : 0);
    } else if (isUnderway()) resumeGame();
    else newGame(pick);
}

btnStart.addEventListener('click', proceed);
btnDeal.addEventListener('click', () => dealFromMenu(btnDeal, pick));
btnRandom.addEventListener('click', () => dealFromMenu(btnRandom, 0));
btnHome.addEventListener('click', goHome);
btnScores.addEventListener('click', () => showScreen('scores'));
btnPrev.addEventListener('click', () => { pick--; showPick(); });
btnNext.addEventListener('click', () => { pick++; showPick(); });

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    signScore();
    signing = false;
    nameForm.hidden = true;
    showScores(true, myPlace);
    btnStart.focus();
});

window.addEventListener('pagehide', () => {
    signScore();
    if (state === 'playing') saveGame();
});

/** The saved game may have gone on, or ended, somewhere else. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'won') return; // going to the menu from there reads it again
    state = 'menu';
    restoreGame();
    if (screen === 'menu' || !overlay.classList.contains('visible')) showScreen('menu');
    refresh();
}
window.addEventListener('storage', (e) => { if (e.key === GAME_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

// ---------------------------------------------------------------------------
// Buttons and keys
// ---------------------------------------------------------------------------

const TOOLS = { 'btn-undo': undo, 'btn-restart': restart, 'btn-hint': giveHint, 'btn-auto': autoHome, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

const KEYS = { a: autoHome, u: undo, r: restart, h: giveHint, m: goHome, Escape: () => (selection ? putBack() : goHome()) };
const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

document.addEventListener('keydown', (e) => {
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target !== nameInput) return e.preventDefault();
    if (state !== 'playing') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        undo();
    } else if (KEYS[key]) {
        if (!e.repeat) KEYS[key]();
    } else if (STEPS[key]) moveFocus(...STEPS[key]);
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------

restoreGame();
pick = game && game.deal ? game.deal : loadReached();
showScreen('menu');
refresh();
