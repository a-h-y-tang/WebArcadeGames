// Hearts: the words around the table, the menus, input and fitting the screen.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const btnPass = byId('btn-pass');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const yourTurn = () => !screen && state === 'playing' && turn === 0 && !holdingTrick();

// ---------------------------------------------------------------------------
// Around the table
// ---------------------------------------------------------------------------

function trickText() {
    const { winner, plays } = lastTrick;
    const points = handPoints(plays.map((t) => t.card));
    return `${SEATS[winner]} ${winner ? 'takes' : 'take'} the trick${points ? `: ${plural(points, 'point')}` : ''}.`;
}

function statusText() {
    if (state === 'passing') {
        const way = { left: 'left, to West', right: 'right, to East', across: 'across, to North' }[passDirection(handNumber)];
        const left = 3 - selectedCards.length;
        return left ? `Pass ${way}: choose ${left}${left < 3 ? ' more' : ''}` : `Pass ${way}: press Pass`;
    }
    if (holdingTrick()) return trickText();
    if (state !== 'playing') return '';
    if (turn) return `${SEATS[turn]} is thinking…`;
    if (trick.length) return `Your turn: follow ${SUIT_GLYPH[trick[0].card.suit]} if you can`;
    return trickNumber === 1 ? 'Your lead: play the two of clubs' : 'Your lead';
}

function render() {
    scores.forEach((score, p) => {
        const points = state === 'playing' ? handPoints(taken[p]) : 0;
        byId(`score-${p}`).textContent = score;
        byId(`hand-${p}`).textContent = points ? `+${points}` : '';
        byId(`player-${p}`).classList.toggle('active', state === 'playing' && turn === p);
    });
    byId('status').textContent = statusText();
    btnPass.hidden = state !== 'passing';
    btnPass.disabled = selectedCards.length !== 3;
    if (cursor >= hands[0].length) cursor = hands[0].length - 1;
    draw();
}

const RANK_WORD = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
const SUIT_WORD = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const spokenName = (card) => `${RANK_WORD[card.rank] || card.rank} of ${SUIT_WORD[card.suit]}`;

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

let screen = 'menu';   // 'menu' | 'hand' | 'result' | 'scores' | 'help' | 'quit', or '' over a game
let pick = firstPick(); // the table chosen on the menu
let signing = false;   // a top five score is waiting for a name

const inGame = () => state !== 'ready' && state !== 'over';
const currentTable = () => TABLES[(inGame() ? table : pick) - 1];
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00A0')}`; // the reference stays on one line
const joined = (names) => names.join(names.length > 2 ? ', ' : ' and ').replace(/, (?=[^,]*$)/, ' and ');

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'scores') return ['High scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', ''];
    if (name === 'help') {
        return ['How to play', '', 'Take as few points as you can. Each heart costs 1 and the queen of spades costs 13. '
            + 'Before most hands you pass three cards to another player. Whoever has the two of clubs leads it. '
            + 'Follow the suit led if you can. The highest card of that suit takes the trick and leads the next. '
            + 'You cannot lead a heart until one has been played. '
            + 'Take all 26 points and you shoot the moon: everybody else gets 26 instead. '
            + 'The game ends when somebody reaches the finish, and the fewest points win. '
            + 'Your score is how far the others finish above you, with a bonus for winning that grows with each table.', ''];
    }
    if (name === 'quit') return ['Give up this game?', '', 'The points so far will be lost.', 'Give it up'];
    if (name === 'hand') return handText();
    if (name === 'result') return resultText();
    return ['Hearts', quote(currentTable()),
        inGame() ? `Table ${table}: ${SEATS.map((seat, p) => `${seat} ${scores[p]}`).join(', ')}. Playing to ${target()}.`
            : 'Take as few hearts as you can, and watch for the queen of spades.',
        inGame() ? 'Go on' : 'Begin'];
}

function handText() {
    const moon = lastHand.filter((p) => p === 26).length === 3 ? lastHand.indexOf(0) : -1;
    const way = passDirection(handNumber);
    return [moon < 0 ? 'Hand over' : `${SEATS[moon]} shot the moon!`, '',
        `${way === 'none' ? 'Nobody passes in the next hand.' : `Next you pass ${way}.`} Playing to ${target()}.`, 'Next hand'];
}

