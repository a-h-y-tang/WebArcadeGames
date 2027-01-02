// Scribe's Crossword: the figures, the clues, the menus, and what the player does.

const byId = (id) => document.getElementById(id);
const play = byId('play');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnNew = byId('btn-new');
const btnEnd = byId('btn-end');
const btnScores = byId('btn-scores');
const btnHome = byId('btn-home');
const btnPrev = byId('btn-prev');
const btnNext = byId('btn-next');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

let note = '';         // the line under the clue
let noteKind = '';     // good, bad or nothing
let screen = 'menu';
let pick = 1;          // the scroll chosen on the menu
let best = 0;          // the best saved score, read when a screen opens or closes
let asked = null;      // the button that has asked to be pressed again
let signing = false;   // a top five score is waiting for a name
let banked = null;     // that score, if it has been kept already in case the page is lost
let heldOver = false;  // a key may still be down from before the screen opened
let listed = null;     // the puzzle whose clues are in the lists

const onTouch = () => document.documentElement.classList.contains('tc-touch');
const counted = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------------
// Figures, clues and scroll
// ---------------------------------------------------------------------------

const clueOf = ({ clue, len }) => `${clue} (${len})`;
const fullClue = (entry) => `${entry.num} ${entry.dir}: ${clueOf(entry)}`;

byId('keyboard').append(...['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM<'].map((letters) => {
    const row = document.createElement('div');
    row.append(...[...letters].map((letter) => {
        const key = document.createElement('button');
        key.type = 'button';
        key.className = 'key';
        key.dataset.key = letter === '<' ? 'back' : letter;
        key.textContent = letter === '<' ? '⌫' : letter;
        if (letter === '<') key.setAttribute('aria-label', 'Rub out');
        return key;
    }));
    return row;
}));

function listClues() {
    listed = puzzle;
    for (const dir of ['across', 'down']) {
        byId(`${dir}-list`).replaceChildren(...puzzle.entries.filter((e) => e.dir === dir).map((entry) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'clue';
            button.dataset.num = entry.num;
            const num = document.createElement('b');
            const text = document.createElement('span');
            num.textContent = entry.num;
            text.textContent = clueOf(entry);
            button.append(num, text);
            button.addEventListener('click', () => {
                showClues(false);
                go(() => select(entry.r, entry.c, entry.dir));
            });
            return button;
        }));
    }
}

function markClues() {
    const chosen = currentEntry();
    for (const entry of puzzle.entries) {
        const button = byId(`${entry.dir}-list`).querySelector(`[data-num="${entry.num}"]`);
        button.classList.toggle('done', isDone(entry));
        if (button.classList.toggle('active', entry === chosen)) {
            button.setAttribute('aria-current', 'true');
            button.scrollIntoView({ block: 'nearest' });
        } else button.removeAttribute('aria-current');
    }
}

const isListing = () => play.classList.contains('listing');

/** Opens or closes the list of clues, on screens too small to have it always there. */
function showClues(open) {
    const closing = isListing() && !open;
    play.classList.toggle('listing', open);
    for (const part of play.querySelectorAll('.hud, #stage, .foot')) part.inert = open; // they are behind it
    byId('btn-clues').setAttribute('aria-expanded', open);
    if (open) {
        const active = document.querySelector('.clue.active');
        active.scrollIntoView({ block: 'center' });
        active.focus({ preventScroll: true });
    } else if (closing) canvas.focus({ preventScroll: true });
}

function readBest() {
    const [first] = loadScores();
    best = first ? first.score : 0;
}

let drawing = 0;
function redraw() {
    if (drawing) return;
    drawing = requestAnimationFrame(() => {
        drawing = 0;
        sharpen(); // the pixel ratio can change with nothing to tell of it
        draw();
    });
}

/** Shows the state as it now is. The grid keeps still if the chosen cell was tapped. */
function refresh(still = false) {
    byId('score').textContent = score;
    byId('level').textContent = `${scroll}/${SCROLLS.length}`;
    byId('words').textContent = `${wordsDone()}/${puzzle.entries.length}`;
    byId('revealed').textContent = fixed.size;
    byId('best').textContent = Math.max(score, best);
    byId('clue-text').textContent = fullClue(currentEntry());
    byId('status').textContent = note;
    byId('status').className = noteKind;
    if (listed !== puzzle) {
        listClues();
        measure();
    }
    markClues();
    if (!still) follow();
    redraw();
}

/** Gives the canvas as many pixels as the screen has under it. */
function sharpen() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const [width, height] = [view.cols, view.rows].map((n) => Math.round(n * view.cell * ratio));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
}

