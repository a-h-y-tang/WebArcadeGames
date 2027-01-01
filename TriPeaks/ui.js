// Tents of Abraham: the cards on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const board = byId('board');
const overlay = byId('overlay');
const stock = byId('stock');
const waste = byId('waste');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnEnd = byId('btn-end');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;          // the camp chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let myPlace = -1;      // where that score is in the list
let laid = null;       // the table whose cards are on the page
let tentCards = [];    // their buttons, by place
let tents = [];        // { cloth, spot } for each peak, with the place of the peak

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

const NAMES = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const SUITS = [['♠', 'spades'], ['♥', 'hearts'], ['♦', 'diamonds'], ['♣', 'clubs']];
const PLAIN = '\uFE0E'; // or phones draw the suits as emoji

const cardName = (id) => `${NAMES[rankOf(id)]} of ${SUITS[Math.floor(id / 13)][1]}`;
const aRank = (rank) => `${rank === 1 || rank === 8 ? 'an' : 'a'} ${NAMES[rank]}`;

/** Puts a card's face on a button. */
function showFace(button, id) {
    const name = NAMES[rankOf(id)];
    const letter = name.length > 2 ? name[0] : name;
    const suit = Math.floor(id / 13);
    const mark = SUITS[suit][0] + PLAIN;
    button.className = `card${suit === 1 || suit === 2 ? ' red' : ''}`;
    button.innerHTML = `<span class="corner">${letter}<i>${mark}</i></span><span class="middle">${mark}</span>`;
}

function layCards() {
    laid = table;
    for (const old of [...tentCards, ...tents.map((t) => t.cloth)]) old.remove();
    board.style.setProperty('--columns', table.columns);
    board.style.setProperty('--rows', table.rows);

    tents = table.spots.flatMap(({ r, c, peak }, spot) => {
        if (!peak) return [];
        const cloth = document.createElement('div');
        const width = table.rows - r; // it widens by half a card a row on either side
        cloth.className = 'tent';
        cloth.style.setProperty('--x', (c + 1 - width) / 2);
        cloth.style.setProperty('--y', r);
        cloth.style.setProperty('--width', width);
        return [{ cloth, spot }];
    });
    tentCards = table.spots.map(({ r, c, id }, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        showFace(button, id);
        button.style.setProperty('--x', c / 2);
        button.style.setProperty('--y', r);
        button.addEventListener('click', () => act(() => tapCard(i)));
        return button;
    });
    board.prepend(...tents.map((t) => t.cloth), ...tentCards);
}

const isLeft = (i) => Boolean(at.left & (1 << i));

function showCards() {
    if (laid !== table) layCards();
    tentCards.forEach((button, i) => {
        const fits = canTake(table, at, i);
        button.classList.toggle('gone', !isLeft(i));
        button.classList.toggle('fits', fits);
        button.disabled = !isOpen(table, at, i);
        button.setAttribute('aria-label', cardName(table.spots[i].id) + (fits ? ', fits' : ''));
    });
    for (const { cloth, spot } of tents) cloth.classList.toggle('struck', !isLeft(spot));

    showFace(waste, at.top);
    waste.setAttribute('aria-label', `Card to match: ${cardName(at.top)}`);
    // Turning a card leaves the focus on the pack, so a screen reader must be told of it.
    const turned = moves.at(-1) === TURN && state === 'playing' ? `Turned up: ${cardName(at.top)}` : '';
    if (byId('live').textContent !== turned) byId('live').textContent = turned;

    const ahead = packLeft(table, at);
    stock.disabled = !ahead;
    stock.className = `card ${ahead ? 'back' : 'empty'}`;
    stock.textContent = ahead ? '' : '✕';
    stock.setAttribute('aria-label', ahead ? `Turn a card, ${ahead} left` : 'The pack is finished');
    byId('stock-count').textContent = `${ahead} left`;
    byId('run').textContent = at.run ? `Run of ${at.run}` : 'No run yet';
    byId('next-pay').textContent = `next pays ${nextPay(at)}`;

    const hinted = !advice || advice.move === null ? null : advice.move === TURN ? stock : tentCards[advice.move];
    for (const button of [...tentCards, stock]) button.classList.toggle('hinted', button === hinted);
}

/** What can be pressed, from left to right along the tents, then the pack. */
const playable = () => {
    const x = (button) => Number(button.style.getPropertyValue('--x'));
    return [...tentCards.slice().sort((a, b) => x(a) - x(b)), stock].filter((button) => !button.disabled);
};

