// Living Water: the page. Shows `game` from game.js and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

const SHAPES = {
    h: 'straight across', v: 'straight up and down', cross: 'cross',
    ne: 'bend, top to right', es: 'bend, right to bottom', sw: 'bend, bottom to left', wn: 'bend, left to top',
};
const SPILL_TIME = 900;  // how long the end of the water is on show before the card
const SETTLE_TIME = 600; // how long a card that comes by itself takes no answer
const MAX_FRAME = 100;   // a slow frame counts for no more than this

let screen = 'menu';   // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = loadReached() - 1;
let asking = false;    // has New game been pressed once with a game in hand?
let cursor = { row: 0, col: 0 };
let lastFrame = 0;
let ending = 0;        // milliseconds the board has been still at the end of a place
let settling = 0;      // the timer behind SETTLE_TIME
let best = 0;          // the best score kept, read when the board is opened
let myRow = -1;        // the row of the score just added

const inHand = () => game.phase !== 'idle' && game.phase !== 'over';
const placeTitle = (n) => `${n + 1}. ${PLACES[n].name}`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const isTouch = () => document.documentElement.classList.contains('tc-touch');

function setText(selector, text) {
    const el = $(selector);
    if (el.textContent !== String(text)) el.textContent = text;
}

function say(text) { $('#live').textContent = text; }

// ---------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------

function news() {
    if (game.phase === 'laying') return `Water comes in ${Math.ceil(game.wait / 1000)} s`;
    if (game.phase === 'flowing') {
        const left = game.target - game.filled;
        return left > 0 ? `${count(left, 'more pipe')} to fill` : `Enough! Each pipe more is worth ${EXTRA_POINTS}`;
    }
    if (game.phase === 'spilled' || (game.phase === 'over' && !game.won)) return 'The water has spilled';
    return '';
}

function render() {
    setText('#score', game.score);
    setText('#place', `${game.place + 1}/${PLACES.length}`);
    setText('#pipes', `${game.filled}/${game.target}`);
    setText('#best', Math.max(game.score, best));
    setText('#place-name', placeTitle(game.place));
    setText('#message', news());
    setText('#btn-flow', game.phase === 'flowing' ? 'Hurry the water' : 'Release the water');
    $('#btn-flow').setAttribute('aria-disabled', !canLay() || game.fast);
    $('#pots').setAttribute('aria-label', `${game.pots} of ${MAX_POTS}`);
    [...$('#pots').children].forEach((pot, i) => pot.classList.toggle('full', i < game.pots));
    $('#queue').setAttribute('aria-label', game.queue.map((type) => SHAPES[type]).join('; '));
    drawBoard($('#canvas'), isTouch() ? null : cursor); // a finger has no use for the frame
    drawQueue($('#queue'));
}

function describe({ row, col }) {
    const key = `${row},${col}`;
    const pipe = game.grid[row][col];
    const what = pipe ? `${SHAPES[pipe.type]}${pipe.wet ? ', with water' : ''}`
        : game.stones.has(key) ? 'stone'
            : isFree(row, col) ? (game.palms.has(key) ? 'palm tree' : 'empty') : 'the rock';
    return `Row ${row + 1}, column ${col + 1}, ${what}`;
}

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

function frame(now) {
    requestAnimationFrame(frame);
    const ms = Math.min(now - lastFrame, MAX_FRAME);
    lastFrame = now;
    if (screen !== 'play') return;
    if (canLay()) {
        const before = game.phase;
        const short = game.filled < game.target;
        advance(ms);
        if (before === 'laying' && game.phase === 'flowing') say(`The water is running. ${news()}`);
        else if (short && game.phase === 'flowing' && game.filled >= game.target) say(news());
    } else {
        ending += ms;
        if (ending >= SPILL_TIME) return showEnd();
    }
    render();
}

function play() {
    screen = 'play';
    asking = false;
    ending = 0;
    best = loadScores()[0]?.score || 0;
    document.activeElement?.blur(); // at once, or a quick Space would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
    render();
}

/** Brings the frame to the first square the water will reach, and says where we are. */
function arrive() {
    const { row, col, dir } = game.source;
    cursor = neighbour(row, col, dir);
    play();
    say(`${placeTitle(game.place)}. Fill ${count(game.target, 'pipe')}. Next: ${SHAPES[game.queue[0]]}`);
}

function startGame(place) {
    newGame(place);
    arrive();
}

