// Ark Builder: the page. Shows `game` from game.js and passes on what the player does.

const $ = (selector) => document.querySelector(selector);

const END_TIME = 1000;   // how long the end of a stage is on show before the card
const SETTLE_TIME = 600; // how long a card that comes by itself takes no answer
const MAX_FRAME = 100;   // a slow frame counts for no more than this
const LEAST_VIEW = 0.9;  // the yard is never shown lower than this, for its width
const MOST_VIEW = 1.75;  // nor higher

let screen = 'menu';     // 'menu' | 'scores' | 'result' in the overlay, or 'play' with it closed
let picked = loadReached() - 1;
let asking = false;      // has New game been pressed once with a game in hand?
let lastFrame = 0;
let ending = 0;          // milliseconds the yard has been still at the end of a stage
let settling = 0;        // the timer behind SETTLE_TIME
let streak = 0;          // perfect drops in a row, for show only
let best = 0;            // the best score kept, read when the yard is opened
let myRow = -1;          // the row of the score just added

const inHand = () => game.phase === 'building' || game.phase === 'cleared';
const stageTitle = (n) => `${n + 1}. ${STAGES[n].name}`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const isTouch = () => document.documentElement.classList.contains('tc-touch');

function setText(selector, text) {
    const el = $(selector);
    if (el.textContent !== String(text)) el.textContent = text;
}

function say(text) { $('#live').textContent = text; }

// ---------------------------------------------------------------------
// The yard
// ---------------------------------------------------------------------

/** Makes the canvas as large as the layout has room for. */
function fitYard() {
    const room = $('#yard').getBoundingClientRect();
    const w = Math.max(1, Math.floor(Math.min(room.width, room.height / LEAST_VIEW)));
    const h = Math.max(1, Math.floor(Math.min(room.height, w * MOST_VIEW)));
    sizeView($('#canvas'), w, h);
    render();
}

function render() {
    setText('#score', game.score);
    setText('#best', Math.max(game.score, best));
    setText('#stage', `${game.stage + 1}/${STAGES.length}`);
    setText('#laid', `${laidCount()}/${STAGES[game.stage].target}`);
    setText('#stage-name', stageTitle(game.stage));
    drawYard($('#canvas'));
}

