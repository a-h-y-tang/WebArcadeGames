// Blue, Purple and Scarlet: the table on the page, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const main = byId('play');
const stage = byId('stage');
const board = byId('board');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let screen = 'menu';
let pick = 1;          // the work chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let signing = false;   // a top five score is waiting for a name
let myPlace = -1;      // where that score is in the list
let pieces = [];       // the buttons, by slot
let columns = 3;

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

const PIECE_SHAPE = 120 / 84; // width by height
const GAP = 8;
const RING = 5; // room for the focus ring round the outermost pieces
const WIDEST = 200;

/** Uses the number of columns that makes the pieces largest. */
function fitBoard() {
    const width = stage.clientWidth - 2 * RING;
    const height = stage.clientHeight - 2 * RING;
    let widest = 0;
    for (let n = 2; n <= pieces.length; n++) {
        if (pieces.length % n) continue;
        const rows = pieces.length / n;
        const w = Math.min((width - GAP * (n - 1)) / n, ((height - GAP * (rows - 1)) / rows) * PIECE_SHAPE, WIDEST);
        if (w > widest) [widest, columns] = [w, n];
    }
    board.style.setProperty('--columns', columns);
    board.style.setProperty('--w', `${Math.floor(widest)}px`);
}

function makePieces(count) {
    pieces = Array.from({ length: count }, (_, slot) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.addEventListener('click', () => pickPiece(slot));
        return button;
    });
    board.replaceChildren(...pieces);
}

function showPieces() {
    if (pieces.length !== game.table.length) {
        makePieces(game.table.length);
        fitBoard();
    }
    const lit = game.hints ? game.target.slice(0, game.hints) : [];
    pieces.forEach((button, slot) => {
        const id = game.table[slot];
        if (button.dataset.id !== String(id)) {
            button.dataset.id = id;
            button.innerHTML = pieceArt(id);
        }
        const marked = slot === game.pin;
        const hinted = lit.includes(slot);
        const now = flash && flash.slots.includes(slot) ? flash.kind : '';
        button.className = 'piece';
        if (now) void button.offsetWidth; // so that the same movement can start again
        button.className = ['piece', marked && 'marked', hinted && 'hinted', now].filter(Boolean).join(' ');
        button.setAttribute('aria-pressed', picked.includes(slot));
        button.setAttribute('aria-label', pieceName(id) + (marked ? ', the marked piece' : '') + (hinted ? ', hint' : ''));
    });
}