/** The Continue button: back to a paused board, or on from the end of a place. */
function carryOn() {
    if (canLay()) return play();
    goOn();
    arrive();
}

function lay(row, col) {
    if (screen !== 'play') return;
    cursor = { row, col };
    const type = game.queue[0];
    if (layAt(row, col)) say(`Laid ${SHAPES[type]}. Next: ${SHAPES[game.queue[0]]}`);
    else if (canLay()) say(`No pipe can lie here. ${describe(cursor)}`);
    render();
}

function moveCursor(down, right) {
    cursor = {
        row: Math.min(Math.max(cursor.row + down, 0), ROWS - 1),
        col: Math.min(Math.max(cursor.col + right, 0), COLS - 1),
    };
    say(describe(cursor));
    render();
}

function letWaterRun() {
    if (screen !== 'play') return;
    release();
    render();
}

// ---------------------------------------------------------------------
// Menu, high scores and results, all in one card
// ---------------------------------------------------------------------

/**
 * `sudden` is for cards that come by themselves: a click or key meant for the
 * board would otherwise dismiss them unread.
 */
function showCard(name, { title, verse = '', score = '', sub = '', go = 'Continue', form = false, table = false, sudden = false }) {
    screen = name;
    const menu = name === 'menu';
    $('#overlay').hidden = false;
    $('#game').inert = true;
    $('#overlay-title').textContent = title;
    $('#overlay-verse').textContent = verse;
    $('#overlay-score').textContent = score;
    $('#overlay-sub').textContent = sub;
    $('#name-form').hidden = !form;
    $('#scores').hidden = !table;
    $('#picker').hidden = !menu || loadReached() < 2;
    $('#btn-continue').hidden = !inHand() || name === 'scores';
    $('#btn-continue').textContent = go;
    $('#btn-start').hidden = name === 'scores' || (name === 'result' && inHand());
    $('#btn-start').textContent = inHand() ? 'New game' : name === 'result' ? 'Play again' : 'Start game';
    $('#btn-scores').hidden = !menu;
    $('#btn-home').hidden = menu;
    if (table) renderScores();

    clearTimeout(settling);
    settling = sudden ? setTimeout(settle, SETTLE_TIME) : 0;
    $('#overlay').classList.toggle('settling', sudden);

    const main = [$('#btn-continue'), $('#btn-start'), $('#btn-home')].find((b) => !b.hidden);
    for (const b of document.querySelectorAll('.actions button')) b.classList.toggle('primary', b === main);
    (form ? $('#name-input') : main).focus();
    $('#overlay').scrollTop = 0;
}

function settle() {
    settling = 0;
    $('#overlay').classList.remove('settling');
}

function renderPicker() {
    $('#pick-name').textContent = placeTitle(picked);
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === loadReached() - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.place;
    renderPicker();
    showCard('menu', {
        title: 'Living Water',
        verse: '“Thou shalt smite the rock, and there shall come water out of it, that the people may drink.” Exodus 17:6',
        sub: 'Lay the pipes as they come, to lead the water from the rock. Fill enough of them before it spills. A spill costs a waterpot, and with the third the game ends.',
    });
    render();
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = document.createElement('tr');
        if (i === myRow) tr.className = 'mine';
        tr.append(...[i + 1, s.name, s.score, s.place].map((value) => {
            const td = document.createElement('td');
            td.textContent = value;
            return td;
        }));
        return tr;
    }));
}

function showScores() {
    const any = loadScores().length > 0;
    myRow = -1;
    showCard('scores', { title: 'High scores', sub: any ? '' : 'No scores yet.', table: any });
}

/** The card at the end of a place, or of the game. */
function showEnd() {
    render();
    const { name, verse, ref } = PLACES[game.place];
    if (game.phase === 'cleared') {
        const next = PLACES[game.place + 1];
        const hasPalms = (place) => place.map.join('').includes('p');
        const palmNews = hasPalms(next) && !hasPalms(PLACES[game.place]) ? ` Each palm tree watered is worth ${PALM_POINTS}.` : '';
        showCard('result', {
            title: `Water at ${name}`,
            verse: `“${verse}” ${ref}`,
            score: `+${game.gained} points`,
            sub: `${count(game.filled, 'pipe')} filled. Next is ${next.name}, with ${next.target} to fill.${palmNews}`,
            go: 'Next place',
            sudden: true,
        });
    } else if (game.phase === 'spilled') {
        showCard('result', {
            title: 'The water spilled',
            sub: `${game.filled} of ${game.target} pipes were filled. You have ${count(game.pots, 'waterpot')} left.`,
            go: 'Try again',
            sudden: true,
        });
    } else showResult(true);
}

