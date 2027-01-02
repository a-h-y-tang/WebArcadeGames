// 2048: drawing the game, the cards over it, and input.

const $ = (id) => document.getElementById(id);

const KEYS = {
    arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
};

// Which card is up: 'menu', 'help', 'scores', 'goal' or 'end'. 'play' is none.
let currentView = 'menu';
let picked = 0;        // the board chosen on the menu
let signedRank = null; // where the finished game came in the list, once signed

const onTouch = () => Boolean(window.TouchControls && TouchControls.enabled);
const undosLeft = () => (game.undos === 1 ? '1 undo left.' : `${game.undos} undos left.`);
const say = (text) => { $('live').textContent = text; };

// --- The board ---

function element(tag, className, text = '') {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
}

function place(el, at, cols) {
    el.style.setProperty('--x', at % cols);
    el.style.setProperty('--y', Math.floor(at / cols));
    return el;
}

function tileElement(value, at, cols) {
    const tile = place(element('div', 'tile'), at, cols);
    const face = element('span', '', value);
    face.dataset.value = Math.min(value, 65536);
    face.style.setProperty('--digits', Math.max(2, String(value).length));
    tile.append(face);
    tile.dataset.at = at;
    return tile;
}

/**
 * Draws every tile where it now is, then moves each one there from where it
 * was. `steps` come from slide(), and `added` are the new tiles.
 */
function drawBoard({ steps = [], added = [] } = {}) {
    const { board, name } = BOARDS[game.index];
    const { cols, rows } = board;
    const el = $('board');
    const moving = pace.slide > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const slideFrom = (tile, from, to) => {
        const dx = (from % cols) - (to % cols);
        const dy = Math.floor(from / cols) - Math.floor(to / cols);
        return tile.animate([{ transform: `translate(${dx * 100}%, ${dy * 100}%)` }, { transform: 'none' }],
            { duration: pace.slide, easing: 'ease-out' });
    };
    const popIn = (tile, from) => tile.firstChild.animate(
        [{ transform: `scale(${from})`, opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.6 }, { transform: 'none' }],
        { duration: pace.slide * 1.2, delay: pace.slide, fill: 'backwards' });

    el.style.setProperty('--cols', cols);
    el.style.setProperty('--rows', rows);
    const places = game.cells.map((_, at) => place(element('div', board.open.includes(at) ? 'place' : 'stone'), at, cols));
    const tiles = new Map();
    game.cells.forEach((value, at) => { if (value) tiles.set(at, tileElement(value, at, cols)); });
    el.replaceChildren(...places, ...tiles.values());
    el.setAttribute('aria-label', describeBoard(name, board));
    if (!moving) return;

    const joins = new Set(steps.filter((s) => s.joined).map((s) => s.to));
    for (const { from, to, value } of steps) {
        if (joins.has(to)) {
            // Both halves slide in under the joined tile and then go.
            const half = tileElement(value, to, cols);
            half.classList.replace('tile', 'half');
            el.insertBefore(half, tiles.values().next().value);
            slideFrom(half, from, to).onfinish = () => half.remove();
        } else if (from !== to) {
            slideFrom(tiles.get(to), from, to);
        }
    }
    joins.forEach((at) => popIn(tiles.get(at), 0.9));
    added.forEach(({ at }) => popIn(tiles.get(at), 0.2));
}

function describeBoard(name, board) {
    const words = game.cells.map((v, at) => v || (board.open.includes(at) ? 'empty' : 'stone'));
    const rows = Array.from({ length: board.rows }, (_, r) => `Row ${r + 1}: ${words.slice(r * board.cols, (r + 1) * board.cols).join(', ')}.`);
    return `${name} board. ${rows.join(' ')}`;
}

function drawHud() {
    const { id, name, goal } = BOARDS[game.index];
    const [top] = loadScores(id);
    $('board-name').textContent = name;
    $('goal').textContent = goal;
    $('score').textContent = game.score;
    $('best').textContent = Math.max(game.score, top ? top.score : 0);
    $('btn-undo').textContent = `Undo (${game.undos})`;
    $('btn-undo').disabled = !game.past.length;
}

function announceTurn(dir, added) {
    const { cols } = BOARDS[game.index].board;
    say(`${dir}. New ${added.value} in row ${Math.floor(added.at / cols) + 1}, column ${(added.at % cols) + 1}. Score ${game.score}.`);
}

// --- The cards ---

const show = (id, on) => { $(id).hidden = !on; };

function showView(view) {
    currentView = view;
    show('overlay', view !== 'play');
    $('wrap').inert = view !== 'play';
    if (view === 'play') return;

    const picking = view === 'menu' || view === 'scores';
    const signing = view === 'end' && signedRank === null && rankOf(BOARDS[game.index].id, game.score) >= 0;
    show('picker', picking);
    show('name-form', signing);
    show('scores', false);
    show('btn-onward', false);
    show('btn-back', false);
    show('btn-scores', view === 'menu');
    show('btn-help', view === 'menu');
    show('btn-home', view !== 'menu');
    $('btn-main').disabled = false;
    CARDS[view]();

    $('overlay').scrollTop = 0;
    if (signing) $('name-input').value = store.get(NAME_KEY) || '';
    // On a phone, focusing the box would bring the keyboard up over the result.
    if (signing && !onTouch()) $('name-input').select();
    else $('btn-main').focus();
}

function setCard(title, text, main) {
    $('overlay-title').textContent = title;
    $('overlay-text').textContent = text;
    $('btn-main').textContent = main;
}

