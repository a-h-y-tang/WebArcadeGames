// Gopher Wood: the page. Runs the clock, passes on what the player does, and
// shows the menu, the results and the high scores.

const $ = (selector) => document.querySelector(selector);

// A chop meant for the trunk must not press a button of the card that has just
// come up, so the card does not listen for this long.
const QUIET_MS = 600;
// A frame never counts for more, so a stalled tab cannot eat the light.
const LONGEST_FRAME = 0.1;

let screen = 'menu';   // the card: 'menu', 'scores', 'cleared' or 'result'; or 'play' with it closed
let picked = loadReached() - 1; // the stage the menu offers, from 0
let startedAt = 0;     // the stage this game began with
let asking = false;    // has New game been pressed once with a game in hand?
let place = -1;        // the row of the score just added
let quietTimer = 0;
let frame = 0;
let lastTime = 0;

const inHand = () => game.phase === 'chopping' || game.phase === 'cleared';
const isQuiet = () => $('#overlay').classList.contains('quiet');
const stageTitle = (n) => `${n + 1}. ${STAGES[n].name}`;
// A verse and its place, which must not break across two lines.
const quote = ({ verse, ref }) => `“${verse}” ${ref.replace(' ', '\u00a0')}`;
const say = (text) => { $('#live').textContent = text; };

function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

// ---------------------------------------------------------------------
// The read-outs and the clock
// ---------------------------------------------------------------------

let bestBefore = 0; // the best in the list, read once a game rather than at every chop

function renderHud() {
    const { name, note, planks } = STAGES[game.stage];
    $('#stage-name').replaceChildren(name, make('small', '', ` ${note}`));
    $('#stage').textContent = `${game.stage + 1}/${STAGES.length}`;
    $('#planks').textContent = `${game.planks}/${planks}`;
    $('#score').textContent = game.score;
    $('#best').textContent = Math.max(game.score, bestBefore);
    $('#planks-bar').style.transform = `scaleX(${game.planks / planks})`;
    renderLight();
}

function renderLight() {
    const bar = $('#light-bar');
    bar.style.transform = `scaleX(${game.timer})`;
    bar.className = game.timer < 0.25 ? 'last' : game.timer < 0.5 ? 'low' : '';
}

function run() {
    cancelAnimationFrame(frame);
    lastTime = performance.now();
    frame = requestAnimationFrame(step);
}

function step(now) {
    const seconds = Math.min(Math.max(now - lastTime, 0) / 1000, LONGEST_FRAME);
    lastTime = now;
    const moving = stepShow(seconds);
    if (screen === 'play') {
        tick(seconds);
        renderLight();
        if (game.phase === 'over') showResult();
    }
    draw();
    if (screen === 'play' || moving) frame = requestAnimationFrame(step);
}

// ---------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------

function play() {
    screen = 'play';
    asking = false;
    clearTimeout(quietTimer);
    document.activeElement?.blur();
    $('#overlay').hidden = true;
    $('#overlay').classList.remove('quiet');
    $('#game').inert = false;
    renderHud();
    run();
}

function startGame(stage) {
    newGame(stage);
    startedAt = stage;
    bestBefore = loadScores()[0]?.score || 0;
    clearShow();
    play();
    say(`Stage ${stageTitle(stage)}. ${STAGES[stage].planks} planks to cut.`);
}

/** Chops on a side, and shows what came of it. */
function act(side) {
    if (screen !== 'play') return;
    const result = chop(side);
    if (!result) return;
    showChop(side, result === 'plank');
    renderHud();
    if (game.phase === 'cleared') showCleared(true);
    else if (game.phase === 'over') showResult();
}

/** Goes on with the game in hand, from the menu. */
function resume() {
    if (game.phase === 'cleared') return showCleared(false);
    game.grace = Math.max(game.grace, GRACE);
    play();
}

// ---------------------------------------------------------------------
// The card
// ---------------------------------------------------------------------

const START_LABELS = { menu: 'Start game', cleared: 'Next stage', result: 'Play again' };

function showCard(name, { title, verse = '', score = '', sub = '', form = false, table = false, quiet = false }) {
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
    $('#btn-continue').hidden = !(menu && inHand());
    $('#btn-start').hidden = name === 'scores';
    $('#btn-start').textContent = menu && inHand() ? 'New game' : START_LABELS[name];
    $('#btn-scores').hidden = !menu;
    $('#btn-home').hidden = menu;
    if (table) renderScores();

    const main = [$('#btn-continue'), $('#btn-start'), $('#btn-home')].find((b) => !b.hidden);
    for (const b of document.querySelectorAll('.actions button')) b.classList.toggle('primary', b === main);
    (form ? $('#name-input') : main).focus();
    $('#overlay').scrollTop = 0;

    clearTimeout(quietTimer);
    $('#overlay').classList.toggle('quiet', quiet);
    if (quiet) quietTimer = setTimeout(() => $('#overlay').classList.remove('quiet'), QUIET_MS);
}

function renderPicker() {
    $('#pick-name').textContent = stageTitle(picked);
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === loadReached() - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.stage;
    renderPicker();
    showCard('menu', {
        title: 'Gopher Wood',
        verse: quote(STAGES[0]),
        sub: 'Help Noah cut the timber for the ark. Chop from the left or the right, always on the side where no branch is coming down. Be quick: daylight fades, and every chop wins a little back.',
    });
}