function frame(now) {
    requestAnimationFrame(frame);
    const ms = Math.min(now - lastFrame, MAX_FRAME);
    lastFrame = now;
    if (screen !== 'play') return;
    advance(ms);
    advanceScene(ms);
    if (game.phase !== 'building') {
        ending += ms;
        if (ending >= END_TIME) return showEnd();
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

/** Opens the yard on a stage just begun. */
function arrive() {
    streak = 0;
    clearScene();
    play();
    say(`${stageTitle(game.stage)}. Lay ${count(STAGES[game.stage].target, 'timber')}.`);
}

function startGame(stage) {
    newGame(stage);
    arrive();
}

/** The Continue button: back to a paused yard, or on from a cleared stage. */
function carryOn() {
    if (game.phase === 'building') return play();
    goOn();
    arrive();
}

function dropTimber() {
    if (screen !== 'play') return;
    const result = drop();
    if (!result) return;
    streak = result.kind === 'perfect' ? streak + 1 : 0;
    showDrop(result, result.kind === 'miss' ? game.tower.length : game.tower.length - 1, streak);
    const how = { perfect: 'Perfect', cut: `${Math.round(result.off?.w)} sawn off`, miss: 'Missed' }[result.kind];
    say(`${how}. ${laidCount()} of ${STAGES[game.stage].target}.`);
    render();
}

// ---------------------------------------------------------------------
// Menu, high scores and results, all in one card
// ---------------------------------------------------------------------

/**
 * `sudden` is for cards that come by themselves: a tap or key meant for the
 * yard would otherwise dismiss them unread.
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
    $('#pick-name').textContent = stageTitle(picked);
    $('#btn-back').setAttribute('aria-disabled', picked === 0);
    $('#btn-forward').setAttribute('aria-disabled', picked === loadReached() - 1);
}

function showMenu() {
    asking = false;
    if (inHand()) picked = game.stage;
    renderPicker();
    showCard('menu', {
        title: 'Ark Builder',
        verse: '“Make thee an ark of gopher wood; rooms shalt thou make in the ark, and shalt pitch it within and without with pitch.” Genesis 6:14',
        sub: 'Drop each timber in line with the one below. What hangs over is sawn off, and a perfect drop gives some back. Miss the stack, and the game ends.',
    });
    render();
}

function renderScores() {
    $('#scores tbody').replaceChildren(...loadScores().map((s, i) => {
        const tr = document.createElement('tr');
        if (i === myRow) tr.className = 'mine';
        tr.append(...[i + 1, s.name, s.score, s.stage].map((value) => {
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

/** The card at the end of a stage, or of the game. */
function showEnd() {
    render();
    if (game.phase === 'over') return showResult(true);
    const { name, verse, ref, wind } = STAGES[game.stage];
    const next = STAGES[game.stage + 1];
    const news = game.stage === 0 ? ' The timbers now come from both sides in turn.'
        : next.wind && !wind ? ' The wind is rising: timbers will quicken and slow.' : '';
    showCard('result', {
        title: `${name}: finished`,
        verse: `“${verse}” ${ref}`,
        score: `+${game.gained} points`,
        sub: `Next is ${next.name}, with ${next.target} timbers.${news}`,
        go: 'Next stage',
        sudden: true,
    });
}

function showResult(sudden) {
    const { won, score, stage } = game;
    myRow = -1;
    const top = rankOf(score) >= 0;
    $('#name-input').value = store.get(NAME_KEY) || '';
    picked = won ? 0 : stage;
    showCard('result', {
        title: won ? 'The ark is finished!' : 'The timber missed',
        verse: won ? '“I do set my bow in the cloud, and it shall be for a token of a covenant between me and the earth.” Genesis 9:13' : '',
        score: `${score} ${score === 1 ? 'point' : 'points'}`,
        sub: won ? '' : `You came to ${stageTitle(stage)}, with ${laidCount()} of ${STAGES[stage].target} timbers laid.`,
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
        myRow = addScore(name, game.score, game.stage + 1);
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
        $('#overlay-sub').textContent = `This ends the game in hand, with its ${count(game.score, 'point')}. ${isTouch() ? 'Tap' : 'Press'} New game again if you are sure.`;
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

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (settling && e.key !== 'Tab') return e.preventDefault(); // meant for the yard, not for the card
    const go = e.key === 'Enter' || e.key === ' ';
    if (go && e.repeat) return e.preventDefault(); // a held key counts once
    if (e.key === 'Escape') {
        if (e.repeat) return;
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
    if (!go && e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (!e.repeat) dropTimber();
});

// The finger going down, not the click, which comes only when it is lifted.
$('#canvas').addEventListener('pointerdown', (e) => { if (e.button === 0) dropTimber(); });
// A clicked button must not take the focus, or the next Space would press it again.
$('#game').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

$('#btn-menu').addEventListener('click', goHome);
$('#btn-continue').addEventListener('click', carryOn);
$('#btn-start').addEventListener('click', pressStart);
$('#btn-scores').addEventListener('click', showScores);
$('#btn-home').addEventListener('click', goHome);
$('#btn-back').addEventListener('click', () => pick(-1));
$('#btn-forward').addEventListener('click', () => pick(1));
$('#name-form').addEventListener('submit', saveName);

// The timber waits while nobody is looking.
const lookAway = () => { if (screen === 'play' && game.phase === 'building') showMenu(); };
window.addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });

startStage(picked); // so that there is a yard to show behind the menu
game.phase = 'idle';
restoreGame();
fitYard();
new ResizeObserver(fitYard).observe($('#yard'));
if (game.phase === 'over') showResult(false);
else showMenu();
requestAnimationFrame(frame);
