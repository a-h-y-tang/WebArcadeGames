// Praise Echo: the page. Shows `game` from game.js, keeps the time, and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

// Milliseconds.
const BEFORE = 700;        // from the start of a turn to the first note
const BETWEEN = 1100;      // the same, after a melody echoed right
const AFTER_SLIP = 1700;   // the same, after a wrong note, to see which was right
const STRUCK = 260;        // a pad stays lit this long when struck
const SETTLE = 500;        // before the verse can be left, so a hurried second press does not skip it
const LIT_PART = 0.65;     // the part of a beat for which its pad is lit

let screen = 'menu';       // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = 0;            // the song chosen in the menu
let asking = false;        // has New game been pressed once with a game in hand?
let place = -1;            // the row of the scores just added
let step = 0;              // the timer for whatever comes next by itself
let settling = 0;          // the timer that lets the verse be left

const songTitle = (n) => `${n + 1}. ${SONGS[n].name}`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const describe = (s) => `${s.pads} instruments, ${s.goal === Infinity ? 'for as long as you can' : `${s.from} to ${s.goal} notes`}`;

function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function say(text) { $('#live').textContent = text; }

function tell(text) {
    $('#message').textContent = text;
    say(text);
}

// ---------------------------------------------------------------------
// The ring
// ---------------------------------------------------------------------

const OUTER = 243;
const INNER = 92;
const GAP = 5;     // half the space between two pads
const MIDDLE = 170; // where the icons are

// The middle of each pad in degrees, clockwise from the right, in reading order.
const ANGLES = {
    4: [-135, -45, 135, 45],
    5: [-162, -90, -18, 126, 54],
    6: [-150, -90, -30, 150, 90, 30],
};

const at = (radius, angle) => `${(radius * Math.cos(angle)).toFixed(1)} ${(radius * Math.sin(angle)).toFixed(1)}`;

/** The outline of a pad `width` radians wide, with straight, even gaps beside it. */
function padShape(middle, width) {
    const out = width / 2 - Math.asin(GAP / OUTER);
    const inn = width / 2 - Math.asin(GAP / INNER);
    return `M${at(OUTER, middle - out)}A${OUTER} ${OUTER} 0 0 1 ${at(OUTER, middle + out)}`
        + `L${at(INNER, middle + inn)}A${INNER} ${INNER} 0 0 0 ${at(INNER, middle - inn)}Z`;
}

/** Puts as many pads on the ring as the song has. */
function layPads() {
    const { pads } = rules();
    if ($('#pads').childElementCount === pads) return;
    $('#pads').innerHTML = INSTRUMENTS.slice(0, pads).map(({ name, colour, icon }, i) => {
        const middle = (ANGLES[pads][i] * Math.PI) / 180;
        return `<g class="pad" data-pad="${i}" role="button" tabindex="0" aria-label="${name}, ${i + 1}" style="--colour:${colour}">`
            + `<path class="face" d="${padShape(middle, (2 * Math.PI) / pads)}"/>`
            + `<g class="icon" transform="translate(${at(MIDDLE, middle)}) scale(1.2) translate(-32 -32)">${icon}</g>`
            + `<text class="key" transform="translate(${at(OUTER - 20, middle)})" dy="5">${i + 1}</text></g>`;
    }).join('');
    $('#last-key').textContent = pads;
}

const padOf = (i) => $('#pads').children[i];

/** Lights a pad for a time. A pad struck again while it is lit blinks, so that both are seen. */
function light(i, ms) {
    const pad = padOf(i);
    clearTimeout(pad.off);
    pad.classList.remove('lit');
    void pad.getBoundingClientRect(); // without this the browser would not see it go out
    pad.classList.add('lit');
    pad.off = setTimeout(() => pad.classList.remove('lit'), ms);
}

function allDark() {
    for (const pad of $('#pads').children) {
        clearTimeout(pad.off);
        pad.classList.remove('lit', 'wanted');
    }
}