function showCloth() {
    const { goal } = workNow();
    const cloth = byId('cloth');
    cloth.setAttribute('aria-label', `${game.cloth.length} of ${goal} trios woven`);
    cloth.replaceChildren(...Array.from({ length: goal }, (_, i) => {
        const patch = document.createElement('span');
        const ids = game.cloth[i];
        patch.className = `patch${ids ? ' done' : ''}`;
        if (ids) patch.innerHTML = patchArt(ids);
        return patch;
    }));
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

const ASKED = {
    colour: ['all of one colour', 'three different colours'],
    shape: ['all of one shape', 'three different shapes'],
    count: ['the same number on each', 'one, two and three'],
    stitch: ['all of one stitch', 'three different stitches'],
};

function taskText() {
    const { pin, order } = game;
    if (pin !== null) return 'Find a trio that has the marked piece ★';
    if (order) return `Any trio, but best: ${ASKED[order.feature][order.same ? 0 : 1]} (+${PAY.order})`;
    const loose = FEATURES.filter((f) => !(f in workNow().fixed)).map((f) => (f === 'count' ? 'number' : f));
    return `Alike or all different: ${loose.slice(0, -1).join(', ')} and ${loose.at(-1)}`;
}

const statusText = () => message || ['Pick three pieces that make a trio.', 'Pick two more.', 'Pick one more.'][picked.length] || '';

/** Writes text only when it changes, or a screen reader would say it again. */
function write(id, text) {
    if (byId(id).textContent !== String(text)) byId(id).textContent = text;
}

function showQuick() {
    const pay = quickPay();
    write('quick-label', `Quick pay ${pay}`);
    byId('quick-bar').style.transform = `scaleX(${pay / PAY.quick})`;
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

/** Shows the state as it now is. Called by game.js after every change. */
function refresh() {
    const points = score();
    write('score', points);
    write('best', Math.max(points, best));
    write('level', `${game.level}/${WORKS.length}`);
    write('trios', `${game.cloth.length}/${workNow().goal}`);
    write('threads', '●'.repeat(game.threads) || '–');
    byId('threads').setAttribute('aria-label', threadsText(game.threads));
    write('work-name', workNow().name);
    write('task', taskText());
    write('status', statusText());
    byId('status').classList.toggle('wrong', Boolean(flash && flash.kind === 'wrong'));
    byId('btn-hint').setAttribute('aria-disabled', game.hints === 3);
    showQuick();
    showCloth();
    showPieces();
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const threadsText = (n) => `${n} ${n === 1 ? 'thread' : 'threads'}`;
const quote = ({ verse, ref }) => `“${verse}” ${ref.replaceAll(' ', '\u00a0')}`;

const GOAL = 'Find three pieces that go together, and weave the cloths of the tabernacle. In each feature the three must be all alike or all different.';

const EXAMPLES = [
    { ids: [0, 12, 24], text: 'A trio: three colours, three shapes, one of each, all full.' },
    { ids: [9, 37, 65], text: 'A trio: all purple pomegranates; one, two and three; three stitches.' },
    { ids: [3, 30, 75], text: 'Not a trio: two are blue and one is scarlet.' },
];

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = workNow();
    const points = `${score()} points`;
    const paidText = () => `${game.earned} for the trios, ${PAY.work} for the work, ${paid.threads} for ${threadsText(game.threads)}.`;
    switch (name) {
    case 'finished': return [`${here.name} is finished`.replace(/^(The (?:Curtains|Cloths of Service)) is/, '$1 are'), points, quote(here), paidText(), `On to ${WORKS[game.level].name}`];
    case 'over':
        if (won) return ['All the work is finished!', points, quote(here), paidText(), 'New Journey'];
        return [
            game.threads ? 'Journey’s end' : 'The thread has run out', points,
            `You came as far as ${here.name}, work ${game.level} of ${WORKS.length}.`,
            game.threads ? '' : message, 'New Journey',
        ];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    case 'how': return ['How to play', '', GOAL, `A wrong trio costs a thread. You begin with ${FIRST_THREADS}, and each finished work gives one back. Trios found quickly, and one after another without a mistake or a hint, pay more.`, ''];
    default: return ['Blue, Purple and Scarlet', underway ? `${here.name}, ${points} so far` : '', quote(WORKS[1]), GOAL, underway ? 'Continue' : 'Start Journey'];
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
    byId('btn-new').hidden = !(menu && underway);
    byId('btn-end').hidden = !(menu && underway && score() > 0);
    for (const id of ['btn-how', 'btn-scores', 'btn-letters']) byId(id).hidden = !menu;
    btnHome.hidden = menu;
    byId('examples').hidden = name !== 'how';
    byId('picker').hidden = !menu || loadReached() < 2;
    if (menu) showPick();

    // Kept at once under the last name used, so that closing the page cannot lose it.
    myPlace = name === 'over' ? addScore(store.get(NAME_KEY), score(), game.level) : -1;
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
    pieces[0].focus({ preventScroll: true });
}

function showPick() {
    const reached = loadReached();
    pick = Math.min(Math.max(pick, 1), reached);
    const most = loadTops()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${WORKS[pick - 1].name}`;
    byId('pick-best').textContent = most ? `most paid ${most}` : 'not yet finished';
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
        for (const text of [i + 1, s.name, s.score, s.work]) row.insertCell().textContent = text;
        return row;
    }));
}

function makeExamples() {
    byId('examples').replaceChildren(...EXAMPLES.map(({ ids, text }) => {
        const figure = document.createElement('figure');
        const caption = document.createElement('figcaption');
        const row = document.createElement('div');
        figure.className = 'example';
        caption.textContent = text;
        row.innerHTML = ids.map((id) => `<span>${pieceArt(id)}</span>`).join('');
        figure.append(row, caption);
        return figure;
    }));
}

function showLetters() {
    const on = store.get(LETTERS_KEY) === 'on';
    document.body.classList.toggle('letters', on);
    byId('btn-letters').setAttribute('aria-pressed', on);
}

/** Puts the name in the box to the score just made. Nothing in the box leaves the score as it is. */
function signScore() {
    const name = nameInput.value.trim();
    if (!signing || !name) return;
    myPlace = renameScore(score(), store.get(NAME_KEY), name);
    store.set(NAME_KEY, cleanName(name));
}

function goHome() {
    signScore();
    if (state === 'playing') saveJourney(); // with the time spent
    else restoreJourney(); // the next work, or none
    picked = [];
    state = 'menu';
    showScreen('menu');
    refresh();
}

function newJourney(level) {
    signScore();
    if (state === 'over') restoreJourney(); // another tab may have begun one
    if (underway) addScore(store.get(NAME_KEY), score(), game.level); // the journey left behind
    startJourney(level);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'finished') nextWork();
    else if (screen === 'menu' && underway) resumeJourney();
    else newJourney(screen === 'menu' ? pick : 1);
}

const CLICKS = {
    'btn-start': proceed,
    'btn-new': () => newJourney(pick),
    'btn-end': endJourney,
    'btn-how': () => showScreen('how'),
    'btn-scores': () => showScreen('scores'),
    'btn-letters': () => { store.set(LETTERS_KEY, store.get(LETTERS_KEY) === 'on' ? 'off' : 'on'); showLetters(); },
    'btn-home': goHome,
    'btn-prev': () => { pick--; showPick(); },
    'btn-next': () => { pick++; showPick(); },
    'btn-hint': giveHint,
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(CLICKS)) byId(id).addEventListener('click', run);

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    nameInput.value = cleanName(nameInput.value); // to save an empty box is to choose the usual name
    signScore();
    signing = false;
    nameForm.hidden = true;
    showScores(true, myPlace);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Time, other tabs and leaving the page
// ---------------------------------------------------------------------------

let lastTick = performance.now();
setInterval(() => {
    const now = performance.now();
    if (state === 'playing' && !document.hidden) {
        passTime(Math.min(now - lastTick, 1000)); // a sleeping computer is not a slow player
        showQuick();
    }
    lastTick = now;
}, 200);

document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') saveJourney(); });
window.addEventListener('pagehide', () => {
    signScore();
    if (state === 'playing') saveJourney();
});

/** The saved journey may have gone on, or ended, somewhere else. Whatever is saved is the one to trust. */
function followSave() {
    if (state === 'over' || (state === 'menu' && screen !== 'menu')) return; // going to the menu from there reads it again
    state = 'menu';
    goHome();
}
window.addEventListener('storage', (e) => { if (e.key === JOURNEY_KEY || e.key === null) followSave(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followSave(); });

new ResizeObserver(fitBoard).observe(stage);

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

const KEYS = { h: giveHint, m: goHome, Escape: goHome };

/** Where an arrow leads from a slot, going round at the edges. */
function stepFrom(slot, key) {
    const count = pieces.length;
    switch (key) {
    case 'ArrowLeft': return (slot + count - 1) % count;
    case 'ArrowRight': return (slot + 1) % count;
    case 'ArrowUp': return (slot + count - columns) % count;
    case 'ArrowDown': return (slot + columns) % count;
    default: return -1;
    }
}

document.addEventListener('keydown', (e) => {
    // A key held down must not go on pressing buttons, on this screen or the next.
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target !== nameInput) return e.preventDefault();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state !== 'playing') {
        if (e.key === 'Escape' && !btnHome.hidden) goHome();
        return;
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[key]) {
        if (!e.repeat) KEYS[key]();
    } else {
        const slot = pieces.indexOf(document.activeElement);
        const next = stepFrom(Math.max(slot, 0), key);
        if (next < 0) return;
        pieces[slot < 0 ? 0 : next].focus();
    }
    e.preventDefault();
});

// ---------------------------------------------------------------------------

byId('patterns').innerHTML = stripePatterns();
makeExamples();
showLetters();
restoreJourney();
showScreen('menu');
refresh();