function resultText() {
    const won = winners();
    const names = joined(won.map((p) => SEATS[p]));
    const title = won.length === 1 && won[0] ? `${names} wins` : won.length === 1 ? 'You win!' : `${names} win`;
    return [title, won.includes(0) ? quote(TABLES[table - 1]) : '',
        `${SEATS.map((seat, p) => `${seat} ${scores[p]}`).join(', ')}. Your score is ${gameScore(scores, table)}.`, 'Play again'];
}

function showScreen(name) {
    clearTimers(); // nobody plays on while a screen is up
    lastTrick = null;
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
    byId('btn-end').hidden = !menu || !inGame();
    btnHome.hidden = menu;
    btnHome.textContent = name === 'quit' ? 'Keep playing' : 'Menu';
    byId('picker').hidden = !menu || inGame();
    if (!byId('picker').hidden) showPick();
    fillTable(byId('hand-table'), name === 'hand' ? SEATS.map((seat, p) => [seat, lastHand[p], scores[p]]) : []);

    signing = name === 'result' && rankOf(gameScore(scores, table)) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'result' && !signing));
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    else if (name === 'result') closeGame(); // nothing left to do but show it

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    // On a phone, focusing the name would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

function hideOverlay() {
    if (!screen) return;
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    document.activeElement.blur(); // keys go to the table
}

function choosePick(n) {
    pick = Math.min(TABLES.length, Math.max(1, n));
    showPick();
}

function showPick() {
    const { name, seats, target: finish } = TABLES[pick - 1];
    byId('pick-name').textContent = `${pick}. ${name}${loadWon().includes(pick) ? ' ✓' : ''}`;
    const level = (i) => LEVELS[seats[i]].label;
    const same = seats.every((s) => s === seats[0]);
    byId('pick-about').textContent = `${same ? `Three ${level(0)} players` : `West ${level(0)}, North ${level(1)}, East ${level(2)}`}, to ${finish} points`;
    byId('overlay-verse').textContent = quote(TABLES[pick - 1]);
    // Not `disabled`, which would drop the focus.
    byId('btn-prev').setAttribute('aria-disabled', pick === 1);
    byId('btn-next').setAttribute('aria-disabled', pick === TABLES.length);
}

/** Fills a table with rows of text, or hides it if there are none. */
function fillTable(element, rows, marked = -1) {
    element.hidden = !rows.length;
    element.tBodies[0].replaceChildren(...rows.map((cells, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === marked);
        for (const text of cells) row.insertCell().textContent = text;
        return row;
    }));
}

function showScores(visible, mine = -1) {
    fillTable(byId('scores'), visible ? loadScores().map((s, i) => [i + 1, s.name, s.score, s.table]) : [], mine);
}

/** The game is over and its score dealt with: nothing more to save. */
function closeGame() {
    pick = table;
    state = 'ready';
    changed();
}

/** Puts the score in the top five. Returns its rank. */
function sign(name) {
    signing = false;
    const rank = addScore(name, gameScore(scores, table), table);
    closeGame();
    return rank;
}

/** A top five score left without a name is kept under the last one used. */
function keepUnsignedScore() {
    if (signing) sign(nameInput.value.trim() || store.get(NAME_KEY));
}

function showMenu() {
    keepUnsignedScore();
    // The scores of the last hand are on their way: show them first.
    if (!screen && (state === 'handover' || state === 'over')) settle();
    else showScreen('menu');
}

/** Closes the menu over a game still being played. */
function resume() {
    if (state === 'handover') {
        newHand();
        return;
    }
    hideOverlay();
    scheduleAi();
    render();
}

/** The main button of whichever screen is up. */
function proceed() {
    keepUnsignedScore();
    if (screen === 'quit') {
        closeGame();
        showScreen('menu');
    } else if (inGame()) {
        resume();
    } else {
        startGame(pick);
    }
}

/** The button beside it: back to the game, or to the menu. */
function goBack() {
    if (screen === 'quit') resume(); else showMenu();
}

btnStart.addEventListener('click', proceed);
btnHome.addEventListener('click', goBack);
btnPass.addEventListener('click', confirmPass);
byId('btn-menu').addEventListener('click', showMenu);
byId('btn-end').addEventListener('click', () => showScreen('quit'));
byId('btn-scores').addEventListener('click', () => showScreen('scores'));
byId('btn-help').addEventListener('click', () => showScreen('help'));
byId('btn-prev').addEventListener('click', () => choosePick(pick - 1));
byId('btn-next').addEventListener('click', () => choosePick(pick + 1));

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    const name = nameInput.value.trim();
    if (name) store.set(NAME_KEY, cleanName(name));
    const rank = sign(name);
    nameForm.hidden = true;
    showScores(true, rank);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