function render() {
    const echoing = game.phase === 'play' && game.turn === 'echo';
    const told = game.phase === 'told';
    layPads();
    $('#game').classList.toggle('echoing', echoing);
    $('#song-name').textContent = songTitle(game.song);
    $('#rule').textContent = describe(rules());
    $('#turn').textContent = echoing ? 'Your turn' : game.phase === 'play' ? 'Listen' : '';
    $('#count').textContent = echoing ? `${game.at} / ${game.melody.length}` : game.phase === 'play' ? count(game.melody.length, 'note') : '';
    $('#btn-again').disabled = !echoing;
    for (const pad of $('#pads').children) pad.setAttribute('aria-disabled', !echoing);

    $('#score').textContent = game.score;
    $('#song').textContent = `${game.song + 1}/${SONGS.length}`;
    $('#best').textContent = Math.max(game.score, loadScores()[0]?.score || 0);
    $('#chances').setAttribute('aria-label', `${game.chances} of ${MAX_CHANCES}`);
    [...$('#chances').children].forEach((pip, i) => pip.classList.toggle('lit', i < game.chances));

    $('#told').hidden = !told;
    $('#pads').toggleAttribute('inert', told);
    if (told) {
        const { verse, ref } = rules();
        $('#told-title').textContent = 'Well echoed!';
        $('#told-verse').replaceChildren(verse, make('cite', '', ` ${ref}`));
        $('#told-points').textContent = `+${songPoints()} for the song`;
    }
}

function renderSound() {
    $('#btn-sound').setAttribute('aria-pressed', String(!muted));
}

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

function next(ms, what) {
    clearTimeout(step);
    step = setTimeout(what, ms);
}

/** Stops all that would happen by itself. */
function halt() {
    clearTimeout(step);
    allDark();
}

/** Plays the melody after `wait`, and then gives the player the turn. */
function listen(wait = BEFORE) {
    const { beat } = rules();
    const playFrom = (i) => {
        if (i === 0) {
            allDark();
            $('#message').textContent = '';
        }
        if (i === game.melody.length) return takeTurn();
        light(game.melody[i], beat * LIT_PART);
        sound(game.melody[i]);
        next(beat, () => playFrom(i + 1));
    };
    render();
    next(wait, () => playFrom(0));
}

/** The player's turn, whether or not the melody has been played to its end. */
function takeTurn() {
    if (game.phase !== 'play' || game.turn !== 'listen') return;
    halt();
    startEcho();
    render();
    say(`Your turn, ${count(game.melody.length, 'note')}`);
}

/** The player strikes a pad. */
function strike(i) {
    if (screen !== 'play') return;
    const result = playNote(i);
    if (!result) return;
    if (result.kind === 'wrong') return slip(i, result.wanted);
    light(i, STRUCK);
    sound(i);
    $('#message').textContent = '';
    if (result.kind === 'right') {
        $('#count').textContent = `${game.at} / ${game.melody.length}`;
    } else if (result.kind === 'melody') {
        $('#message').textContent = `Well echoed! +${result.points}`;
        listen(BETWEEN);
    } else {
        settle();
        render();
        say(`${$('#told-title').textContent} ${$('#told-verse').textContent}. ${$('#told-points').textContent}`);
    }
}

/** A wrong note: shows the one that was right, and plays the melody over or ends the game. */
function slip(struck, wanted) {
    const over = game.phase === 'over';
    allDark();
    light(struck, STRUCK);
    padOf(wanted).classList.add('wanted');
    soundWrong();
    tell(`The ${INSTRUMENTS[wanted].name.toLowerCase()} came next.${over ? '' : ' Listen again.'}`);
    if (!over) return listen(AFTER_SLIP);
    render();
    next(AFTER_SLIP, showResult);
}

function again() {
    if (screen !== 'play' || !hearAgain()) return;
    allDark();
    $('#message').textContent = 'Once more, for half the points';
    listen();
}

/** Holds the way on shut for a moment after a song. */
function settle() {
    clearTimeout(settling);
    $('#btn-next').disabled = true;
    settling = setTimeout(() => { $('#btn-next').disabled = false; }, SETTLE);
}

/** Opens the ring on the game in hand. */
function play() {
    screen = 'play';
    asking = false;
    document.activeElement?.blur(); // at once, or a quick Enter would still go to the hidden button
    $('#overlay').hidden = true;
    $('#game').inert = false;
    $('#message').textContent = '';
    wakeAudio();
    hearAgain(); // left in the middle of an echo: the melody is played over
    if (game.phase === 'play') return listen();
    settle();
    render();
}

/** Starts at a song (from 0). `melody` sets its first notes, for tests. */
function startGame(song, melody) {
    newGame(song, melody);
    play();
}

function goOn() {
    if (game.phase !== 'told' || $('#btn-next').disabled) return;
    nextSong();
    listen();
}

function toggleSound() {
    setMuted(!muted);
    renderSound();
    wakeAudio();
}

// ---------------------------------------------------------------------
// Menu, high scores and result, all in one card
// ---------------------------------------------------------------------

