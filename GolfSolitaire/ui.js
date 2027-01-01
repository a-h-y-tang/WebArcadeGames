// Golf Solitaire: the cards on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const board = byId('board');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHole = byId('btn-hole');
const btnRandom = byId('btn-random');
const btnScores = byId('btn-scores');
const btnAgain = byId('btn-again');
const btnFinish = byId('btn-finish');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;         // the hole chosen on the menu
let signing = false;  // a top five score is waiting for a name
let myPlace = -1;     // where that score is in the list
let leaving = null;   // the button that has asked whether to give up the game in hand

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const RANKS = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const SUITS = [['♠', 'spades'], ['♥', 'hearts'], ['♦', 'diamonds'], ['♣', 'clubs']];
const PLAIN = '\uFE0E'; // or phones draw the suits as emoji

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const cardName = (card) => `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)][1]}`;
const aRank = (rank) => `${rank === 1 || rank === 8 ? 'an' : 'a'} ${RANKS[rank]}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

/** What has just happened. */
function moveText(move) {
    if (move === FLIP) return `Turned up the ${cardName(at.top)}. ${at.stock.length} left in the stock.`;
    const points = `${RUN_PAY * at.run} points.`;
    return `Played the ${cardName(at.top)}. ${at.run > 1 ? `A run of ${at.run}: ${points}` : points}`;
}
const hintText = (move) => (move === FLIP ? 'Flip the stock.' : `Play the ${cardName(at.cols[move].at(-1))} from column ${move + 1}.`);

/** Why a move cannot be made. */
function refusal(move) {
    if (move === FLIP) return 'The stock is empty.';
    if (!at.cols[move].length) return `Column ${move + 1} is empty.`;
    const rank = rankOf(at.top);
    const takes = [rank - 1, rank + 1].filter((r) => RANKS[r]).map(aRank).join(' or ');
    return `The ${cardName(at.cols[move].at(-1))} does not go. The ${cardName(at.top)} takes ${takes}.`;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

const make = (tag, className, parent) => {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    el.className = className;
    parent.append(el);
    return el;
};

const columns = Array.from({ length: COLUMNS }, (_, i) => {
    const column = make('button', 'column', board);
    column.style.setProperty('--x', i);
    column.addEventListener('click', () => makeMove(i));
    return column;
});
const stock = make('button', 'pile', board);
stock.id = 'stock';
stock.innerHTML = '<span class="back"></span><span class="tag">Stock <b id="stock-count"></b></span>';
stock.addEventListener('click', () => makeMove(FLIP));
const foundation = make('div', 'pile', board);
foundation.id = 'foundation';
foundation.setAttribute('role', 'img');
const foundationTag = make('span', 'tag', foundation);
foundationTag.textContent = 'Foundation';

const cards = Array.from({ length: 52 }, (_, card) => {
    const el = document.createElement('span');
    el.className = isRed(card) ? 'card red' : 'card';
    const name = RANKS[rankOf(card)];
    const mark = SUITS[suitOf(card)][0] + PLAIN;
    el.innerHTML = `<span class="corner">${name.length > 2 ? name[0].toUpperCase() : name}<i>${mark}</i></span><span class="middle">${mark}</span>`;
    return el;
});

function columnLabel(i) {
    const names = at.cols[i].map(cardName).reverse();
    if (!names.length) return `Column ${i + 1}: empty`;
    const under = names.length > 1 ? ` Under it: ${names.slice(1).join(', ')}.` : '';
    return `Column ${i + 1}: ${names[0]}${canPlay(at, i) ? ', goes' : ''}.${under}`;
}

let shown = null; // the position now on the page

function showCards() {
    const moved = shown && at !== shown && at.under === shown.top && at.under !== null;
    const from = moved && (at.stock.length < shown.stock.length ? stock.firstChild : cards[at.top]).getBoundingClientRect();
    shown = at;

    columns.forEach((column, i) => {
        column.replaceChildren(...at.cols[i].map((card) => cards[card]));
        at.cols[i].forEach((card, k) => cards[card].style.setProperty('--k', k));
        column.style.setProperty('--n', Math.max(0, at.cols[i].length - 1));
        const goes = state === 'playing' && canPlay(at, i);
        column.classList.toggle('goes', goes);
        column.classList.toggle('hinted', advice === i);
        column.setAttribute('aria-label', columnLabel(i));
    });
    stock.classList.toggle('empty', !at.stock.length);
    stock.classList.toggle('hinted', advice === FLIP);
    stock.setAttribute('aria-label', at.stock.length ? `Stock, ${plural(at.stock.length, 'card')}: flip the next` : 'Stock, empty');
    byId('stock-count').textContent = at.stock.length;

    const pile = [at.under, at.top].filter((card) => card !== null).map((card) => cards[card]);
    for (const card of pile) card.style.setProperty('--k', 0);
    foundation.replaceChildren(...pile, foundationTag);
    foundation.setAttribute('aria-label', `Foundation: ${cardName(at.top)}`);
    if (moved) slide(cards[at.top], from);
}

const prefersStill = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Slides a card to where it now is from where it was. */
function slide(card, from) {
    if (prefersStill.matches) return;
    const to = card.getBoundingClientRect();
    card.animate([{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' });
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    byId('hole').textContent = !game ? '—' : game.hole ? `${game.hole}/${HOLES.length}` : 'Random';
    byId('left').textContent = game ? cardsLeft(at) : TABLEAU;
    byId('score').textContent = score();
    const [top] = loadScores();
    byId('best').textContent = top ? top.score : '—';
    byId('hole-name').textContent = !game ? '' : game.hole ? holeInfo(game.hole).name : `Random deal ${game.number}`;
    // Written only when it changes, or a screen reader would say it again.
    const status = byId('status');
    const text = message || (game ? 'Play a card one rank higher or lower than the foundation.' : '');
    if (status.textContent !== text) status.textContent = text;
    // Not `disabled`: that would drop the keyboard focus.
    byId('btn-undo').setAttribute('aria-disabled', !canUndo());
    byId('btn-restart').setAttribute('aria-disabled', !(game && game.turns.length));
    if (at) showCards();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const MENU_VERSE = { verse: 'Let us run with patience the race that is set before us.', ref: 'Hebrews 12:1' };
const GOAL = 'Clear the seven columns. Play any bottom card that is one rank higher or lower than the foundation, and flip the stock when none goes. Long runs pay more.';

function menuDetail() {
    const most = loadMost();
    return most && most < TABLEAU ? `${GOAL} Most cleared: ${most} of ${TABLEAU}.` : GOAL;
}

function payText() {
    const [first, ...rest] = payments().map(([points, reason]) => `${points < 0 ? 'less ' : ''}${Math.abs(points)} ${reason}`);
    return first ? `${[first, ...rest].join(', ')}.` : '';
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const hole = game && holeInfo(game.hole);
    switch (name) {
    case 'stuck': return ['Out of moves', `${score()} points`, '',
        `${plural(cardsLeft(at), 'card')} ${cardsLeft(at) === 1 ? 'is' : 'are'} left. Take moves back and look for another way, or finish here and keep your points.`, 'Undo'];
    case 'over': {
        const next = !isCleared() ? 'Try again' : game.hole && game.hole < HOLES.length ? `Next: ${HOLES[game.hole].name}` : 'Random deal';
        return [isCleared() ? 'Cleared!' : 'Hole over', `${score()} points`, quote(hole), payText(), next];
    }
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Golf Solitaire', isUnderway() ? `${hole.name}, ${plural(cardsLeft(at), 'card')} left` : '',
        quote(MENU_VERSE), menuDetail(), isUnderway() ? 'Continue' : 'Deal'];
    }
}

const LATE = 500; // milliseconds before a screen that ends play answers to anything
let readyAt = 0;

function showScreen(name) {
    screen = name;
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnHole.hidden = !(menu && isUnderway());
    btnRandom.hidden = !menu;
    btnScores.hidden = !menu;
    btnAgain.hidden = name !== 'stuck';
    btnFinish.hidden = name !== 'stuck';
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || (loadReached() < 2 && !isUnderway());
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'over' ? addScore(store.get(NAME_KEY), score(), game.hole) : -1;
    signing = myPlace >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // Time to see the last card land, and for a tap already on its way to miss the buttons.
    const late = !overlay.classList.contains('visible') && (name === 'stuck' || name === 'over');
    overlay.classList.toggle('late', late);
    readyAt = late ? performance.now() + LATE : 0;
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
    const opening = overlay.classList.contains('visible');
    overlay.classList.remove('visible');
    main.inert = false;
    refresh();
    if (opening) board.focus({ preventScroll: true }); // or a button now out of sight would take the keys
}

function showPick() {
    const reached = loadReached();
    pick = Math.min(Math.max(pick, 1), reached);
    const best = loadHoles()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${HOLES[pick - 1].name}`;
    byId('pick-best').textContent = best ? `best ${best}` : 'not yet cleared';
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
    leaving = null;
    btnHole.textContent = `Play hole ${pick}`;
    btnRandom.textContent = 'Random deal';
}