const CARDS = {
    menu() {
        setCard('2048', 'Slide the tiles. Equal tiles join. Reach the goal, then go as far as you can.', 'Play');
        drawPicker();
    },
    help() {
        setCard('How to play',
            `${onTouch() ? 'Swipe' : 'Use the arrow keys or WASD'} to slide every tile at once. When two equal tiles meet, they join into one worth double, and you score its value. `
            + 'A new tile arrives after each turn. Tiles stop at stones. '
            + 'Reaching the goal opens the next board, and you can play on until no move is left. You have three undos in each game.',
            'Back');
    },
    scores() {
        setCard('High scores', '', 'Back');
        drawPicker();
    },
    goal() {
        const next = BOARDS[game.index + 1];
        const { goal } = BOARDS[game.index];
        setCard(`You made ${goal}!`,
            next ? `Play on for a higher score, or try the next board, ${next.name}. This game will be kept for you.`
                : 'That was the last of the twelve boards. Well done! Play on for a higher score.',
            'Keep going');
        show('btn-onward', Boolean(next));
    },
    end() {
        const stuck = isStuck();
        const signed = signedRank !== null;
        const { id, name } = BOARDS[game.index];
        const title = stuck ? 'No moves left' : 'End this game?';
        setCard(signed ? 'Score saved' : title, `${name}: ${game.score} points, highest tile ${highestTile()}.`, 'New game');
        if (signed) drawScores(id, signedRank);
        show('btn-back', !signed && (!stuck || game.past.length > 0));
        $('btn-back').textContent = stuck ? `Undo last move (${game.undos})` : 'Keep playing';
    },
};

/** Opens the card for a game that is over, or is about to be given up. */
function showEnd() {
    signedRank = null;
    showView('end');
}

/** The chosen board, on the menu and above the high scores. */
function drawPicker() {
    const { id, name, goal, shape } = BOARDS[picked];
    const locked = picked >= loadReached();
    const [top] = loadScores(id);
    $('pick-name').textContent = name;
    $('pick-shape').style.setProperty('--cols', shape[0].length);
    $('pick-shape').replaceChildren(...[...shape.join('')].map((c) => element('i', c === '.' ? '' : 'gap')));
    const best = top ? ` · Best ${top.score}` : '';
    $('pick-goal').textContent = `Board ${picked + 1} of ${BOARDS.length} · Goal ${goal}${best}`;
    if (currentView === 'scores') {
        drawScores(id);
        $('overlay-text').textContent = top ? '' : 'No scores yet on this board.';
        return;
    }
    $('btn-main').disabled = locked;
    $('btn-main').textContent = loadGame(picked) ? 'Continue' : 'Play';
    if (locked) {
        const before = BOARDS[picked - 1];
        $('pick-goal').textContent = `Locked. Make ${before.goal} on ${before.name} to open it.`;
    }
}

function pick(step) {
    picked = (picked + step + BOARDS.length) % BOARDS.length;
    drawPicker();
}

function drawScores(id, mine = -1) {
    const list = loadScores(id);
    show('scores', list.length > 0);
    $('scores').tBodies[0].replaceChildren(...list.map(({ name, score, tile }, i) => {
        const row = element('tr', i === mine ? 'mine' : '');
        row.append(...[i + 1, name, score, tile || '–'].map((text) => element('td', '', text)));
        return row;
    }));
}

function openMenu() {
    clearResult();
    if (game) picked = game.index;
    showView('menu');
}

/** Leaving the end card without pressing Save still keeps a top five score. */
function leaveEnd() {
    if (!$('name-form').hidden) sign($('name-input').value);
    else if (signedRank === null) forgetGame(game.index);
}

// --- Input ---

const MAIN = {
    menu: () => playBoard(picked),
    help: () => showView('menu'),
    scores: () => showView('menu'),
    goal: keepGoing,
    end() {
        leaveEnd();
        newGame(game.index);
    },
};

$('btn-main').addEventListener('click', () => MAIN[currentView]());
$('btn-onward').addEventListener('click', () => playBoard(game.index + 1));
$('btn-back').addEventListener('click', () => (isStuck() ? undo() : showView('play')));
$('btn-scores').addEventListener('click', () => showView('scores'));
$('btn-help').addEventListener('click', () => showView('help'));
$('btn-home').addEventListener('click', openMenu);
$('btn-prev').addEventListener('click', () => pick(-1));
$('btn-next').addEventListener('click', () => pick(1));
$('btn-undo').addEventListener('click', undo);
$('btn-new').addEventListener('click', askNewGame);
$('btn-menu').addEventListener('click', openMenu);

$('name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    signedRank = sign($('name-input').value);
    showView('end');
});

function playKey(key) {
    if (KEYS[key]) turn(KEYS[key]);
    else if (key === 'u') undo();
    else if (key === 'n') askNewGame();
    else if (key === 'm' || key === 'escape') openMenu();
    else return false;
    return true;
}

function cardKey(key) {
    const picking = currentView === 'menu' || currentView === 'scores';
    if (picking && key === 'arrowleft') pick(-1);
    else if (picking && key === 'arrowright') pick(1);
    else if (key === 'escape' && currentView !== 'menu') openMenu();
    else return false;
    return true;
}

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = (e.key || '').toLowerCase(); // autofill sends a press with no key
    // A key held since before the card opened must not press its buttons or type a name.
    if (currentView !== 'play' && e.repeat && (key === 'enter' || key.length === 1)) {
        e.preventDefault();
        return;
    }
    if (currentView === 'play' ? playKey(key) : cardKey(key)) e.preventDefault();
});

// Another tab may have played on with this game, or signed it. What is here is then out of date.
window.addEventListener('storage', () => {
    if (currentView === 'menu') drawPicker();
    if (!['play', 'goal', 'end'].includes(currentView) || signedRank !== null) return;
    if (JSON.stringify(loadGame(game.index)) !== JSON.stringify(game)) openMenu();
});

importOldBest();
picked = loadBoard();
showView('menu');
