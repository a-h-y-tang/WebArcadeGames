// Twelve Baskets: the dice, the card and the words around them, the menus and input.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const num = (n) => n.toLocaleString('en-US');
const enable = (element, on) => element.setAttribute('aria-disabled', !on); // not `disabled`, which would drop the focus

// ---------------------------------------------------------------------------
// The dice
// ---------------------------------------------------------------------------

// Nine places for a pip, left to right and top to bottom, and the faces that use each.
const PIPS = [[2, 3, 4, 5, 6], [], [4, 5, 6], [6], [1, 3, 5], [6], [4, 5, 6], [], [2, 3, 4, 5, 6]];

const dieButtons = Array.from({ length: DICE }, (_, i) => {
    const die = document.createElement('button');
    die.type = 'button';
    for (let p = 0; p < PIPS.length; p++) die.append(document.createElement('i'));
    die.addEventListener('click', () => toggle(i));
    byId('dice').append(die);
    return die;
});

function renderDice(r, live) {
    dieButtons.forEach((die, i) => {
        const face = r.dice[i] || 0;
        die.className = `die${face ? '' : ' blank'}${r.held[i] ? ' held' : ''}`;
        [...die.children].forEach((pip, p) => pip.classList.toggle('on', PIPS[p].includes(face)));
        die.setAttribute('aria-label', `Die ${i + 1}: ${face || 'not rolled'}${r.held[i] ? ', held' : ''}`);
        die.setAttribute('aria-pressed', r.held[i]);
        enable(die, live && canHold(r));
    });
}