function showScores(visible, mine = -1) {
    const scores = byId('scores');
    const list = visible ? loadScores() : [];
    scores.hidden = !list.length;
    scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.hole || 'Random']) row.insertCell().textContent = text;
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
    if (state === 'over') {
        pick = isCleared() ? loadReached() : game.hole || pick;
        restoreGame();
    } else if (state !== 'menu') pick = game.hole || pick;
    state = 'menu';
    refresh();
    showScreen('menu');
}

/** Deals from the menu. A game that would be lost is asked about first. */
function dealFromMenu(button, hole) {
    if (isUnderway() && game.turns.length && leaving !== button) {
        showPick();
        leaving = button;
        button.textContent = 'Give up your game?';
        button.focus();
        return;
    }
    newGame(hole);
}

/** A random deal, from wherever the player is. */
function dealRandom() {
    if (screen !== 'menu' || state !== 'menu') goHome();
    dealFromMenu(btnRandom, 0);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'stuck') undo();
    else if (screen === 'over') {
        signScore();
        const { hole, number } = game;
        if (!isCleared()) newGame(hole, number);
        else newGame(hole && hole < HOLES.length ? hole + 1 : 0);
    } else if (isUnderway()) resumeGame();
    else newGame(pick);
}

btnStart.addEventListener('click', proceed);
btnHole.addEventListener('click', () => dealFromMenu(btnHole, pick));
btnRandom.addEventListener('click', () => dealFromMenu(btnRandom, 0));
btnAgain.addEventListener('click', restart);
btnFinish.addEventListener('click', endHole);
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