const EDGE = 4; // room for the line that shows the scroll has the focus

/** Fits the scroll to the room there is for it. */
function measure() {
    const { clientWidth, clientHeight } = byId('stage');
    fitView(clientWidth - 2 * EDGE, clientHeight - 2 * EDGE);
    canvas.style.width = `${view.cols * view.cell}px`;
    canvas.style.height = `${view.rows * view.cell}px`;
}

new ResizeObserver(() => {
    // The window may have grown enough to have the clues always there.
    if (isListing() && !byId('btn-clues').offsetWidth) showClues(false);
    measure();
    follow();
    sharpen();
    draw(); // now, as changing the size has wiped it
}).observe(byId('stage'));

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;
const MENU_VERSE = { verse: 'This Ezra went up from Babylon; and he was a ready scribe in the law of Moses.', ref: 'Ezra 7:6' };
const GOAL = 'Twelve crosswords, and every answer comes from the Bible. Read a clue and write its answer in the numbered cells; where two words cross they share a letter. The words are new each time.';

function paidText() {
    const { written, care } = earned;
    return `${written} for the letters you wrote, ${care} for care. ${fixed.size ? `${counted(fixed.size, 'letter')} revealed.` : 'None revealed!'}`;
}

/** The words of a screen: title, figure, verse or message, detail, main button. */
function screenText(name) {
    const here = SCROLLS[scroll - 1];
    const points = `${score} points`;
    switch (name) {
    case 'cleared': return [`${here.name} is finished`, points, quote(here), paidText(), `On to ${SCROLLS[scroll].name}`];
    case 'over': return won
        ? ['The last scroll is finished', points, quote(here), paidText(), 'New Journey']
        : ['Journey’s end', points, `You came as far as ${here.name}, scroll ${scroll} of ${SCROLLS.length}.`, '', 'New Journey'];
    case 'scores': return ['High Scores', '', loadScores().length ? '' : 'No scores yet. Yours could be the first!', '', ''];
    default: return ['Scribe’s Crossword', underway ? `${here.name}, ${points} so far` : '', quote(MENU_VERSE), GOAL, underway ? 'Continue' : 'Start Journey'];
    }
}

function showScreen(name) {
    screen = name;
    heldOver = true;
    readBest();
    const [title, figure, sub, detail, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-score').textContent = figure;
    byId('overlay-sub').textContent = sub;
    byId('overlay-detail').textContent = detail;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    ask(null);
    btnNew.hidden = !(menu && underway);
    btnEnd.hidden = !(menu && underway && score > 0);
    btnScores.hidden = !menu;
    btnHome.hidden = menu;
    byId('picker').hidden = !menu;
    if (menu) showPick();

    signing = name === 'over' && rankOf(score) >= 0;
    nameForm.hidden = !signing;
    showScores(name === 'scores' || (name === 'over' && !signing));

    // The finished scroll is seen for a moment before the card covers it.
    overlay.classList.toggle('late', name === 'cleared' || (name === 'over' && won));
    overlay.classList.add('visible');
    overlay.scrollTop = 0;
    play.inert = true;
    if (signing) nameInput.value = store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '';
    // On a phone, focusing the box would throw the keyboard over the result.
    if (signing && !onTouch()) nameInput.focus();
    else (action ? btnStart : btnHome).focus({ preventScroll: true });
    refresh();
}

function hideOverlay() {
    readBest(); // a journey left behind may have just been added
    overlay.classList.remove('visible');
    play.inert = false;
    showClues(false);
    say(onTouch() ? 'Tap a cell or a clue, then the letters.' : 'Click a cell or a clue, then type.');
    refresh();
    describe('');
    canvas.focus({ preventScroll: true });
}

function showPick() {
    pick = Math.min(Math.max(pick, 1), SCROLLS.length);
    const paid = loadPoints()[pick - 1];
    byId('pick-name').textContent = `${pick}. ${SCROLLS[pick - 1].name}`;
    byId('pick-best').textContent = paid === null ? 'not finished yet' : `best ${paid}`;
    btnPrev.setAttribute('aria-disabled', pick === 1);
    btnNext.setAttribute('aria-disabled', pick === SCROLLS.length);
}

function showScores(visible, mine = -1) {
    const table = byId('scores');
    const list = visible ? loadScores() : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', i === mine);
        for (const text of [i + 1, s.name, s.score, s.scroll]) row.insertCell().textContent = text;
        return row;
    }));
}

function signScore(name) {
    signing = false;
    nameForm.hidden = true;
    unbank();
    if (name && name.trim()) store.set(NAME_KEY, cleanName(name));
    return addScore(name, score, scroll);
}

