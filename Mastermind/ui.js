// Hard Questions: the page. Shows `game` from game.js and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

const SETTLE = 500; // ms before the verse can be left, so a hurried second press does not skip it

let screen = 'menu';   // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = 0;        // the question chosen in the menu
let asking = false;    // has New game been pressed once with a game in hand?
let settling = 0;      // the timer that lets the verse be left
let place = -1;        // the row of the scores just added

const inHand = () => game.phase === 'ask' || game.phase === 'told';
const questionTitle = (n) => `${n + 1}. ${QUESTIONS[n].name}`;
const isTouch = () => document.documentElement.classList.contains('tc-touch');
const describe = (q) => `${q.places} places, ${q.stones} stones, ${q.repeats ? 'any stone may come again' : 'no stone comes twice'}`;
const stoneName = (s) => (s === null ? 'empty' : `${STONES[s].colour} ${STONES[s].name}`);

function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

// ---------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------

/** A cut stone: the outline, a facet for each edge lit from the top left, and the flat face. */
function drawStone(stone) {
    const { points, fill } = STONES[stone];
    const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
    const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
    const face = points.map(([x, y]) => [cx + (x - cx) * 0.55, cy + (y - cy) * 0.55]);
    const list = (ps) => ps.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ');
    const facets = points.map((p, i) => {
        const j = (i + 1) % points.length;
        const light = ((cx - (p[0] + points[j][0]) / 2) + (cy - (p[1] + points[j][1]) / 2)) / 26;
        return `<polygon points="${list([p, points[j], face[j], face[i]])}" fill="${light > 0 ? '#fff' : '#000'}" opacity="${Math.min(0.4, Math.abs(light) * 0.45).toFixed(2)}"/>`;
    }).join('');
    const el = make('span', 'stone');
    el.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="${list(points)}" fill="${fill}"/>${facets}`
        + `<polygon points="${list(points)}" class="edge"/></svg>`;
    return el;
}

/** Puts a stone, or `empty`, in a holder, and leaves it alone if it is already there. */
function setStone(holder, stone, empty = '') {
    const want = stone === null ? empty : String(stone);
    if (holder.dataset.holds === want) return;
    holder.dataset.holds = want;
    holder.replaceChildren(stone === null ? empty : drawStone(stone));
}

let laid = -1; // the question whose board is on the page

/** Builds the places, rows and palette of a question. */
function layBoard() {
    if (laid === game.question) return;
    laid = game.question;
    const { places, stones, guesses } = rules();
    $('#game').style.setProperty('--places', places);
    $('#game').style.setProperty('--stones', stones);
    $('#game').style.setProperty('--rows', guesses);
    $('#hidden').replaceChildren(make('span'), ...Array.from({ length: places }, () => make('span', 'lid')), make('span', 'label', 'hidden'));
    $('#rows').replaceChildren(...Array.from({ length: guesses }, (_, r) => {
        const row = make('div', 'row');
        row.setAttribute('role', 'group');
        row.append(make('span', 'number', r + 1), ...Array.from({ length: places }, (__, i) => {
            const button = make('button', 'place');
            button.type = 'button';
            button.dataset.place = i;
            return button;
        }), make('span', 'marks'));
        return row;
    }));
    $('#palette').replaceChildren(...STONES.slice(0, stones).map((s, i) => {
        const button = make('button', 'pick');
        button.type = 'button';
        button.dataset.stone = i;
        button.title = s.name;
        button.setAttribute('aria-label', stoneName(i));
        button.append(drawStone(i), make('span', 'key', i + 1));
        return button;
    }));
    $('#last-key').textContent = stones;
}

const spellMarks = (g) => `${g.inPlace} in place, ${g.elsewhere} elsewhere`;

function renderRows() {
    [...$('#rows').children].forEach((row, r) => {
        const done = game.guesses[r];
        const now = game.phase === 'ask' && r === game.guesses.length;
        const stones = done ? done.row : now ? game.row : new Array(rules().places).fill(null);
        row.classList.toggle('now', now);
        row.classList.toggle('done', !!done);
        row.setAttribute('aria-label', `Guess ${r + 1}: ${done ? `${done.row.map(stoneName).join(', ')}. ${spellMarks(done)}` : now ? 'being laid' : 'empty'}`);
        row.querySelectorAll('.place').forEach((button, i) => {
            setStone(button, stones[i]);
            button.disabled = !now;
            button.classList.toggle('at', now && game.at === i);
            button.setAttribute('aria-label', `Place ${i + 1}, ${stoneName(stones[i])}`);
            if (now && game.at === i) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
        });
        const marks = row.querySelector('.marks');
        const count = done ? done.inPlace + done.elsewhere : 0;
        if (marks.childElementCount !== (done ? rules().places : 0)) {
            marks.replaceChildren(...(done ? done.row.map((_, i) => make('i', `mark ${i < done.inPlace ? 'in' : i < count ? 'else' : ''}`)) : []));
        }
    });
}

function renderHidden() {
    const shown = Array.from({ length: rules().places }, (_, i) => (
        game.phase === 'told' || (game.phase === 'ask' && game.hint === i) ? game.code[i] : null));
    $('#hidden').querySelectorAll('.lid').forEach((lid, i) => {
        setStone(lid, shown[i], '?');
        lid.classList.toggle('open', shown[i] !== null);
    });
    $('#hidden').setAttribute('aria-label', `Hidden row: ${shown.map((s) => (s === null ? 'not known' : stoneName(s))).join(', ')}`);
}

function renderHud() {
    $('#score').textContent = game.score;
    $('#question').textContent = `${game.question + 1}/${QUESTIONS.length}`;
    $('#left').textContent = inHand() ? guessesLeft() : 0;
    $('#best').textContent = Math.max(game.score, loadScores()[0]?.score || 0);
    $('#chances').setAttribute('aria-label', `${game.chances} of ${MAX_CHANCES}`);
    [...$('#chances').children].forEach((pip, i) => pip.classList.toggle('lit', i < game.chances));
}

function renderTold() {
    const { verse, ref } = rules();
    const { points, bonus } = game.gained;
    const tries = game.guesses.length;
    $('#told-title').textContent = !isFound() ? 'Not found this time' : tries === 1 ? 'Found at the first guess!' : `Found in ${tries} guesses`;
    $('#told-verse').replaceChildren(verse, make('cite', '', ` ${ref}`));
    const news = [isFound() ? `+${points} points` : 'The row is shown above, and a chance is gone'];
    if (bonus) news.push(`+${bonus} for your chances`);
    $('#told-points').textContent = news.join(' · ');
    $('#btn-next').textContent = isLast() ? 'See your score' : isFound() ? 'Next question' : 'Try again';
}

function render() {
    const told = game.phase === 'told';
    layBoard();
    $('#question-name').textContent = questionTitle(game.question);
    $('#rule').textContent = describe(rules());
    renderRows();
    renderHidden();
    renderHud();
    $('#btn-hint').disabled = game.hint !== null;
    $('#asking').hidden = told;
    $('#told').hidden = !told;
    if (told) renderTold();
}

function say(text) { $('#live').textContent = text; }

function tell(text) {
    $('#message').textContent = text;
    say(text);
}

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

/** Holds the way on shut for a moment after a question ends. */
function settle() {
    clearTimeout(settling);
    $('#btn-next').disabled = true;
    settling = setTimeout(() => { $('#btn-next').disabled = false; }, SETTLE);
}

function play() {
    screen = 'play';
    asking = false;
    document.activeElement?.blur(); // at once, or a quick Enter would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
    $('#message').textContent = '';
    if (game.phase === 'told') settle();
    render();
}

/** Starts at a question (from 0). `code` sets its hidden row, for tests. */
function startGame(question, code) {
    newGame(question, code);
    play();
    announce();
}

const announce = () => say(`Question ${questionTitle(game.question)}. ${describe(rules())}. ${guessesLeft()} guesses.`);

function submit() {
    const result = submitRow();
    if (result.reason === 'short') return tell(`Fill all ${rules().places} places first`);
    if (result.reason === 'again') return tell('You have already asked that');
    if (!result.ok) return;
    if (game.phase === 'told') settle();
    render();
    if (game.phase === 'told') {
        say(`${$('#told-title').textContent}. The row was ${game.code.map(stoneName).join(', ')}. ${$('#told-verse').textContent}. ${$('#told-points').textContent}`);
    } else {
        say(`${spellMarks(game.guesses[game.guesses.length - 1])}. ${guessesLeft()} guesses left.`);
    }
}

function moveAt(step) {
    const { places } = rules();
    choosePlace(game.at === null ? (step > 0 ? 0 : places - 1) : (game.at + step + places) % places);
}

/** One move, from the keyboard or the screen. False if the key means nothing here. */
function press(key) {
    if (screen !== 'play' || game.phase !== 'ask') return false;
    const moves = {
        Enter: submit,
        Backspace: takeStone,
        Delete: clearRow,
        ArrowLeft: () => moveAt(-1),
        ArrowRight: () => moveAt(1),
        h: hint,
    };
    const move = /^[1-9]$/.test(key) ? () => layStone(Number(key) - 1) : moves[key.length === 1 ? key.toLowerCase() : key];
    if (!move) return false;
    $('#message').textContent = '';
    move();
    if (game.phase === 'ask') renderRows();
    return true;
}

function hint() {
    if (!takeHint()) return;
    render();
    tell(`Place ${game.hint + 1} is the ${stoneName(game.code[game.hint])}`);
}

function goOn() {
    if (game.phase !== 'told' || $('#btn-next').disabled) return;
    next();
    if (game.phase === 'over') return showResult();
    render();
    announce();
}

// ---------------------------------------------------------------------
// Menu, high scores and result, all in one card
// ---------------------------------------------------------------------

function showCard(name, { title, verse = '', score = '', sub = '', form = false, table = false }) {
    screen = name;
    const menu = name === 'menu';
    $('#overlay').hidden = false;
    $('#game').inert = true;
    $('#overlay-title').textContent = title;
    $('#overlay-verse').textContent = verse;
    $('#overlay-score').textContent = score;
    $('#overlay-sub').textContent = sub;
    $('#signs').hidden = !menu;
    $('#name-form').hidden = !form;
    $('#scores').hidden = !table;
    $('#picker').hidden = !menu;
    $('#btn-continue').hidden = !(menu && inHand());
    $('#btn-start').hidden = name === 'scores';
    $('#btn-start').textContent = inHand() ? 'New game' : name === 'result' ? 'Play again' : 'Start game';
    $('#btn-scores').hidden = !menu;
    $('#btn-home').hidden = menu;
    if (table) renderScores();

    const main = [$('#btn-continue'), $('#btn-start'), $('#btn-home')].find((b) => !b.hidden);
    for (const b of document.querySelectorAll('.actions button')) b.classList.toggle('primary', b === main);
    (form ? $('#name-input') : main).focus();
    $('#overlay').scrollTop = 0;
}

function renderPicker() {
    $('#pick-name').textContent = questionTitle(picked);
    $('#pick-rule').textContent = `${describe(QUESTIONS[picked])}, ${QUESTIONS[picked].guesses} guesses`;
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === QUESTIONS.length - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.question;
    renderPicker();
    showCard('menu', {
        title: 'Hard Questions',
        verse: '“She came to prove him with hard questions.” 1 Kings 10:1',
        sub: 'A row of precious stones is hidden. Lay a row of your own, and learn how near it comes. Twelve questions, harder as you go. You may miss two of them, but not three.',
    });
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = make('tr', i === place ? 'mine' : '');
        tr.append(...[i + 1, s.name, s.score, s.question].map((v) => make('td', '', v)));
        return tr;
    }));
}

function showScores() {
    const any = loadScores().length > 0;
    place = -1;
    showCard('scores', { title: 'High scores', sub: any ? '' : 'No scores yet. Yours could be the first.', table: any });
}

function showResult() {
    const { won, score, question } = game;
    place = -1;
    const top = rankOf(score) >= 0;
    $('#name-input').value = store.get(NAME_KEY) || '';
    showCard('result', {
        title: won ? 'There is no hard question left' : 'Your chances are gone',
        verse: won ? '“It is the glory of God to conceal a thing: but the honour of kings is to search out a matter.” Proverbs 25:2'
            : '“For the LORD giveth wisdom.” Proverbs 2:6',
        score: `${score} points`,
        sub: won ? '' : `You came to question ${questionTitle(question)}.`,
        form: top,
        table: !top && loadScores().length > 0,
    });
    picked = won ? 0 : question;
}

/** Puts a finished game's score in the list, if it belongs there, and closes the game. */
function settleScore() {
    if (game.phase !== 'over') return;
    if (rankOf(game.score) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        place = addScore(name, game.score, game.question + 1);
    }
    closeGame();
}

function saveName(e) {
    e.preventDefault();
    if (game.phase !== 'over') return;
    const score = $('#overlay-score').textContent;
    const title = $('#overlay-title').textContent;
    settleScore();
    showCard('result', { title, score, table: true });
}

function pressStart() {
    if (inHand() && !asking) {
        asking = true;
        $('#overlay-sub').textContent = `This ends the game in hand, and its ${game.score} points are lost. ${isTouch() ? 'Tap' : 'Press'} New game again if you are sure.`;
        return;
    }
    settleScore();
    startGame(picked);
}

function pick(step) {
    const to = picked + step;
    if (to < 0 || to >= QUESTIONS.length) return;
    picked = to;
    renderPicker();
}

/** To the menu, from anywhere; by way of the result if the game is finished. */
function goHome() {
    if (game.phase === 'told' && isLast()) {
        next();
        return showResult();
    }
    settleScore();
    showMenu();
}

// ---------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key === 'Escape') {
        if (screen === 'menu' && inHand()) play();
        else if (screen !== 'menu') goHome();
        return;
    }
    const go = e.key === 'Enter' || e.key === ' ';
    if (go && e.repeat) return e.preventDefault(); // a held key counts once
    if (e.target.closest('input') || (go && e.target.closest('button'))) return; // they answer for themselves
    if (screen !== 'play') {
        if (!go) return;
        document.querySelector('.actions .primary').click();
    } else if (game.phase === 'told') {
        if (!go) return;
        goOn();
    } else if (!press(e.key)) {
        return;
    }
    e.preventDefault();
});

/** Calls `act` with the button of `holder` that a finger went down on, or that was clicked by other means. */
function onButton(holder, act) {
    const find = (e) => e.target.closest('button:not(:disabled)');
    // On the way down, because a browser sends no click for the second of two thumbs.
    holder.addEventListener('pointerdown', (e) => {
        const button = find(e);
        if (button && e.button === 0) act(button);
    });
    // detail is 0 for a click made by the keyboard or a screen reader.
    holder.addEventListener('click', (e) => {
        const button = find(e);
        if (button && e.detail === 0) act(button);
    });
}
onButton($('#palette'), (button) => press(String(Number(button.dataset.stone) + 1)));
onButton($('#rows'), (button) => {
    $('#message').textContent = '';
    choosePlace(Number(button.dataset.place));
    renderRows();
});

// A clicked button must not take the focus, or the next Enter would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

$('#btn-take').addEventListener('click', () => press('Backspace'));
$('#btn-hint').addEventListener('click', () => press('h'));
$('#btn-ask').addEventListener('click', () => press('Enter'));
$('#btn-next').addEventListener('click', goOn);
$('#btn-menu').addEventListener('click', goHome);
$('#btn-continue').addEventListener('click', play);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);

restoreGame();
render();
goHome();