window.addEventListener('pagehide', signScore);

/** The saved game may have gone on, or ended, somewhere else. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'over') return; // going to the menu from there reads it again
    state = 'menu';
    restoreGame();
    refresh();
    if (screen !== 'scores' || !overlay.classList.contains('visible')) showScreen('menu');
}
window.addEventListener('storage', (e) => { if (e.key === GAME_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

// ---------------------------------------------------------------------------
// Buttons and keys
// ---------------------------------------------------------------------------

const TOOLS = { 'btn-undo': undo, 'btn-restart': restart, 'btn-hint': giveHint, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

// Space flips the stock, so a button that was clicked, rather than reached by the
// keyboard, must not keep the focus and take it.
main.addEventListener('click', (e) => { if (e.detail && !main.inert) document.activeElement.blur(); });

const isEarly = () => performance.now() < readyAt;
overlay.addEventListener('click', (e) => {
    if (!isEarly() || nameForm.contains(e.target)) return; // Enter in the name box clicks Save
    e.preventDefault();
    e.stopPropagation();
}, true);

const KEYS = { u: undo, r: restart, h: giveHint, m: goHome, Escape: goHome };

document.addEventListener('keydown', (e) => {
    const press = e.key === 'Enter' || e.key === ' ';
    if (e.target === nameInput) return;
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (press && (e.repeat || isEarly())) return e.preventDefault();
    if (e.repeat || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey) {
        if (key !== 'z' || e.shiftKey || state !== 'playing') return;
        undo();
    } else if (key === 'n') {
        if (!isEarly()) dealRandom();
    } else if (state !== 'playing') return;
    else if (press) {
        if (e.target.closest('button')) return; // the button in focus takes it
        makeMove(FLIP);
    } else if (/^[1-7]$/.test(key)) makeMove(Number(key) - 1);
    else if (KEYS[key]) KEYS[key]();
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------

restoreGame();
pick = game && game.hole ? game.hole : loadReached();
if (!at) at = dealCards(HOLES[0].number); // something to look at behind the menu
refresh();
showScreen('menu');