/** Tumbles the dice that were just thrown. */
function showThrow(tumbling) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    dieButtons.forEach((die, i) => {
        if (!tumbling[i] || !die.animate) return;
        die.animate([
            { transform: `translateY(-30%) rotate(${i % 2 ? -200 : 200}deg) scale(0.8)`, opacity: 0.3 },
            { transform: 'none', opacity: 1 },
        ], { duration: 240 + i * 40, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
    });
}

// ---------------------------------------------------------------------------
// The card
// ---------------------------------------------------------------------------

const cardBox = byId('card');

/** A line of the card: its name with small print under it, and its points. */
function addLine(tag, id, label, note) {
    const line = document.createElement(tag);
    line.id = id;
    const words = document.createElement('span');
    words.className = 'words';
    words.append(label);
    const small = document.createElement('small');
    small.textContent = note;
    words.append(small);
    const points = document.createElement('span');
    points.className = 'points';
    line.append(words, points);
    cardBox.append(line);
    return line;
}

const rowButtons = new Map();
for (const { key, label, note } of ROWS) {
    const row = addLine('button', `row-${key}`, label, note);
    row.type = 'button';
    row.className = 'row';
    row.addEventListener('click', (e) => {
        const before = run;
        const written = run && Object.keys(run.card).length;
        write(key);
        // Pressed from the keyboard: on to the next roll.
        if (!e.detail && run === before && run && Object.keys(run.card).length > written) byId('btn-roll').focus();
    });
    rowButtons.set(key, row);
    if (key === 'sixes') addLine('div', 'fishes', 'Two Fishes', '35 for 63 above');
}

function renderCard(r, live) {
    const { rows } = placeOf(r);
    for (const { key, label } of ROWS) {
        const row = rowButtons.get(key);
        row.hidden = !rows.includes(key);
        if (row.hidden) continue;
        const written = key in r.card;
        const offer = !written && live && r.dice.length ? scoreFor(key, r.dice) : null;
        row.className = `row${written ? ' written' : offer === null ? '' : offer ? ' offer' : ' nothing'}${doubted === key ? ' doubted' : ''}`;
        row.querySelector('.points').textContent = written ? r.card[key] : offer ?? '';
        row.setAttribute('aria-label', `${label}${written ? `, written, ${r.card[key]}` : offer === null ? '' : `, ${offer} now`}`);
        enable(row, offer !== null);
    }
    const withFishes = FACE_ROWS.every((key) => rows.includes(key)); // or 63 is out of reach
    const fishesLine = byId('fishes');
    fishesLine.hidden = !withFishes;
    fishesLine.classList.toggle('written', fishes(r.card) > 0);
    fishesLine.querySelector('.points').textContent = fishes(r.card) || `${faceTotal(r.card)}/${FISHES_AT}`;
    cardBox.style.setProperty('--lines', Math.ceil((rows.length + withFishes) / 2));
}

/** Moves the focus to the next row that can still be written, or the one before. */
function moveRow(step) {
    if (!canPlay()) return;
    const rows = openRows(run).map((key) => rowButtons.get(key));
    const at = rows.indexOf(document.activeElement);
    rows[at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length].focus();
}

// ---------------------------------------------------------------------------
// Around the dice
// ---------------------------------------------------------------------------

/** The run on show: a place that has just ended stays up until its result is read. */
const shownRun = () => (result ? result.shown : run) || { mode: 'places', place: pick, score: 0, tries: TRIES, card: {}, ...freshTurn() };

function tipText(r) {
    if (result) return { won: 'The basket is full!', lost: 'The basket is not full yet.', card: 'The card is full.', left: '' }[result.kind];
    if (notice) return notice;
    const { goal, tip } = placeOf(r);
    const turns = openRows(r).length;
    if (r.dice.length) {
        if (!r.rolls) return 'Choose a row to write in.';
        if (!r.held.includes(true)) return 'Hold the dice to keep and roll again, or choose a row.';
        const loose = r.held.filter((h) => !h).length;
        return loose ? `Roll the other ${loose === 1 ? 'die' : loose}, or choose a row.` : 'All five are held. Choose a row.';
    }
    if (!Object.keys(r.card).length) return tip;
    const need = goal - cardTotal(r.card);
    const left = turns === 1 ? 'The last turn' : `${turns} turns left`;
    if (!goal) return `${left}.`;
    return need > 0 ? `${left}. You need ${need} more.` : `${left}. You have enough, and every point still counts!`;
}

function render() {
    const r = shownRun();
    const { name, goal, rows } = placeOf(r);
    const live = Boolean(run) && !result;
    const classic = r.mode === 'card';
    byId('turn').textContent = `${Math.min(rows.length, Object.keys(r.card).length + 1)}/${rows.length}`;
    byId('points').textContent = classic ? cardTotal(r.card) : `${cardTotal(r.card)}/${goal}`;
    byId('score-label').textContent = classic ? 'Best' : 'Score';
    byId('score').textContent = classic ? (loadScores('card')[0]?.value ?? '–') : num(r.score);
    byId('tries-stat').hidden = classic;
    byId('tries').textContent = r.tries;
    byId('place-name').textContent = classic ? name : `${r.place}. ${name}`;

    renderDice(r, live);
    renderCard(r, live);
    byId('tip').textContent = tipText(r);
    byId('btn-roll').textContent = `Roll · ${r.rolls} left`;
    enable(byId('btn-roll'), live && canRoll(r));
    draw();
}

// Everything said in one go is read out together, with the tip that follows from it.
let spoken = [];
function say(text) {
    if (!spoken.length) {
        queueMicrotask(() => {
            byId('live').textContent = [...spoken, byId('tip').textContent].join(' ').trim();
            spoken = [];
        });
    }
    spoken.push(text);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help', or '' over the dice
let pick = 1;          // the place chosen on the menu
let signing = false;   // a top five score is waiting for a name
let fromDice = false;  // the scoring table was opened over the dice

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'result') return resultText();
    if (name === 'scores') {
        const none = !loadScores('places').length && !loadScores('card').length;
        return ['High scores', '', none ? 'No scores yet. Yours could be the first!' : '', ''];
    }
    if (name === 'help' && fromDice) return ['Scoring', '', 'A row that the dice do not fit scores 0.', 'Back to the dice'];
    if (name === 'help') {
        return ['How to play', '', 'Roll five dice up to three times in a turn, holding any you want to keep. Then write '
            + 'them in one row of the card. Each row is written once, so choose well. Reach the goal by the last row to '
            + 'fill the basket and go on. You have three tries in all. One full card has all thirteen rows and no goal: '
            + 'score as much as you can.', ''];
    }
    const text = 'Five dice for five loaves, and twelve places where there was bread enough. Roll, hold and fill a basket at each.';
    if (!run) return ['Twelve Baskets', quote(PLACES[pick - 1]), text, 'Begin'];
    return ['Twelve Baskets', quote(placeOf(run)), text, run.mode === 'card' ? 'Continue the card' : `Continue place ${run.place}`];
}

