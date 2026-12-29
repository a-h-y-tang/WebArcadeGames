// Bible Words: the page. Shows `game` from game.js and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

const KEY_ROWS = [[...'qwertyuiop'], [...'asdfghjkl'], ['Enter', ...'zxcvbnm', 'Backspace']];
const KEY_FACES = { Enter: ['↵', 'Enter the guess'], Backspace: ['⌫', 'Delete a letter'] };
const SPOKEN = { correct: 'in place', present: 'elsewhere in the word', absent: 'not in the word' };

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const revealTime = () => (calm.matches ? 300 : 1000); // as long as the turning tiles in style.css

let screen = 'menu';   // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = loadReached() - 1;
let asking = false;    // has New game been pressed once with a game in hand?
let revealing = 0;     // the timer that shows the verse once the tiles have turned
let place = -1;        // the row of the scores just added

const inHand = () => game.phase === 'guess' || game.phase === 'told';
const scrollTitle = (n) => `${n + 1}. ${SCROLLS[n].name}`;

function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

// ---------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------

const rows = Array.from({ length: MAX_ROWS }, () => {
    const row = make('div', 'row');
    row.setAttribute('role', 'img');
    for (let i = 0; i < WORD_LEN; i++) row.append(make('span', 'tile'));
    $('#grid').append(row);
    return row;
});

const keys = KEY_ROWS.flatMap((letters) => {
    const line = make('div', 'key-row');
    $('#keyboard').append(line);
    return letters.map((key) => {
        const [face, label] = KEY_FACES[key] || [key.toUpperCase()];
        const button = make('button', 'key', face);
        button.type = 'button';
        button.dataset.key = key;
        if (label) button.setAttribute('aria-label', label);
        line.append(button);
        return button;
    });
});

const spell = ({ word, marks }) => [...word].map((c, i) => `${c.toUpperCase()} ${SPOKEN[marks[i]]}`).join(', ');

function renderGrid() {
    rows.forEach((row, r) => {
        const done = game.guesses[r];
        const text = done ? done.word : (r === game.guesses.length ? game.current : '');
        [...row.children].forEach((tile, i) => {
            tile.textContent = (text[i] || '').toUpperCase();
            tile.className = `tile ${done ? done.marks[i] : text[i] ? 'typed' : ''}`;
        });
        if (!done) row.classList.remove('turning');
        row.setAttribute('aria-label', `Row ${r + 1}: ${done ? spell(done) : text.toUpperCase() || 'empty'}`);
    });
}

function renderKeys() {
    for (const key of keys) {
        const letter = key.dataset.key;
        if (KEY_FACES[letter]) continue;
        const mark = keyState(letter);
        key.className = `key ${mark}`;
        key.setAttribute('aria-label', letter.toUpperCase() + (mark ? `, ${SPOKEN[mark]}` : ''));
    }
}

function renderHud() {
    $('#score').textContent = game.score;
    $('#word').textContent = `${game.index + 1}/${WORDS_PER_SCROLL}`;
    $('#streak').textContent = loadStreak();
    $('#best').textContent = Math.max(game.score, loadScores()[0]?.score || 0);
    $('#lamps').setAttribute('aria-label', `${game.lamps} of ${MAX_LAMPS}`);
    [...$('#lamps').children].forEach((lamp, i) => lamp.classList.toggle('lit', i < game.lamps));
}

function renderHint() {
    $('#btn-hint').hidden = game.hinted;
    $('#hint-verse').hidden = !game.hinted;
    if (!game.hinted || !inHand()) return;
    $('#hint-verse').replaceChildren(...verseParts(answerEntry()).map((part) => {
        if (!part.hidden) return part.text;
        const gap = make('span', 'gap');
        gap.append(make('span', 'sr-only', 'blank'));
        return gap;
    }));
}

function renderTold() {
    const entry = answerEntry();
    const { word, lamps, relit } = game.gained;
    $('#told-word').textContent = wordFound() ? entry.word.toUpperCase() : `The word was ${entry.word.toUpperCase()}`;
    $('#told-verse').replaceChildren(
        ...verseParts(entry).map((part) => (part.hidden ? make('b', '', part.text) : part.text)),
        make('cite', '', ` ${entry.ref}`),
    );
    const news = [wordFound() ? `+${word} points` : 'A lamp goes out'];
    if (lamps) news.push(`scroll finished: +${lamps} for your lamps`);
    if (relit) news.push('a lamp is lit again');
    $('#told-points').textContent = news.join(' · ');

    const lastWord = game.index === WORDS_PER_SCROLL - 1;
    const end = game.lamps === 0 || (lastWord && game.scroll === SCROLLS.length - 1);
    $('#btn-next').textContent = end ? 'See your score' : lastWord ? 'Next scroll' : 'Next word';
}

function render() {
    const told = game.phase === 'told' && !revealing;
    $('#scroll-name').replaceChildren(scrollTitle(game.scroll), make('small', '', ` ${SCROLLS[game.scroll].from}`));
    renderGrid();
    renderKeys();
    renderHint();
    $('#guessing').hidden = told;
    $('#told').hidden = !told;
    if (told) renderTold();
    if (!revealing) renderHud(); // the points and lamps would give the tiles away
}

function say(text) { $('#live').textContent = text; }

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

function play() {
    screen = 'play';
    asking = false;
    document.activeElement?.blur(); // at once, or a quick Enter would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
    $('#message').textContent = '';
    clearTimeout(revealing);
    revealing = 0;
    $('#keyboard').classList.remove('waiting');
    render();
}