function showResult(sudden) {
    const { won, score, place } = game;
    myRow = -1;
    const top = rankOf(score) >= 0;
    $('#name-input').value = store.get(NAME_KEY) || '';
    picked = won ? 0 : place;
    showCard('result', {
        title: won ? 'All twelve places!' : 'The last waterpot is gone',
        verse: won ? '“And whosoever will, let him take the water of life freely.” Revelation 22:17' : '',
        score: `${score} points`,
        sub: won ? '' : `You came to ${placeTitle(place)}.`,
        form: top,
        table: !top && loadScores().length > 0,
        sudden,
    });
}

/** Puts a finished game's score in the list, if it belongs there, and closes the game. */
function settleScore() {
    if (game.phase !== 'over') return;
    if (rankOf(game.score) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        myRow = addScore(name, game.score, game.place + 1);
    }
    closeGame();
}

function saveName(e) {
    e.preventDefault();
    if (settling || game.phase !== 'over') return;
    const title = $('#overlay-title').textContent;
    const score = $('#overlay-score').textContent;
    settleScore();
    showCard('result', { title, score, table: true });
}

function pressStart() {
    if (inHand() && !asking) {
        asking = true;
        $('#overlay-sub').textContent = `This ends the game in hand, with its ${game.score} points. ${isTouch() ? 'Tap' : 'Press'} New game again if you are sure.`;
        return;
    }
    settleScore();
    startGame(picked);
}

function pick(step) {
    const next = picked + step;
    if (next < 0 || next >= loadReached()) return;
    picked = next;
    renderPicker();
}

/** To the menu, from anywhere. */
function goHome() {
    if (screen === 'play' && game.phase === 'over') return showResult(true); // not past the name box
    settleScore();
    showMenu();
}

// ---------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------

const MOVES = {
    arrowup: [-1, 0], w: [-1, 0], arrowdown: [1, 0], s: [1, 0],
    arrowleft: [0, -1], a: [0, -1], arrowright: [0, 1], d: [0, 1],
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (settling && e.key !== 'Tab') return e.preventDefault(); // meant for the board, not for the card
    const key = e.key.toLowerCase();
    const go = key === 'enter' || key === ' ';
    if (go && e.repeat) return e.preventDefault(); // a held key counts once
    if (key === 'escape') {
        if (screen === 'menu' && inHand()) carryOn();
        else if (screen !== 'menu') goHome();
        return;
    }
    if (e.target.closest('input') || (go && e.target.closest('button'))) return; // they answer for themselves
    if (screen !== 'play') {
        if (go) {
            e.preventDefault();
            $('.actions .primary').click();
        }
        return;
    }
    if (MOVES[key]) moveCursor(...MOVES[key]);
    else if (go) lay(cursor.row, cursor.col);
    else if (key === 'f') { if (!e.repeat) letWaterRun(); }
    else if (key === 'r') goHome();
    else return;
    e.preventDefault();
});

function squareAt(e) {
    const box = $('#canvas').getBoundingClientRect();
    return {
        row: Math.min(Math.max(Math.floor(((e.clientY - box.top) / box.height) * ROWS), 0), ROWS - 1),
        col: Math.min(Math.max(Math.floor(((e.clientX - box.left) / box.width) * COLS), 0), COLS - 1),
    };
}

// The finger going down, not the click: a browser sends none for a tap that
// slides a little, or for the second of two thumbs.
$('#canvas').addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const { row, col } = squareAt(e);
    lay(row, col);
});
$('#canvas').addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && screen === 'play') cursor = squareAt(e);
});
// A clicked button must not take the focus, or the next Space would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

$('#btn-flow').addEventListener('click', letWaterRun);
$('#btn-menu').addEventListener('click', goHome);
$('#btn-continue').addEventListener('click', carryOn);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);

// The water waits while nobody is looking.
const lookAway = () => { if (screen === 'play' && canLay()) showMenu(); };
window.addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });
window.addEventListener('resize', render);

restoreGame();
if (game.phase === 'over') {
    render();
    showResult(false);
} else showMenu();
requestAnimationFrame(frame);