function resultText() {
    const { kind, shown, points, ended, value } = result;
    const { place, tries } = shown;
    const at = placeOf(shown);
    if (kind === 'card') return ['The card is full', quote(at), `You gathered ${num(points)} points.`, 'Another card'];
    if (kind === 'won') {
        const sum = `${num(points)} points, and ${at.goal} were needed.`;
        return ended
            ? ['Twelve baskets full!', quote(CARD), `${sum} You have been to all twelve places. Your score is ${num(value)}.`, 'New run']
            : ['The basket is full!', quote(at), sum, `On to place ${place + 1}`];
    }
    if (ended) {
        const why = kind === 'lost' ? `You gathered ${points} of ${at.goal}. ` : '';
        return ['Well gathered', '', `${why}You reached place ${place}, ${at.name}. Your score is ${num(value)}.`, `Begin at place ${place}`];
    }
    return ['Not quite full', '', `You gathered ${points} of ${at.goal}. ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
}

function showScreen(name) {
    paused = true;
    screen = name;
    const [title, verse, text, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-verse').textContent = verse;
    byId('overlay-text').textContent = text;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    byId('btn-card').hidden = !menu || Boolean(run);
    byId('btn-scores').hidden = !menu;
    byId('btn-howto').hidden = !menu;
    byId('btn-end').hidden = !menu || !run;
    byId('btn-end').textContent = run && run.mode === 'card' ? 'End card' : 'End run';
    btnHome.hidden = menu || (name === 'help' && fromDice);
    byId('picker').hidden = !menu || Boolean(run) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();
    byId('values').hidden = name !== 'help';

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended && result.listed);
    nameForm.hidden = !signing;
    for (const mode of ['places', 'card']) {
        showScores(mode, name === 'scores' || (ended && !signing && result.shown.mode === mode));
    }

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    if (signing) nameInput.value = lastName();
    // On a phone, focusing the name would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

/** Closes whatever is up, and plays on. */
function play() {
    clearTimeout(resultTimer);
    paused = false;
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the dice
}

function showResult() {
    clearTimeout(resultTimer);
    showScreen('result');
}

function showMenu() {
    keepName();
    if (result && screen !== 'result') { // it is on its way: show it now
        showResult();
        return;
    }
    if (result) {
        pickFrom(result.shown);
        result = null;
    }
    showScreen('menu');
}

function showHelp(overDice) {
    if (overDice && result) return;
    fromDice = overDice;
    showScreen('help');
}

/** Offers the place a run got to. A full card has none, and leaves the choice alone. */
function pickFrom({ mode, place }) {
    if (mode === 'places') pick = Math.min(place, loadReached());
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    showPick();
    render();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${PLACES[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(PLACES[pick - 1]);
    enable(byId('btn-prev'), pick > 1);
    enable(byId('btn-next'), pick < loadReached());
}

function showScores(mode, visible, mine = '') {
    const table = byId(mode === 'card' ? 'card-scores' : 'place-scores');
    const list = visible ? loadScores(mode) : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', s.id === mine);
        const cells = [i + 1, s.name, num(s.value)];
        if (mode === 'places') cells.push(s.place);
        for (const text of cells) row.insertCell().textContent = text;
        return row;
    }));
}

/** Puts the name in the box to the score just listed. */
function keepName() {
    if (!signing) return;
    signing = false;
    const name = nameInput.value.trim(); // left empty, the box shows the default, which is what is signed
    if (name) store.set(NAME_KEY, cleanName(name));
    signScore(result.shown.mode, result.shown.id, name);
}

/** The main button of whichever screen is up. */
function proceed() {
    keepName();
    if (screen === 'result' && result.ended) {
        const { mode, place } = result.shown;
        newRun(mode, result.kind === 'won' ? 1 : place);
    } else if (run) {
        result = null;
        play();
        render();
    } else {
        newRun('places', pick);
    }
}

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    keepName();
    nameForm.hidden = true;
    showScores(result.shown.mode, true, result.shown.id);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

for (const [id, act] of Object.entries({
    'btn-roll': roll,
    'btn-help': () => showHelp(true),
    'btn-menu': showMenu,
    'btn-start': proceed,
    'btn-card': () => newRun('card'),
    'btn-scores': () => showScreen('scores'),
    'btn-howto': () => showHelp(false),
    'btn-end': endRun,
    'btn-home': showMenu,
    'btn-prev': () => choosePick(pick - 1),
    'btn-next': () => choosePick(pick + 1),
})) byId(id).addEventListener('click', act);

// After a click with the mouse the keys go back to the dice, or Space would
// press that button again. `detail` is 0 when a key pressed it.
wrap.addEventListener('click', (e) => {
    if (e.detail && document.activeElement && !screen) document.activeElement.blur();
});

function escape() {
    if (screen === 'help' && fromDice) proceed();
    else if (screen !== 'menu') showMenu();
    else if (run) proceed();
}

/** Space and Enter: a menu's main button even when it has lost the focus, or else a roll. */
function mainKey() {
    if (!screen) roll();
    else if (!btnStart.hidden) proceed();
}

const KEYS = {
    ' ': mainKey,
    enter: mainKey,
    r: roll,
    arrowup: () => moveRow(-1),
    arrowdown: () => moveRow(1),
    m: () => (screen === 'menu' ? escape() : showMenu()),
    escape,
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target === nameInput && e.key !== 'Escape') return;
    const onButton = e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter'); // which answers for itself
    if (e.repeat) {
        if (onButton || e.key === ' ') e.preventDefault(); // but not to a key still held from the last press
        return;
    }
    if (onButton) return;
    if (screen && e.key.startsWith('Arrow')) return; // a long menu scrolls
    const act = KEYS[e.key.toLowerCase()];
    if (act) {
        e.preventDefault();
        act();
    } else if (e.key >= '1' && e.key <= String(DICE)) {
        toggle(Number(e.key) - 1);
    }
});

keepOldBest();
run = loadRun();
pick = loadReached();
showScreen('menu');
new ResizeObserver(draw).observe(canvas);