/** Starts at a scroll (from 0). `words` sets the hidden words, for tests. */
function startGame(scroll, words) {
    newGame(scroll, words);
    play();
    say(`Scroll ${scrollTitle(scroll)}. Find a word of five letters.`);
}

function complain(text) {
    $('#message').textContent = text;
    say(text);
    const row = rows[game.guesses.length];
    row.classList.remove('shake');
    void row.offsetWidth; // so that the shake starts over
    row.classList.add('shake');
}

function submit() {
    const typed = game.current.toUpperCase();
    const result = submitGuess();
    if (result.reason === 'short') return complain('Not enough letters');
    if (result.reason === 'unknown') return complain(`${typed} is not in the word list`);
    if (!result.ok) return;

    const last = game.guesses.length - 1;
    rows[last].classList.add('turning');
    say(spell(game.guesses[last]));
    $('#keyboard').classList.add('waiting');
    clearTimeout(revealing);
    revealing = setTimeout(() => {
        revealing = 0;
        $('#keyboard').classList.remove('waiting');
        if (screen !== 'play') return;
        render();
        if (game.phase === 'told') {
            say(`${$('#told-word').textContent}. ${$('#told-verse').textContent}. ${$('#told-points').textContent}`);
        }
    }, revealTime());
    render();
}

/** One key, from the keyboard or the screen. */
function press(key) {
    if (screen !== 'play' || game.phase !== 'guess') return;
    $('#message').textContent = '';
    if (key === 'Enter') submit();
    else {
        if (key === 'Backspace') backspace();
        else typeLetter(key);
        renderGrid();
    }
}

function showVerse() {
    if (!askHint()) return;
    renderHint();
    say($('#hint-verse').textContent);
}

function goOn() {
    if (game.phase !== 'told' || revealing) return;
    nextWord();
    if (game.phase === 'over') return showResult();
    render();
    say(`Scroll ${scrollTitle(game.scroll)}, word ${game.index + 1} of ${WORDS_PER_SCROLL}`);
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
    $('#picker').hidden = !menu || loadReached() < 2;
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
    $('#pick-name').textContent = scrollTitle(picked);
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === loadReached() - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.scroll;
    renderPicker();
    showCard('menu', {
        title: 'Bible Words',
        verse: '“Thy word is a lamp unto my feet, and a light unto my path.” Psalm 119:105',
        sub: 'Find the hidden Bible word in six tries. Each of the twelve scrolls hides three. A word missed puts out a lamp, and with the third the game ends.',
    });
    renderHud();
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = make('tr', i === place ? 'mine' : '');
        tr.append(...[i + 1, s.name, s.score, s.scroll].map((v) => make('td', '', v)));
        return tr;
    }));
}

function showScores() {
    const any = loadScores().length > 0;
    place = -1;
    showCard('scores', {
        title: 'High scores',
        sub: `${any ? '' : 'No scores yet. '}Longest streak of words found: ${loadLongest()}`,
        table: any,
    });
}

function showResult() {
    const { won, score, scroll } = game;
    place = -1;
    const top = rankOf(score) >= 0;
    $('#name-input').value = store.get(NAME_KEY) || '';
    showCard('result', {
        title: won ? 'All twelve scrolls!' : 'The lamps are out',
        verse: won ? '“Thy word have I hid in mine heart.” Psalm 119:11' : '',
        score: `${score} points`,
        sub: won ? '' : `You came to scroll ${scrollTitle(scroll)}.`,
        form: top,
        table: !top && loadScores().length > 0,
    });
    picked = Math.min(scroll, loadReached() - 1);
}

/** Puts a finished game's score in the list, if it belongs there, and closes the game. */
function settleScore() {
    if (game.phase !== 'over') return;
    if (rankOf(game.score) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        place = addScore(name, game.score, game.scroll + 1);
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
        $('#overlay-sub').textContent = `This ends the game in hand, with its ${game.score} points. Press New game again if you are sure.`
            .replace('Press', document.documentElement.classList.contains('tc-touch') ? 'Tap' : 'Press');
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
        if (go) {
            e.preventDefault();
            document.querySelector('.actions .primary').click();
        }
        return;
    }
    if (game.phase === 'told') {
        if (go) { e.preventDefault(); goOn(); }
        return;
    }
    if (e.key === '?') showVerse();
    else if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-z]$/i.test(e.key)) press(e.key);
    else return;
    e.preventDefault();
});

// Letters answer to the finger going down, because a browser sends no click
// for the second of two thumbs. Enter waits for the click: the verse and its
// button come up in the same place, and would catch the end of the tap.
const downKey = (e) => e.target.closest('.key');
$('#keyboard').addEventListener('pointerdown', (e) => {
    const key = downKey(e);
    if (key && e.button === 0 && key.dataset.key !== 'Enter') press(key.dataset.key);
});
$('#keyboard').addEventListener('click', (e) => {
    const key = downKey(e);
    // detail is 0 for a click made by the keyboard or a screen reader.
    if (key && (key.dataset.key === 'Enter' || e.detail === 0)) press(key.dataset.key);
});
// A clicked key must not take the focus, or the next Enter would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

$('#btn-hint').addEventListener('click', showVerse);
$('#btn-next').addEventListener('click', goOn);
$('#btn-menu').addEventListener('click', showMenu);
$('#btn-continue').addEventListener('click', play);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);

restoreGame();
showMenu();