/** A top five score nobody signed is kept under the last name used. */
function keepUnsignedScore() {
    if (signing) signScore(nameInput.value.trim() || store.get(NAME_KEY));
}

/** Takes the banked score off the list, so that it can go back on with its name. */
function unbank() {
    if (banked) dropScore(banked);
    banked = null;
}

/** The page may never come back once it is hidden, so nothing may be left unsaved. */
function keepAll() {
    if (state === 'playing') saveJourney();
    if (!signing) return;
    unbank();
    banked = { name: cleanName(nameInput.value.trim() || store.get(NAME_KEY)), score, scroll };
    addScore(banked.name, score, scroll);
}

function goHome() {
    keepUnsignedScore();
    if (state === 'playing') saveJourney(); // for the time since the last move
    if (state === 'cleared') restoreJourney(); // the next scroll, as it was saved
    if (state === 'over') restoreJourney(); // another tab may have begun one
    state = 'menu';
    showScreen('menu');
}

function newJourney() {
    if (state === 'over') {
        goHome();
        if (underway) return; // another tab has begun one: ask, do not drop it
    }
    if (underway) signScore(store.get(NAME_KEY)); // the journey left behind
    startJourney(pick);
}

/** Has one button ask to be pressed again, or none. */
function ask(button) {
    asked = button;
    btnNew.textContent = 'New journey here';
    btnEnd.textContent = 'End and keep score';
    if (button === btnNew) button.textContent = 'Press again to drop this journey';
    if (button === btnEnd) button.textContent = 'Press again to drop this scroll';
}

/** Runs what would lose something only at the second press, which a double click is not. */
function giveUp(button, atStake, run, e) {
    if (asked === button ? e.detail > 1 : atStake) {
        ask(button);
        return false;
    }
    ask(null);
    run();
    return true;
}

/** The journey was changed in another tab, or while this page was away: take it from there. */
function catchUp() {
    if (state === 'over') return; // goHome and newJourney will
    const back = state === 'menu' ? screen : 'menu';
    state = 'menu';
    restoreJourney();
    showScreen(back);
}

/** The main button of whichever screen is up. */
function proceed() {
    if (screen === 'cleared') nextScroll();
    else if (screen === 'menu' && underway) resumeJourney();
    else {
        if (screen === 'over') pick = 1;
        newJourney();
    }
}

btnStart.addEventListener('click', proceed);
btnNew.addEventListener('click', (e) => giveUp(btnNew, underway && (score > 0 || isWritten()), newJourney, e));
btnEnd.addEventListener('click', (e) => giveUp(btnEnd, isBegun(), endJourney, e));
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

window.addEventListener('pagehide', keepAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepAll(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) catchUp(); });
window.addEventListener('storage', (e) => { if (e.key === JOURNEY_KEY || e.key === null) catchUp(); });

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

function say(text, kind = '') {
    note = text;
    noteKind = kind;
}

/** Tells a screen reader what was done, the clue, and what is in the chosen cell. */
function describe(said = note) {
    const { r, c } = selection;
    const entry = currentEntry();
    const mark = fixed.has(keyOf(r, c)) ? ', revealed' : wrong.has(keyOf(r, c)) ? ', wrong' : '';
    const where = `Letter ${placeIn(entry) + 1} of ${entry.len}, ${letters[r][c] || 'empty'}${mark}.`;
    byId('live').textContent = `${said && `${said} `}${fullClue(entry)}. ${where}`;
}

/** Makes a move, and shows and tells what came of it. */
function go(run, still = false) {
    ask(null);
    say('');
    const before = wordsDone();
    run();
    if (state !== 'playing') return;
    const done = wordsDone();
    if (!note && done > before) say(`That word is right, ${puzzle.entries.length - done} to go.`, 'good');
    else if (!note && isFull()) say('Every cell is full, but something is not right.', 'bad');
    refresh(still);
    describe();
}

/** Writes a letter. Past the end of the word nothing happens, and what was said stays. */
function write(letter) {
    if (!endStop) go(() => writeLetter(letter));
}

function checkScroll() {
    const count = check();
    if (count === null) say('Nothing is written on the scroll yet.');
    else if (count) say(`${counted(count, 'letter')} ${count === 1 ? 'is' : 'are'} not right.`, 'bad');
    else say('Every letter is right so far.', 'good');
}

function reveal() {
    say(revealLetter() ? 'A letter from the scribe.' : 'This word is right already.');
}