/** `fresh`: the stage has only now been cleared. */
function showCleared(fresh) {
    const { name } = STAGES[game.stage];
    const next = game.stage + 1;
    showCard('cleared', {
        title: `${name} is done`,
        verse: quote(STAGES[game.stage]),
        score: `${game.score} points (+${game.bonus} for light to spare)`,
        sub: `Next: ${stageTitle(next)}\n${STAGES[next].note}`,
        quiet: fresh,
    });
    if (fresh) say(`${name} is done. ${game.score} points. Next: ${STAGES[next].name}.`);
}

function showResult() {
    const { won, reason, score, stage, cut, bonus } = game;
    const top = rankOf(score) >= 0;
    picked = startedAt;
    place = -1;
    $('#name-input').value = store.get(NAME_KEY) || '';
    const title = won ? 'The ark is finished' : reason === 'branch' ? 'A branch in the way' : 'Out of daylight';
    showCard('result', {
        title,
        verse: won ? quote(STAGES[10]) : '',
        score: `${score} points`,
        sub: won ? `${cut} planks cut, and +${bonus} for light to spare at the end.`
            : `${cut} ${cut === 1 ? 'plank' : 'planks'} cut. You came to stage ${stageTitle(stage)}.`,
        form: top,
        table: !top && loadScores().length > 0,
        quiet: true,
    });
    say(`${title}. ${score} points.`);
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = make('tr', i === place ? 'mine' : '');
        tr.append(...[i + 1, s.name, s.score, s.stage].map((v) => make('td', '', v)));
        return tr;
    }));
}

function showScores() {
    const any = loadScores().length > 0;
    place = -1;
    showCard('scores', {
        title: 'High scores',
        sub: `${any ? '' : 'No scores yet. '}Most planks cut in one game: ${loadPlanks()}`,
        table: any,
    });
}

/** Puts a finished game's score in the list, if it belongs there, and closes the game. */
function settleScore() {
    if (game.phase !== 'over') return;
    if (rankOf(game.score) >= 0) {
        const name = cleanName($('#name-input').value);
        if (name !== DEFAULT_NAME) store.set(NAME_KEY, name);
        place = addScore(name, game.score, game.stage + 1);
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

/** Start game, New game, Next stage or Play again. */
function pressStart() {
    if (screen === 'cleared') {
        nextStage();
        clearShow();
        play();
        say(`Stage ${stageTitle(game.stage)}. ${STAGES[game.stage].planks} planks to cut.`);
        return;
    }
    if (inHand() && !asking) {
        asking = true;
        $('#overlay-sub').textContent = `This ends the game in hand, with its ${game.score} points. Choose New game again if you are sure.`;
        return;
    }
    settleScore();
    startGame(picked);
}

function pick(by) {
    const next = picked + by;
    if (next < 0 || next >= loadReached()) return;
    picked = next;
    renderPicker();
}

/** To the menu, from anywhere. */
function goHome() {
    settleScore();
    showMenu();
}

/** The player has looked away: the clock must not run on. */
function takeBreak() {
    if (screen === 'play') showMenu();
}

// ---------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------

const SIDES = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const side = SIDES[key];
    const go = key === 'Enter' || key === ' ';
    if (isQuiet() || (e.repeat && (side || go))) {
        // In haste, or held down. Tab and the browser's own keys still work.
        if (side || go || e.key.length === 1) e.preventDefault();
        return;
    }
    if (key === 'Escape') {
        if (screen === 'play') takeBreak();
        else if (screen === 'menu' && inHand()) resume();
        else if (screen !== 'menu') goHome();
        return;
    }
    if (screen === 'play') {
        if (side) act(side);
        else if (key === 'p') takeBreak();
        else return;
        e.preventDefault();
        return;
    }
    if (e.target.closest('input') || (go && e.target.closest('button'))) return; // they answer for themselves
    if (side || go) {
        e.preventDefault();
        document.querySelector('.actions .primary').click();
    }
});

// Chops answer to the finger going down: a click comes later, and never for
// the second of two thumbs.
$('#canvas').addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const { left, width } = $('#canvas').getBoundingClientRect();
    act(e.clientX - left < width / 2 ? 'left' : 'right');
});
for (const pad of document.querySelectorAll('#pads button')) {
    pad.addEventListener('pointerdown', (e) => { if (e.button === 0) act(pad.dataset.side); });
    // detail is 0 for a click made by the keyboard or a screen reader.
    pad.addEventListener('click', (e) => { if (e.detail === 0) act(pad.dataset.side); });
}
$('#pads').addEventListener('contextmenu', (e) => e.preventDefault());

$('#overlay').addEventListener('click', (e) => {
    if (!isQuiet()) return;
    e.preventDefault();
    e.stopPropagation();
}, true);
$('#btn-menu').addEventListener('click', takeBreak);
$('#btn-continue').addEventListener('click', resume);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);

document.addEventListener('visibilitychange', () => { if (document.hidden) takeBreak(); });
window.addEventListener('blur', takeBreak);
new ResizeObserver(resize).observe($('#canvas'));

startStage(picked); // a tree to look at behind the menu
closeGame();
renderHud();
resize();
showMenu();