/** Does something on the board. If that takes the card with the focus, the nearest one gets it. */
function act(action) {
    const held = board.contains(document.activeElement) ? document.activeElement : null;
    action();
    if (!held || !held.disabled || state !== 'playing') return;
    const x = held.getBoundingClientRect().x;
    const [nearest] = playable()
        .map((button) => ({ button, far: Math.abs(button.getBoundingClientRect().x - x) }))
        .sort((a, b) => a.far - b.far);
    (nearest ? nearest.button : byId('btn-undo')).focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

function wantText() {
    const rank = rankOf(at.top);
    const below = rank === 1 ? 13 : rank - 1;
    const above = rank === 13 ? 1 : rank + 1;
    return `Take ${aRank(below)} or ${aRank(above)}.`;
}

function statusText() {
    if (advice) return advice.text;
    if (isStuck(table, at)) return 'Nothing fits, and the pack is finished. Undo, or restart the camp.';
    if (refused === null) return wantText();
    const tried = aRank(rankOf(table.spots[refused].id));
    return `A${tried.slice(1)} does not go on ${aRank(rankOf(at.top))}. ${wantText()}`;
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    const points = score();
    byId('score').textContent = points;
    byId('level').textContent = `${level}/${CAMPS.length}`;
    byId('remaining').textContent = cardsLeft();
    byId('best').textContent = Math.max(points, best);
    byId('camp-name').textContent = CAMPS[level - 1].name;
    // Written only when it changes, or a screen reader would say it again.
    const status = byId('status');
    if (status.textContent !== statusText()) status.textContent = statusText();
    status.classList.toggle('stuck', isStuck(table, at));
    // Not `disabled`: that would drop the keyboard focus.
    for (const id of ['btn-undo', 'btn-restart']) byId(id).setAttribute('aria-disabled', !moves.length);
    showCards();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;
const MENU_VERSE = {
    verse: 'By faith he sojourned in the land of promise, as in a strange country, dwelling in tabernacles with Isaac and Jacob.',
    ref: 'Hebrews 11:9',
};
const GOAL = 'Take down the tents and move on. Take any open card one above or one below the last. Long runs pay the most.';

const paidText = () => [
    `${paid.cards} for the cards`,
    `${paid.tents} for the tents`,
    `${PAY.clear} for striking camp`,
    paid.pack && `${paid.pack} for cards not turned`,
    paid.cost && `less ${paid.cost} for undos and hints`,
].filter(Boolean).join(', ') + '.';

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = CAMPS[level - 1];
    const points = `${score()} points`;
    switch (name) {
    case 'cleared': return ['Camp struck', points, quote(here), paidText(), `On to ${CAMPS[level].name}`];
    case 'over': return won
        ? ['All twelve camps!', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, camp ${level} of ${CAMPS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Tents of Abraham', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
    }
}

function showScreen(name) {
    screen = name;
    readBest();
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    btnNew.hidden = !(menu && underway);
    btnEnd.hidden = !(menu && underway && score() > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu || loadReached() < 2;
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'over' ? addScore(store.get(NAME_KEY), score(), level) : -1;
    signing = myPlace >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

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
    readBest(); // a journey left behind may have just been added
    overlay.classList.remove('visible');
    main.inert = false;
    refresh();
    (playable()[0] || byId('btn-undo')).focus({ preventScroll: true });
}

function showPick() {
    const reached = loadReached();
    pick = Math.min(Math.max(pick, 1), reached);
    const most = loadTops()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${CAMPS[pick - 1].name}`;
    byId('pick-best').textContent = most ? `most paid ${most}` : 'not yet struck';
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === reached);
}

function showScores(visible, mine = -1) {
    const scores = byId('scores');
    const list = visible ? loadScores() : [];
    scores.hidden = !list.length;
    scores.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.camp]) row.insertCell().textContent = text;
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
    if (state !== 'playing') restoreJourney(); // the next camp, or none
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney(n) {
    signScore();
    if (underway) addScore(store.get(NAME_KEY), score(), level); // the journey left behind
    startJourney(n);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') nextCamp();
    else if (screen === 'menu' && underway) resumeJourney();
    else newJourney(screen === 'menu' ? pick : 1);
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', () => newJourney(pick));
btnEnd.addEventListener('click', endJourney);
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

/** The saved journey may have gone on, or ended, somewhere else. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'over' || screen === 'scores') return; // going to the menu from there reads it again
    state = 'menu';
    goHome();
}
window.addEventListener('storage', (e) => { if (e.key === JOURNEY_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

// ---------------------------------------------------------------------------
// Buttons and keys on the board
// ---------------------------------------------------------------------------

stock.addEventListener('click', () => act(turnCard));

const TOOLS = { 'btn-undo': undo, 'btn-restart': restartCamp, 'btn-hint': giveHint, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

const KEYS = { d: turnCard, u: undo, r: restartCamp, h: giveHint, m: goHome, Escape: goHome };
const STEPS = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

function moveFocus(step) {
    const cards = playable();
    const now = cards.indexOf(document.activeElement);
    const next = now < 0 ? 0 : (now + step + cards.length) % cards.length;
    if (cards[next]) cards[next].focus();
}

document.addEventListener('keydown', (e) => {
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target !== nameInput) return e.preventDefault();
    if (state !== 'playing') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) {
        if (key !== 'z' || e.altKey || e.shiftKey) return;
        if (!e.repeat) act(undo);
    } else if (KEYS[key]) {
        if (!e.repeat) act(KEYS[key]);
    } else if (STEPS[key]) moveFocus(STEPS[key]);
    else return;
    e.preventDefault();
});

// ---------------------------------------------------------------------------

restoreJourney();
showScreen('menu');
refresh();