/** Clear and New lose what is written, so they ask first. */
function dropLetters(e, button, atStake, run, what) {
    const again = asked === button;
    go(() => {
        asked = again ? button : null;
        if (!giveUp(button, atStake, run, e)) say(`Press ${button.textContent} again to ${what}.`, 'bad');
    });
}

const TOOLS = {
    'btn-clue-prev': () => go(() => hopEntry(-1)),
    'btn-clue-next': () => go(() => hopEntry(1)),
    'btn-clues': () => showClues(true),
    'btn-clues-close': () => showClues(false),
    'btn-check': () => go(checkScroll),
    'btn-reveal': () => go(reveal),
    'btn-clear': (e) => dropLetters(e, byId('btn-clear'), isBegun(), clearScroll, 'rub out all you wrote'),
    'btn-new-scroll': (e) => dropLetters(e, byId('btn-new-scroll'), isWritten(), newScroll, 'change this scroll for another'),
    'btn-menu': goHome,
};
for (const [id, run] of Object.entries(TOOLS)) byId(id).addEventListener('click', run);

byId('keyboard').addEventListener('click', (e) => {
    const { key } = e.target.dataset;
    if (key === 'back') go(rubOut);
    else if (key) write(key);
});

// After a click the scroll has the focus again, so that Enter does not press the button twice.
play.addEventListener('click', (e) => {
    if (e.detail > 0 && state === 'playing' && !isListing()) canvas.focus({ preventScroll: true });
});

// ---------------------------------------------------------------------------
// Pointer and keyboard
// ---------------------------------------------------------------------------

let press = null; // the pointer that is down: where, the view as it was then, and whether it has dragged

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || e.button !== 0 || !e.isPrimary) return;
    press = { x: e.clientX, y: e.clientY, top: view.top, left: view.left, dragged: false };
    canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
    if (!press || !e.isPrimary) return;
    const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
    if (Math.hypot(dx, dy) > view.cell * 0.5) press.dragged = true;
    if (!press.dragged) return;
    panTo(press.top - Math.round(dy / view.cell), press.left - Math.round(dx / view.cell));
    redraw();
});

canvas.addEventListener('pointerup', (e) => {
    if (!press || !e.isPrimary) return;
    const { dragged } = press;
    press = null;
    if (dragged || state !== 'playing') return;
    const box = canvas.getBoundingClientRect();
    const { r, c } = cellFromPoint(e.clientX - box.left, e.clientY - box.top);
    if (!letterAt(puzzle.grid, r, c)) return;
    if (r === selection.r && c === selection.c) go(turnDirection, true);
    else go(() => select(r, c), true);
});

canvas.addEventListener('pointercancel', () => { press = null; });

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** What a key does on the scroll, or nothing. */
function actionFor(e) {
    const { key } = e;
    if (ARROWS[key]) return () => go(() => move(...ARROWS[key]));
    if (key === 'Backspace' || key === 'Delete') return () => go(rubOut);
    if (e.repeat) return /^[a-z? ]$/i.test(key) || key === 'Enter' ? () => {} : null; // held down: once is enough
    if (/^[a-z]$/i.test(key)) return () => write(key.toUpperCase());
    if (key === '?') return TOOLS['btn-reveal'];
    // On a button these work the button, or go on to the next one.
    if (document.activeElement !== canvas && document.activeElement !== document.body) return null;
    if (key === 'Tab') { // from word to word, and then on to the buttons
        const last = e.shiftKey ? puzzle.entries[0] : puzzle.entries.at(-1);
        return currentEntry() === last ? null : TOOLS[e.shiftKey ? 'btn-clue-prev' : 'btn-clue-next'];
    }
    if (key === ' ') return () => go(turnDirection);
    if (key === 'Enter') return TOOLS['btn-check'];
    return null;
}

document.addEventListener('keydown', (e) => {
    if (state !== 'playing' || e.ctrlKey || e.metaKey || e.altKey) return;
    const listing = isListing();
    if (e.key === 'Escape') {
        if (listing) showClues(false);
        else goHome();
        return;
    }
    const run = listing ? null : actionFor(e);
    if (!run) return;
    e.preventDefault();
    run();
});

// A key still held from play must do nothing to the screen that follows, and the
// card cannot be pressed until it shows (see .late in style.css).
overlay.addEventListener('keydown', (e) => {
    if (!e.repeat) heldOver = false;
    const presses = e.key === 'Enter' || e.key === ' ';
    const hidden = getComputedStyle(overlay).pointerEvents === 'none';
    if ((e.repeat && (heldOver || presses)) || (presses && hidden)) e.preventDefault();
});

// ---------------------------------------------------------------------------

loadScroll(1);
restoreJourney();
showScreen('menu');
