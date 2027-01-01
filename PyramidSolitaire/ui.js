// Unto the Hills: the cards on the page, the menus, and what the player does.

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
let pick = 1;          // the hill chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let laid = null;       // the table whose cards are on the page
let hillCards = [];    // their buttons, by place

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

const NAMES = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const SUITS = [['♠', 'spades'], ['♥', 'hearts'], ['♦', 'diamonds'], ['♣', 'clubs']];
const PLAIN = '\uFE0E'; // or phones draw the suits as emoji

function showFace(button, id) {
    const rank = rankOf(id);
    const suit = Math.floor(id / 13);
    const [mark, suitName] = SUITS[suit];
    const letter = NAMES[rank].length > 2 ? NAMES[rank][0] : NAMES[rank];
    button.className = `card${suit === 1 || suit === 2 ? ' red' : ''}`;
    button.setAttribute('aria-label', `${NAMES[rank]} of ${suitName}`);
    button.innerHTML = `<span class="corner">${letter}<i>${mark}${PLAIN}</i></span><span class="middle">${letter === NAMES[rank] ? mark + PLAIN : rank}</span>`;
}

function layCards() {
    laid = table;
    const rows = table.spots.at(-1).r + 1;
    for (const button of hillCards) button.remove();
    hillCards = table.spots.map(({ r, c, id }, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        showFace(button, id);
        button.style.setProperty('--x', 3 + c - r / 2);
        button.style.setProperty('--y', r + 7 - rows);
        button.addEventListener('click', () => act(() => tapCard(i)));
        return button;
    });
    board.append(...hillCards);
}

const buttonOf = (card) => (card === WASTE ? waste : hillCards[card]);

function showCards() {
    if (laid !== table) layCards();
    hillCards.forEach((button, i) => {
        button.classList.toggle('gone', !(at.hill & (1 << i)));
        button.disabled = !isOpen(table, at, i);
    });

    const top = wasteTop(at);
    waste.disabled = top < 0;
    if (top >= 0) showFace(waste, table.pack[top]);
    else {
        waste.className = 'card empty';
        waste.textContent = '';
        waste.setAttribute('aria-label', 'No card turned yet');
    }

    // Turning a card leaves the focus on the pack, so a screen reader must be told of it.
    const turned = top >= 0 && state === 'playing' ? `Turned up: ${waste.getAttribute('aria-label')}` : '';
    if (byId('live').textContent !== turned) byId('live').textContent = turned;

    const more = nextInPack(at) >= 0;
    const ahead = countBits(at.pack & ~((1 << at.dealt) - 1));
    stock.disabled = !turnPack(table, at);
    stock.className = `card ${more ? 'back' : 'empty'}`;
    stock.textContent = more ? '' : stock.disabled ? '✕' : '↻';
    stock.setAttribute('aria-label', more ? `Turn a card, ${ahead} left` : stock.disabled ? 'The pack is finished' : 'Go through the pack again');
    byId('stock-count').textContent = `${ahead} left`;
    byId('stock-turn').textContent = `Time ${at.turn} of ${table.turns}`;

    for (const button of [...hillCards, waste]) button.setAttribute('aria-pressed', selected !== null && button === buttonOf(selected));
    const shown = !advice || !advice.move ? [] : advice.move.length ? advice.move.map(buttonOf) : [stock];
    for (const button of [...hillCards, waste, stock]) button.classList.toggle('hinted', shown.includes(button));
}

/** What can be pressed, from left to right. */
const playable = () => [stock, ...hillCards.slice().sort((a, b) => a.style.getPropertyValue('--x') - b.style.getPropertyValue('--x')), waste].filter((b) => !b.disabled);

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

function needText() {
    const rank = rankOf(cardAt(table, at, selected));
    const say = (r) => (NAMES[r].length > 2 ? `${NAMES[r]} (${r})` : NAMES[r]);
    const want = TARGET - rank;
    return `The ${say(rank)} needs ${want === 1 || want === 8 ? 'an' : 'a'} ${say(want)}.`;
}

function statusText() {
    if (advice) return advice.text;
    if (selected !== null) return needText();
    if (isStuck(table, at)) return 'Nothing fits, and the pack is finished. Undo, or restart the hill.';
    return 'Take away pairs that make 13. A King goes alone.';
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    const points = score();
    byId('score').textContent = points;
    byId('level').textContent = `${level}/${HILLS.length}`;
    byId('remaining').textContent = cardsLeft();
    byId('best').textContent = Math.max(points, best);
    byId('hill-name').textContent = HILLS[level - 1].name;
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
const MENU_VERSE = { verse: 'I will lift up mine eyes unto the hills, from whence cometh my help.', ref: 'Psalm 121:1' };
const GOAL = 'Clear each hill of cards from the foot to the top. Take away two open cards that make 13; a King goes alone.';

const paidText = () => [
    `${paid.cards} for the cards, ${paid.top} for the top`,
    paid.turns && `${paid.turns} for the pack not used`,
    paid.care && `${paid.care} for sure feet`,
].filter(Boolean).join(', ') + '.';

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = HILLS[level - 1];
    const points = `${score()} points`;
    switch (name) {
    case 'cleared': return [`The top of ${here.name}`, points, quote(here), paidText(), `On to ${HILLS[level].name}`];
    case 'over': return won
        ? ['All twelve hills!', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, hill ${level} of ${HILLS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Unto the Hills', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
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

    signing = name === 'over' && placeOf(score()) >= 0;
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
    byId('pick-name').textContent = `${pick}. ${HILLS[pick - 1].name}`;
    byId('pick-best').textContent = most ? `best climb ${most}` : 'not yet climbed';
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
        for (const text of [i + 1, s.name, s.score, s.hill]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score(), level);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

function goHome() {
    keepUnsignedScore();
    if (state !== 'playing') restoreJourney(); // the next hill, or none
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney(n) {
    keepUnsignedScore();
    if (underway) addScore(store.get(NAME_KEY), score(), level); // the journey left behind
    startJourney(n);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') nextHill();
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
    showScores(true, signScore(nameInput.value));
    btnStart.focus();
});

window.addEventListener('pagehide', keepUnsignedScore);

// ---------------------------------------------------------------------------
// Buttons and keys on the board
// ---------------------------------------------------------------------------

stock.addEventListener('click', () => act(turnCard));
waste.addEventListener('click', () => act(() => tapCard(WASTE)));

const TOOLS = { 'btn-undo': undo, 'btn-restart': restartHill, 'btn-hint': giveHint, 'btn-menu': goHome };
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

const KEYS = { d: turnCard, u: undo, r: restartHill, h: giveHint, m: goHome, Escape: goHome };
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
        act(undo);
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
