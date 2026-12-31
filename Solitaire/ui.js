// Klondike: the cards on the page, the menus, and what the player does.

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
const SUITS = [['♠', 'spades'], ['♥', 'hearts'], ['♦', 'diamonds'], ['♣', 'clubs']];
const PLAIN = '\uFE0E'; // or phones draw the suits as emoji

const cardName = (card) => `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)][1]}`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

/** The first move of a way to win or, if it turns the stock, the card to turn to. */
function wayText(moves) {
    let position = at;
    let i = 0;
    while (moves[i][0] === STOCK) position = play(position, moves[i++]);
    const [from, to, count] = moves[i];
    const [card] = lifted(position, from, count);
    if (i) return `Turn the stock until the ${cardName(card)} comes up.`;
    const what = `Move the ${cardName(card)}${count > 1 ? ' and the cards on it' : ''}`;
    if (isHome(to)) return `${what} home.`;
    const under = at.cols[to].at(-1);
    return under === undefined ? `${what} to the empty column.` : `${what} to the ${cardName(under)}.`;
}

function statusText() {
    if (advice) return advice.text;
    if (refused) return refused;
    if (selection) return `The ${cardName(lifted(at, selection.from, selection.count)[0])}: choose where it goes.`;
    if (!game) return '';
    if (isLostNow()) return 'This game can no longer be won. Undo, or restart the deal.';
    return `${52 - cardsHome(at)} cards to bring home.`;
}