/** Plays one of your cards, or picks it up or puts it back before the pass. */
function chooseCard(card) {
    if (state === 'passing' && !screen) {
        const code = cardName(card);
        if (selectedCards.includes(code)) selectedCards = selectedCards.filter((c) => c !== code);
        else if (selectedCards.length < 3) selectedCards.push(code);
        changed();
    } else if (yourTurn()) {
        playCard(0, card);
    }
}

canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    const card = cardAt(((e.clientX - box.left) * view.w) / box.width, ((e.clientY - box.top) * view.h) / box.height);
    cursor = -1;
    if (card) chooseCard(card); else draw();
});

function moveCursor(step) {
    const count = hands[0].length;
    if (!count) return;
    document.activeElement.blur(); // or Enter would press the last button clicked
    // The first press only shows where the keys are.
    if (cursor < 0) cursor = step > 0 ? 0 : count - 1;
    else cursor = (cursor + step + count) % count;
    const card = hands[0][cursor];
    const chosen = selectedCards.includes(cardName(card));
    const barred = yourTurn() && !legalPlays(0).some((c) => sameCard(c, card));
    say(`${spokenName(card)}${chosen ? ', chosen' : barred ? ', cannot be played now' : ''}.`);
    draw();
}

/** R asks before giving up a game; on the menu or a result it starts one. */
function newGameKey() {
    if (!screen && state === 'over') showMenu(); // the result comes first
    else if (!inGame()) proceed();
    else if (screen !== 'quit') showScreen('quit');
}

function menuKey() {
    if (screen === 'menu' && inGame()) resume(); else showMenu();
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === nameInput) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && !screen) {
        e.preventDefault();
        moveCursor(step);
        return;
    }
    const onButton = e.target instanceof HTMLButtonElement; // which answers for itself
    if (e.repeat) {
        if (onButton) e.preventDefault(); // but not to a key still held from before
        return;
    }
    const key = e.key.toLowerCase();
    if (!screen && !onButton && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        if (key === ' ' && state === 'passing' && selectedCards.length === 3) confirmPass();
        else if (cursor >= 0) chooseCard(hands[0][cursor]);
    } else if (key === 'escape') {
        if (screen === 'quit') goBack(); else menuKey();
    } else if (key === 'm') {
        menuKey();
    } else if (key === 'r') {
        newGameKey();
    }
});

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MAX_VIEW = { w: 900, h: 720 };

/**
 * Gives the table all the room the rest of the page leaves. In a short, wide
 * window, such as a phone on its side, the rest goes beside it.
 */
function fitTable() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 500;
    wrap.classList.toggle('side', side);
    const num = (v) => parseFloat(v) || 0;
    const body = getComputedStyle(document.body);
    const gaps = getComputedStyle(wrap);
    let w = innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    let h = innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (side) {
        w -= num(gaps.getPropertyValue('--column')) + num(gaps.columnGap);
    } else {
        for (const part of wrap.children) {
            if (part !== canvas && part.offsetHeight) h -= part.offsetHeight + num(gaps.rowGap);
        }
    }
    view.w = Math.max(200, Math.min(MAX_VIEW.w, Math.floor(w)));
    view.h = Math.max(200, Math.min(MAX_VIEW.h, Math.floor(h)));
    wrap.style.setProperty('--view-w', `${view.w}px`);
    wrap.style.setProperty('--view-h', `${view.h}px`);
    L = layoutFor(view.w, view.h);
    // Back the canvas with real device pixels so it stays sharp.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(view.w * ratio);
    canvas.height = Math.round(view.h * ratio);
    draw();
}

// A phone's address bar slides away, and the touch layer hides the keyboard
// help, without a resize event: compare a cheap key and fit again on a change.
let fitKey = '';
function maybeFit() {
    const key = [innerWidth, innerHeight, window.devicePixelRatio, document.documentElement.className].join();
    if (key === fitKey) return;
    fitKey = key;
    fitTable();
}

const savedGame = loadGame();
if (savedGame) restoreGame(savedGame);
maybeFit();
showScreen(state === 'over' ? 'result' : 'menu');
window.addEventListener('resize', maybeFit);
setInterval(maybeFit, 200);