function showCard(name, { title, verse = '', score = '', sub = '', form = false, table = false }) {
    halt();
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
    $('#pick-name').textContent = songTitle(picked);
    $('#pick-rule').textContent = describe(SONGS[picked]);
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === SONGS.length - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.song;
    renderPicker();
    showCard('menu', {
        title: 'Praise Echo',
        verse: '“Praise him with the sound of the trumpet: praise him with the psaltery and harp.” Psalm 150:3',
        sub: 'Listen to the melody and watch the pads light up. Then echo it, note for note. Each time it comes back one note longer. The third wrong note ends the game.',
    });
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = make('tr', i === place ? 'mine' : '');
        tr.append(...[i + 1, s.name, s.score, s.longest].map((v) => make('td', '', v)));
        return tr;
    }));
}

function showScores() {
    const any = loadScores().length > 0;
    place = -1;
    showCard('scores', { title: 'High scores', sub: any ? '' : 'No scores yet. Yours could be the first.', table: any });
}

function showResult() {
    const { score, song, longest } = game;
    const top = rankOf(score) >= 0;
    place = -1;
    picked = song;
    $('#name-input').value = store.get(NAME_KEY) || '';
    showCard('result', {
        title: 'The music rests',
        verse: '“O sing unto the LORD a new song.” Psalm 96:1',
        score: `${score} points`,
        sub: `You came to song ${songTitle(song)}.${longest ? ` Your longest melody had ${count(longest, 'note')}.` : ''}`,
        form: top,
        table: !top && loadScores().length > 0,
    });
}

/** Puts a finished game's score in the list, if it belongs there, and closes the game. */
function settleScore() {
    if (game.phase !== 'over') return;
    if (rankOf(game.score) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        place = addScore(name, game.score, game.longest);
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
        $('#btn-start').textContent = 'Yes, new game';
        $('#overlay-sub').textContent = `This ends the game in hand, and its ${game.score} points are lost. Are you sure?`;
        return;
    }
    settleScore();
    startGame(picked);
}

function pick(by) {
    const to = picked + by;
    if (to < 0 || to >= SONGS.length) return;
    picked = to;
    renderPicker();
}

/** To the menu, from anywhere; by way of the result if the game has just ended. */
function goHome() {
    if (screen === 'play' && game.phase === 'over') return showResult();
    settleScore();
    showMenu();
}

// ---------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.key === 'Escape') {
        if (e.repeat) return;
        if (screen === 'menu' && inHand()) play();
        else if (screen !== 'menu') goHome();
        return;
    }
    const go = e.key === 'Enter' || e.key === ' ';
    if (e.target.closest('input')) return;
    if (e.repeat) { // a held key counts once
        if (go) e.preventDefault();
        return;
    }
    if (go && e.target.closest('button')) return; // it answers for itself
    // The key's place as well as its sign: a French keyboard has "&" where others have 1.
    const digit = /^([1-9])$/.exec(e.key) || /^Digit([1-9])$/.exec(e.code);
    if (e.key.toLowerCase() === 'm') {
        toggleSound();
    } else if (screen !== 'play') {
        if (!go) return;
        document.querySelector('.actions .primary').click();
    } else if (go) {
        if (game.phase === 'told') goOn();
        else strikeAt(e);
    } else if (digit) {
        strike(Number(digit[1]) - 1);
    } else if (e.key.toLowerCase() === 'h') {
        again();
    } else {
        return;
    }
    e.preventDefault();
});

/** Strikes the pad an event fell on. */
function strikeAt(e) {
    const pad = e.target.closest('.pad');
    if (pad) strike(Number(pad.dataset.pad));
}
// On the way down, because a browser sends no click for the second of two thumbs.
$('#pads').addEventListener('pointerdown', (e) => { if (e.button === 0) strikeAt(e); });
// detail is 0 for a click made by a screen reader.
$('#pads').addEventListener('click', (e) => { if (e.detail === 0) strikeAt(e); });

// What is clicked must not take the focus, or the next Enter would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button, .pad')) e.preventDefault(); });

// Nobody hears a melody in a hidden tab: it waits, and is played from its start.
document.addEventListener('visibilitychange', () => {
    if (screen !== 'play' || game.phase !== 'play' || game.turn !== 'listen') return;
    halt();
    if (!document.hidden) listen();
});

$('#btn-again').addEventListener('click', again);
$('#btn-sound').addEventListener('click', toggleSound);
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
renderSound();
render();
if (game.phase === 'over') showResult();
else showMenu();