// The position last looked at and what was found, as the status is written more often than it changes.
let judged = { at: null, lost: false };
function isLostNow() {
    if (judged.at !== at) judged = { at, lost: isLost(at) };
    return judged.lost;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

// Where things lie: x is the column, and `up` is the top row, with the stock and the waste
// in columns 0 and 1 and the homes in 3 to 6. Every card, and every empty place, is a button.
const spots = new Map(); // button -> { place, x, up, k }, k being how deep it is in its pile
const CLOSED = 0.45; // how much of a face-down card shows, beside a face-up one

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
const columnOf = (place) => (isColumn(place) ? place : isHome(place) ? place - HOME + 3 : STOCK - place);
const slots = Array.from({ length: PLACES }, (_, place) => {
    const up = !isColumn(place);
    const slot = makeButton(up ? 'slot up' : 'slot');
    lieAt(slot, { place, x: columnOf(place), up, k: -1 });
    if (isHome(place)) slot.textContent = SUITS[place - HOME][0] + PLAIN;
    return slot;
});
const cards = Array.from({ length: 52 }, (_, card) => {
    const button = makeButton(isRed(card) ? 'card red' : 'card');
    const name = RANKS[rankOf(card)];
    const mark = SUITS[suitOf(card)][0] + PLAIN;
    button.innerHTML = `<span class="corner">${name.length > 2 ? name[0].toUpperCase() : name}<i>${mark}</i></span><span class="middle">${mark}</span>`;
    return button;
});

/** The buttons lying at a place, the lowest first. */
function pileAt(place) {
    if (isHome(place)) return Array.from({ length: at.home[place - HOME] }, (_, rank) => cards[rank * 4 + place - HOME]);
    return (isColumn(place) ? at.cols[place] : place === STOCK ? at.stock : at.waste).map((card) => cards[card]);
}
/** What is on top at a place: its last card, or the empty place itself. */
const topAt = (place) => pileAt(place).at(-1) || slots[place];
const isFaceDown = ({ place, k }) => place === STOCK || (isColumn(place) && k >= 0 && k < at.down[place]);

function placeName(place) {
    if (isColumn(place)) return `column ${place + 1}`;
    if (isHome(place)) return `home of ${SUITS[place - HOME][1]}`;
    return place === STOCK ? 'stock' : 'waste';
}
function cardLabel(button) {
    const spot = spots.get(button);
    if (spot.place === STOCK) return `stock, ${plural(at.stock.length, 'card')} left`;
    return `${isFaceDown(spot) ? 'face-down card' : cardName(cards.indexOf(button))}, ${placeName(spot.place)}`;
}

let cursor = slots[STOCK]; // the one button on the board that Tab stops at
function setCursor(button) {
    cursor.tabIndex = -1;
    cursor = button;
    cursor.tabIndex = 0;
}
/** After the cards have moved, keeps the cursor off any that are covered, and on the stock while it is turned. */
function mendCursor(before) {
    const now = spots.get(cursor);
    if (before === STOCK) setCursor(topAt(STOCK));
    else if (now.up || now.k < 0 || isFaceDown(now)) setCursor(topAt(now.place));
}

let sinkTimer = 0;
function showCards() {
    const focused = board.contains(document.activeElement);
    const cursorWas = spots.get(cursor) && spots.get(cursor).place;
    slots.forEach((slot, place) => {
        const spot = spots.get(slot);
        const pile = pileAt(place);
        const held = selection && selection.from === place ? selection.count : 0;
        const down = isColumn(place) ? at.down[place] : 0;
        const depth = (k) => CLOSED * Math.min(k, down) + Math.max(0, k - down);
        slot.classList.toggle('under', pile.length > 0);
        slot.setAttribute('aria-label', place === STOCK && at.waste.length ? 'stock, empty: turn the waste back over' : `${placeName(place)}, empty`);
        pile.forEach((button, k) => {
            const old = spots.get(button);
            const moved = old && (old.place !== place || old.k > k);
            lieAt(button, { ...spot, k });
            const faceDown = isFaceDown(spots.get(button));
            button.classList.toggle('down', faceDown);
            button.classList.toggle('up', spot.up);
            // In the top row the second card stays in view, to be there if the first is dragged off.
            button.classList.toggle('under', spot.up && k < pile.length - 2);
            button.classList.toggle('held', held > 0 && k >= pile.length - held);
            button.style.setProperty('--k', depth(k));
            button.style.setProperty('--gaps', Math.max(1, depth(pile.length - 1)));
            button.style.zIndex = k + (moved ? 101 : 1); // a card on its way passes over the others
            button.setAttribute('aria-label', cardLabel(button));
            if (faceDown) button.removeAttribute('aria-pressed');
            else button.setAttribute('aria-pressed', held > 0 && k === pile.length - held);
        });
        const top = pile.at(-1) || slot;
        const fits = selection && allowed(at, [selection.from, place, selection.count]);
        for (const button of [slot, ...pile]) button.classList.toggle('fits', button === top && Boolean(fits));
    });
    slots[STOCK].textContent = at.waste.length ? '↻' + PLAIN : '';
    clearTimeout(sinkTimer);
    sinkTimer = setTimeout(() => {
        for (const button of cards) button.style.zIndex = spots.get(button).k + 1;
    }, 250);

    const hinted = hintedButtons();
    for (const button of [...slots, ...cards]) button.classList.toggle('hinted', hinted.includes(button));

    mendCursor(cursorWas);
    if (focused) cursor.focus({ preventScroll: true });
}

function hintedButtons() {
    if (!advice || !advice.move) return [];
    const [from, to, count] = advice.move;
    return from === STOCK ? [topAt(STOCK)] : [...pileAt(from).slice(-count), topAt(to)];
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
    byId('btn-auto').setAttribute('aria-disabled', !autoMove(at));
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

function choose(button) {
    if (state !== 'playing') return;
    const spot = spots.get(button);
    const { place, k } = spot;
    if (place === STOCK) return turnStock();
    const count = isColumn(place) && k >= 0 ? at.cols[place].length - k : 1;
    if (!selection || place === WASTE || place === selection.from) {
        if (!selection || place !== selection.from || count !== selection.count) {
            if (k >= 0) pickUp(place, count);
            else if (selection) putBack();
        } else if (performance.now() - selection.since < QUICK && !isHome(place)) sendHome();
        else putBack();
        return;
    }
    if (isHome(place)) return sendHome();
    if (tryMove(selection.from, place, selection.count) || k < 0 || isFaceDown(spot)) return;
    // A card that will not take the one in hand is picked up instead, still saying why.
    const why = refused;
    pickUp(place, count);
    refused = why;
    refresh();
}

/** Any of the four homes stands for the one of the card's own suit. */
function sendHome() {
    const { from, count } = selection;
    if (isHome(from)) return putBack();
    tryMove(from, homeOf(lifted(at, from, count)[0]), count);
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
    if (!button || drag || !e.isPrimary || e.button !== 0 || state !== 'playing' || isFaceDown(spots.get(button))) return;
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
    const up = box.top + box.height / 2 < slots[0].getBoundingClientRect().top;
    endDrag();
    const to = placeAt(x, up);
    if (isHome(to)) sendHome();
    else if (isColumn(to) && to !== selection.from) tryMove(selection.from, to, selection.count);
    else putBack();
});

/** The place in a column of the board, in the top row or below it. -1 if there is none. */
const placeAt = (x, up) => slots.findIndex((slot) => spots.get(slot).x === x && spots.get(slot).up === up);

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
    // The top row has a gap in it. Going up from below the gap leads to the waste.
    const along = (step) => {
        let column = x;
        do column = (column + step + COLUMNS) % COLUMNS; while (placeAt(column, up) < 0);
        return topAt(placeAt(column, up));
    };
    let next = cursor;
    if (dx) next = along(dx);
    else if (up) next = dy > 0 ? topAt(x) : cursor;
    else if (dy > 0) next = pileAt(place)[k + 1] || cursor;
    else if (k > at.down[place]) next = pileAt(place)[k - 1];
    else next = topAt(placeAt(x, true) < 0 ? WASTE : placeAt(x, true));
    next.focus();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const MENU_VERSE = {
    verse: 'For there is nothing covered, that shall not be revealed; neither hid, that shall not be known.',
    ref: 'Luke 12:2',
};
const GOAL = 'Build each suit up from ace to king, turning up the hidden cards as you go.';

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
    default: return ['Klondike Solitaire', isUnderway() ? `${dealInfo(game.deal).name}, ${plural(game.moves, 'move')} so far` : '',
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

const KEYS = { d: turnStock, a: autoHome, u: undo, r: restart, h: giveHint, m: goHome, n: goHome, Escape: () => (selection ? putBack() : goHome()) };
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
