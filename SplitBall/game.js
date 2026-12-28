// Folds of Gilead: the page. Journey, panels, controls and drawing around the
// rules in rules.js and the saves in scores.js. See DESIGN.md.

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const INTRO = 'Sheep are walking all over the pasture. Set hurdles across it: any part left with no sheep in it is closed off '
    + 'for the new town. A hurdle that is still going up falls if a sheep touches it.';
const PLACES = ['Best', 'Second best', 'Third best', 'Fourth best', 'Fifth best'];
const KEY_GUARD = 400;           // ms after a panel opens in which keys do nothing to it
const POPUP_TIME = 1.2;          // seconds
const LONGEST_FRAME = 0.1;       // seconds of play one drawn frame may cover

let state = 'home';              // home | playing | paused | cleared | over | won
let run = null;                  // { town, score, begun, lives, practice }
let field = emptyField(1);
let axis = 'v';                  // the way the next hurdle runs, in the field's own terms
let aim = middle();
let tall = false;                // the pasture is drawn on its side, to suit an upright screen
let cellSize = TILE;             // CSS pixels
let autoStep = true;             // the tests turn this off and call tick() themselves

function middle() {
    return { c: COLS / 2, r: ROWS / 2 };
}

const number = (n) => n.toLocaleString('en-US');
const townName = (n) => TOWNS[n - 1].name;

function announce(text) {
    $('announce').textContent = text;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney() {
    run = { town: 1, score: 0, lives: START_LIVES, practice: false };
    beginTown();
}

function continueJourney() {
    const { town, score, lives } = loadRun();
    run = { town, score, lives, practice: false };
    beginTown();
}

/** One town by itself: nothing about it is saved but the towns it leads to. */
function playTown(n) {
    run = { town: n, score: 0, lives: START_LIVES, practice: true };
    beginTown();
}

function beginTown() {
    run.begun = run.score;
    keepRun();
    reachTown(run.town);
    field = newField(run.town);
    aim = middle();
    popups = [];
    carry = 0;
    state = 'playing';
    hidePanel();
    updateStats();
    announce(`${townName(run.town)}. Close off ${field.goal} percent of the pasture.`);
}

/** Saves the journey as it would be continued: at the start of the town. */
function keepRun() {
    if (run.practice) return;
    saveRun({ town: run.town, score: run.begun, lives: run.lives, over: false, won: false });
}

function hurdleFell() {
    run.lives -= 1;
    updateStats();
    if (run.lives > 0) {
        keepRun();
        announce(`The hurdle fell. ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left.`);
    } else {
        endJourney(false);
    }
}

function hurdleStood({ shut, cleared }, wall) {
    const cells = shut.length + wall.cells.length;
    run.score += cells * CELL_POINTS;
    const at = shut.length ? shut[Math.floor(shut.length / 2)] : wall.cells[0];
    popups.push({ text: `+${cells * CELL_POINTS}`, c: at[0], r: at[1], life: POPUP_TIME });
    if (cleared) townCleared();
    updateStats();
}

function townCleared() {
    const points = townPoints(field);
    const rows = [
        [`Town ${run.town}`, points.town],
        [`Past the goal of ${field.goal}%`, points.over],
        ['Daylight left', points.daylight],
    ];
    run.score += points.town + points.over + points.daylight;

    if (run.town === TOWNS.length) {
        run.score += run.lives * LIFE_POINTS;
        rows.push(['Lives left', run.lives * LIFE_POINTS]);
        endJourney(true, rows);
        return;
    }
    const gift = run.town % TOWNS_PER_LIFE === 0 && run.lives < MAX_LIVES;
    if (gift) run.lives += 1;
    const next = run.town + 1;
    reachTown(next);
    if (!run.practice) saveRun({ town: next, score: run.score, lives: run.lives, over: false, won: false });
    state = 'cleared';
    showPanel({
        title: `${townName(run.town)} is built`,
        text: gift ? 'Three more towns stand, and you have a life back.' : '',
        sum: [...rows, ['Score', run.score]],
        verse: TOWNS[run.town - 1],
        buttons: [
            { id: 'btn-next', label: `On to ${townName(next)}`, act: () => { run.town = next; beginTown(); } },
            { id: 'btn-home', label: 'Menu', act: showHome },
        ],
    });
}

/** The journey is over, one way or another. A score for the list is held until it is signed. */
function endJourney(won, rows = []) {
    state = won ? 'won' : 'over';
    if (!run.practice) {
        if (rankOf(run.score) >= 0) saveRun({ town: run.town, score: run.score, lives: run.lives, over: true, won });
        else clearRun();
    }
    updateStats();
    showResult(won, rows);
}

function showResult(won, rows = []) {
    const rank = run.practice ? -1 : rankOf(run.score);
    const again = run.practice
        ? { id: 'btn-again', label: `Play ${townName(run.town)} again`, act: () => playTown(run.town) }
        : { id: 'btn-again', label: 'New journey', act: () => { signScore(); startJourney(); } };
    const place = rank >= 0 ? `${PLACES[rank]} score so far.` : '';
    showPanel({
        title: won ? 'All twelve towns are built' : 'The journey ends',
        text: won
            ? `The flocks are folded and the little ones are safe. The men of Gad and Reuben kept their word, and crossed the Jordan to help their brothers. ${place}`
            : `You came as far as ${townName(run.town)}. ${place}`,
        sum: [...rows, ['Score', run.score]],
        form: rank >= 0,
        verse: won ? TOWNS[TOWNS.length - 1] : null,
        buttons: [
            { ...again, plain: rank >= 0 },
            { id: 'btn-home', label: 'Menu', act: () => { signScore(); showHome(); } },
        ],
    });
}

/** Puts a held score in the list, under the name in the box. Does nothing the second time. */
function signScore() {
    const held = loadRun();
    if (!held || !held.over) return -1;
    const typed = $('name-input').value;
    const name = cleanName(typed);
    if (typed.trim()) store.set(NAME_KEY, name);
    clearRun();
    return addScore(name, held.score, held.town);
}

// ---------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------

let openedAt = 0;

/** Fills and opens the panel. Whatever a panel does not name is hidden. The first button is the main one. */
function showPanel({ title, text = '', sum = [], form = false, scores = null, towns = false, verse = null, buttons }) {
    $('overlay-title').textContent = title;
    $('overlay-text').textContent = text.trim();
    $('overlay-text').hidden = !text.trim();
    fillRows($('sum'), sum.map(([label, points]) => [{ head: label }, number(points)]));
    $('name-form').hidden = !form;
    if (form) $('name-input').value = store.get(NAME_KEY) || '';
    $('scores').hidden = !scores;
    if (scores) fillScores(scores.mine);
    $('towns').hidden = !towns;
    if (towns) fillTowns();
    $('overlay-verse').hidden = !verse;
    if (verse) {
        $('overlay-verse').children[0].textContent = verse.verse;
        $('overlay-verse').children[1].textContent = verse.ref;
    }
    $('buttons').replaceChildren(...buttons.map(({ id, label, act, plain }, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = id;
        button.textContent = label;
        if (i === 0 && !plain) button.className = 'primary';
        button.addEventListener('click', act);
        return button;
    }));
    $('overlay').hidden = false;
    $('overlay').scrollTop = 0;
    $('play').inert = true;
    openedAt = performance.now();
    $('overlay').firstElementChild.focus({ preventScroll: true });
}

function hidePanel() {
    $('overlay').hidden = true;
    $('play').inert = false;
}

function fillRows(table, rows) {
    table.hidden = !rows.length;
    table.tBodies[0].replaceChildren(...rows.map((cells) => {
        const tr = document.createElement('tr');
        for (const cell of cells) {
            const td = document.createElement(cell.head ? 'th' : 'td');
            if (cell.head) td.scope = 'row';
            td.textContent = cell.head || cell;
            tr.append(td);
        }
        return tr;
    }));
}

function fillScores(mine) {
    const list = loadScores();
    fillRows($('scores'), list.map((s, i) => [String(i + 1), s.name, number(s.score), s.town ? String(s.town) : '–']));
    if (mine >= 0) $('scores').tBodies[0].rows[mine].className = 'mine';
}

function fillTowns() {
    const reached = loadProgress();
    $('towns').replaceChildren(...TOWNS.map((town, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = i + 1 > reached;
        const small = document.createElement('small');
        small.textContent = `${town.ewes + town.lambs} sheep, ${town.goal}%`;
        button.append(`${i + 1}. ${town.name}`, small);
        button.addEventListener('click', () => playTown(i + 1));
        return button;
    }));
}

function showHome() {
    state = 'home';
    const saved = loadRun();
    const start = { id: 'btn-start', label: saved ? 'New journey' : 'Set out', act: startJourney };
    showPanel({
        title: 'Folds of Gilead',
        text: INTRO,
        verse: TOWNS[0],
        buttons: [
            ...(saved ? [{ id: 'btn-continue', label: `Continue at ${townName(saved.town)}`, act: continueJourney }] : []),
            start,
            { id: 'btn-towns', label: 'Towns', act: showTowns },
            { id: 'btn-scores', label: 'High scores', act: () => showScores() },
        ],
    });
}

function showTowns() {
    showPanel({
        title: 'Towns',
        text: 'Play any town you have reached. These games keep no score.',
        towns: true,
        buttons: [{ id: 'btn-home', label: 'Menu', act: showHome, plain: true }],
    });
}

function showScores(mine = -1) {
    const any = loadScores().length > 0;
    showPanel({
        title: 'High scores',
        text: any ? '' : 'No journeys yet. The best five will be kept here.',
        scores: any ? { mine } : null,
        buttons: [{ id: 'btn-home', label: 'Menu', act: showHome }],
    });
}

function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    pointing = false;
    const lost = run.score - run.begun;
    showPanel({
        title: 'Paused',
        text: run.practice ? '' : `${townName(run.town)} starts afresh if you leave for the menu${lost ? `, and its ${number(lost)} points so far are not kept` : ''}.`,
        buttons: [
            { id: 'btn-resume', label: 'Resume', act: resume },
            ...(run.practice ? [] : [{ id: 'btn-end', label: 'End the journey', act: () => endJourney(false) }]),
            { id: 'btn-home', label: 'Menu', act: showHome },
        ],
    });
}

function resume() {
    state = 'playing';
    hidePanel();
}

// ---------------------------------------------------------------------------
// The numbers above the pasture
// ---------------------------------------------------------------------------

function setText(id, text) {
    if ($(id).textContent !== text) $(id).textContent = text;
}

function updateStats() {
    const lives = run ? run.lives : START_LIVES;
    const percent = percentClosed(field);
    setText('town', `${field.number}/${TOWNS.length}`);
    setText('closed', `${Math.floor(percent)}%`);
    setText('daylight', String(daylightPoints(field)));
    setText('lives', String(lives));
    $('lives').classList.toggle('low', lives <= 1);
    setText('score', number(run ? run.score : 0));
    setText('goal-text', `${townName(field.number)}: close ${field.goal}%`);
    $('bar').value = percent;
    $('goal-mark').style.left = `${field.goal}%`;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

let carry = 0;                   // time not yet long enough for a step
let popups = [];

/** Runs the game on by this many seconds, in the fixed steps the rules expect. */
function tick(seconds) {
    carry += seconds;
    while (state === 'playing' && carry >= SIM_STEP) {
        carry -= SIM_STEP;
        const { wall } = field;
        const what = stepField(field);
        for (const p of popups) p.life -= SIM_STEP;
        if (what && what.type === 'fell') hurdleFell();
        else if (what) hurdleStood(what, wall);
    }
    if (state !== 'playing') {
        carry = 0;
        return;
    }
    popups = popups.filter((p) => p.life > 0);
    setText('daylight', String(daylightPoints(field)));
}

let lastFrame = 0;

function frame(now) {
    const dt = lastFrame ? Math.min(LONGEST_FRAME, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (autoStep) tick(dt);
    draw();
    window.requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

const ARROWS = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
};

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

function aimAt(c, r) {
    aim = { c: clamp(c, 1, COLS - 2), r: clamp(r, 1, ROWS - 2) };
}

const turn = () => { if (state === 'playing') axis = axis === 'v' ? 'h' : 'v'; };
const set = () => { if (state === 'playing') setHurdle(field, aim.c, aim.r, axis); };

function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const press = key === ' ' || key === 'Enter';
    if (state !== 'playing') {
        if (event.target.matches('input')) return;
        if ((key === 'p' || key === 'Escape') && state === 'paused' && !event.repeat) resume();
        if (press && (event.repeat || performance.now() - openedAt < KEY_GUARD)) event.preventDefault();
        else if (press && !event.target.matches('button')) {
            const main = $('buttons').querySelector('.primary');
            if (main) {
                event.preventDefault();
                main.click();
            }
        }
        return;
    }
    if (ARROWS[key]) {
        event.preventDefault();
        const [across, down] = ARROWS[key];
        if (tall) aimAt(aim.c + down, aim.r + across);
        else aimAt(aim.c + across, aim.r + down);
    } else if (press) {
        if (event.target.matches('button')) return;         // reached with Tab: it does what it says
        event.preventDefault();
        if (!event.repeat) set();
    } else if (!event.repeat) {
        if (key === 'x') turn();
        else if (key === 'p' || key === 'Escape') pause();
    }
}

let pointing = false;            // a finger or button went down on the pasture

/** Aims at the cell under the pointer. Returns false if it is off the pasture. */
function aimWith(event) {
    const box = canvas.getBoundingClientRect();
    const across = Math.floor(((event.clientX - box.left) / box.width) * (tall ? ROWS : COLS));
    const down = Math.floor(((event.clientY - box.top) / box.height) * (tall ? COLS : ROWS));
    const [c, r] = tall ? [down, across] : [across, down];
    aimAt(c, r);
    return inBounds(c, r);
}

canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    aimWith(event);
    if (event.button === 2) turn();
    if (event.button !== 0) return;
    pointing = true;
    canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => { if (event.isPrimary) aimWith(event); });
canvas.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || !pointing) return;
    pointing = false;
    if (aimWith(event)) set();
});
canvas.addEventListener('pointercancel', () => { pointing = false; });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

for (const [id, act] of [['btn-turn', turn], ['btn-pause', pause]]) {
    $(id).addEventListener('click', (event) => {
        if (event.detail > 0) $(id).blur();                 // pressed, not tabbed to: leave Space to the hurdles
        act();
    });
}
$('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    showScores(signScore());
});
window.addEventListener('keydown', onKeyDown);
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

const MARGIN = 22;               // room above and below; the touch layer asks for 20
const GAP = 8;
const SIDE_COLUMN = 164;         // the column beside the pasture and the gap before it
const LARGEST_CELL = 44;
const SMALLEST_CELL = 8;

let lastFit = '';

/** Sizes the pasture to the room there is. A new width can wrap the lines around it afresh, so look again after a change. */
function fitBoard() {
    for (let i = 0; i < 3 && fitOnce(); i++) { /* until nothing changes */ }
}

function fitOnce() {
    const play = $('play');
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    play.classList.toggle('side', side);
    let availW = innerWidth - 16;
    let availH = innerHeight - MARGIN;
    if (side) {
        availW -= SIDE_COLUMN;
    } else {
        for (const child of play.children) {
            if (child !== canvas && child.offsetHeight) availH -= child.offsetHeight + GAP;
        }
    }
    const flat = Math.min(availW / COLS, availH / ROWS);
    const upright = Math.min(availW / ROWS, availH / COLS);
    tall = upright > flat;
    cellSize = clamp(Math.floor(Math.max(flat, upright) * 4) / 4, SMALLEST_CELL, LARGEST_CELL);
    const width = cellSize * (tall ? ROWS : COLS);
    const height = cellSize * (tall ? COLS : ROWS);
    const dpr = window.devicePixelRatio || 1;
    const fit = `${width} ${height} ${side} ${dpr}`;
    if (fit === lastFit) return false;
    lastFit = fit;
    document.documentElement.style.setProperty('--w', `${width}px`);
    document.documentElement.style.setProperty('--h', `${height}px`);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ground = null;
    draw();
    return true;
}
window.addEventListener('resize', fitBoard);

// ---------------------------------------------------------------------------
// Drawing. All of it is in units where a cell is TILE wide, and in the order
// the screen shows: `across` and `down` swap a field position when `tall`.
// ---------------------------------------------------------------------------

const view = (a, b) => (tall ? [b, a] : [a, b]);

/** A number from 0 to 1 that is always the same for a cell. */
function grain(c, r, salt = 0) {
    const n = Math.sin(c * 127.1 + r * 311.7 + salt * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

let ground = null;               // everything that only changes with the land, drawn once
let groundOf = null;
let groundChanges = -1;

function drawGround() {
    ground = document.createElement('canvas');
    ground.width = canvas.width;
    ground.height = canvas.height;
    const g = ground.getContext('2d');
    const scale = canvas.width / ((tall ? ROWS : COLS) * TILE);
    g.scale(scale, scale);
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const [a, d] = view(c, r);
            g.save();
            g.translate(a * TILE, d * TILE);
            drawGrass(g, c, r);
            const kind = field.kind[r][c];
            if (kind === 'border' || kind === 'rock') drawStone(g, c, r, kind);
            else if (kind === 'pool') drawPool(g, c, r);
            else if (kind === 'vine') drawVine(g, c, r);
            else if (kind === 'town') drawTown(g, c, r);
            g.restore();
        }
    }
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const kind = field.kind[r][c];
            if (kind.startsWith('hurdle')) drawHurdle(g, c, r, kind.slice(-1), '#8a5a2b', '#5f3b18');
        }
    }
    groundOf = field;
    groundChanges = field.changes;
}

function drawGrass(g, c, r) {
    g.fillStyle = (c + r) % 2 ? '#8fb35c' : '#94b862';
    g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
    g.strokeStyle = 'rgba(70, 105, 40, 0.35)';
    g.lineWidth = 1;
    if (grain(c, r) < 0.4) {
        const x = 4 + grain(c, r, 1) * 14;
        const y = 9 + grain(c, r, 2) * 12;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 2, y - 5);
        g.moveTo(x, y);
        g.lineTo(x + 2, y - 6);
        g.stroke();
    }
}

function drawStone(g, c, r, kind) {
    g.fillStyle = kind === 'rock' ? '#7c7666' : '#8b8168';
    g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
    for (let i = 0; i < 4; i++) {
        const light = 62 + grain(c, r, i) * 14;
        g.fillStyle = `hsl(42, ${kind === 'rock' ? 8 : 18}%, ${light}%)`;
        g.beginPath();
        const stone = [(i % 2) * 12 + 1, Math.floor(i / 2) * 12 + 1, 10, 10];
        if (g.roundRect) g.roundRect(...stone, 3.5);
        else g.rect(...stone);                              // Safari before 16
        g.fill();
    }
}

function drawPool(g, c, r) {
    g.fillStyle = '#4f93b8';
    g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 1.5;
    const y = 6 + grain(c, r) * 12;
    g.beginPath();
    g.moveTo(5, y);
    g.quadraticCurveTo(9, y - 3, 12, y);
    g.quadraticCurveTo(15, y + 3, 19, y);
    g.stroke();
}

function drawVine(g, c, r) {
    g.fillStyle = '#7a5a36';
    g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
    for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 ? '#3f6b2f' : '#4f7f38';
        g.beginPath();
        g.arc(4 + grain(c, r, i) * 16, 4 + grain(c, r, i + 9) * 16, 5, 0, Math.PI * 2);
        g.fill();
    }
    g.fillStyle = '#6b3a78';
    for (const [x, y] of [[10, 12], [14, 12], [12, 16]]) {
        g.beginPath();
        g.arc(x, y, 2.4, 0, Math.PI * 2);
        g.fill();
    }
}

function drawTown(g, c, r) {
    g.fillStyle = '#e0c58a';
    g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
    if (grain(c, r, 5) < 0.45) {
        const tone = 84 + grain(c, r, 6) * 8;
        g.fillStyle = `hsl(38, 45%, ${tone - 16}%)`;
        g.fillRect(4, 5, 17, 16);
        g.fillStyle = `hsl(40, 55%, ${tone}%)`;
        g.fillRect(3, 3, 17, 6);
        g.fillStyle = '#6b4a2a';
        g.fillRect(9, 13, 5, 8);
    } else {
        g.fillStyle = 'rgba(120, 85, 35, 0.25)';
        g.fillRect(6 + grain(c, r, 7) * 10, 6 + grain(c, r, 8) * 10, 3, 2);
    }
}

/** One cell of hurdle: a post, and rails along the way it runs. */
function drawHurdle(g, c, r, way, rail, post) {
    const [a, d] = view(c, r);
    const upright = (way === 'v') !== tall;
    g.save();
    g.translate(a * TILE, d * TILE);
    const shade = 'rgba(40, 45, 15, 0.22)';
    // Running down the screen, a fence is seen end on: one rail, and the tops of its posts.
    const parts = upright
        ? [[shade, 12, 0, 8, TILE + 0.5], [rail, 9, 0, 6, TILE + 0.5], [post, 7, 6, 10, 13], [rail, 8.5, 7, 7, 5]]
        : [[shade, 0, 17, TILE + 0.5, 5], [rail, 0, 5, TILE + 0.5, 4], [rail, 0, 13, TILE + 0.5, 4], [post, 9, 2, 6, 19]];
    for (const [colour, ...box] of parts) {
        g.fillStyle = colour;
        g.fillRect(...box);
    }
    g.restore();
}

function drawAim() {
    if (state !== 'playing' || field.wall) return;
    const cells = reach(field, aim.c, aim.r, axis);
    ctx.save();
    if (cells.length) {
        const [a1, d1] = view(...cells[0]);
        const [a2, d2] = view(...cells[cells.length - 1]);
        ctx.fillStyle = 'rgba(255, 250, 225, 0.38)';
        ctx.fillRect(a1 * TILE, d1 * TILE, (a2 - a1 + 1) * TILE, (d2 - d1 + 1) * TILE);
    }
    const [a, d] = view(aim.c, aim.r);
    ctx.strokeStyle = cells.length ? '#fffbe8' : '#a4301c';
    ctx.lineWidth = 3;
    ctx.strokeRect(a * TILE + 1.5, d * TILE + 1.5, TILE - 3, TILE - 3);
    ctx.restore();
}

function drawSheep(one) {
    const [x, y] = view(one.x, one.y);
    const facing = view(one.vx, one.vy)[0] < 0 ? -1 : 1;
    const hop = calm.matches || state !== 'playing' ? 0 : Math.abs(Math.sin(field.time * 9 + one.radius)) * 2;
    const lamb = one.kind === 'lamb';
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(40, 55, 15, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, one.radius, one.radius * 1.1, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, -hop);
    const size = one.radius / 8;
    ctx.scale(facing * size, size);
    ctx.strokeStyle = '#3a3026';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (const leg of [-4, 3]) {
        ctx.moveTo(leg, 4);
        ctx.lineTo(leg, 9);
    }
    ctx.stroke();
    // Wool: a dark edge first, so it stands out on any ground.
    const puffs = [[-5, -1, 5], [0, -4, 5.5], [4, -1, 5], [-1, 2, 5.5]];
    for (const [grow, colour] of [[1.4, '#4a4233'], [0, lamb ? '#ffffff' : '#f4ecd8']]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (const [px, py, pr] of puffs) {
            ctx.moveTo(px + pr + grow, py);
            ctx.arc(px, py, pr + grow, 0, Math.PI * 2);
        }
        ctx.fill();
    }
    ctx.fillStyle = lamb ? '#6f5c4a' : '#3a3026';
    ctx.beginPath();
    ctx.ellipse(8.5, -3, 3.8, 3, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(5.5, -5.5, 2.4, 1.3, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(9, -3.8, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawPopups() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 22px "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffbe8';
    ctx.fillStyle = '#7a3d0c';
    for (const p of popups) {
        const [a, d] = view(p.c, p.r);
        const x = clamp((a + 0.5) * TILE, 40, (tall ? ROWS : COLS) * TILE - 40);
        const y = Math.max(30, (d + 0.5) * TILE - (calm.matches ? 0 : (POPUP_TIME - p.life) * 22));
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.strokeText(p.text, x, y);
        ctx.fillText(p.text, x, y);
    }
    ctx.restore();
}

function draw() {
    if (!ground || groundOf !== field || groundChanges !== field.changes) drawGround();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    const scale = canvas.width / ((tall ? ROWS : COLS) * TILE);
    ctx.scale(scale, scale);
    drawAim();
    if (field.wall) for (const [c, r] of field.wall.cells) drawHurdle(ctx, c, r, field.wall.axis, '#ffd766', '#c98a2b');
    for (const f of field.fallen) {
        ctx.globalAlpha = f.life / FLASH_TIME;
        for (const [c, r] of f.cells) drawHurdle(ctx, c, r, f.axis, '#d8452a', '#8e2413');
        ctx.globalAlpha = 1;
    }
    for (const s of field.sheep) drawSheep(s);
    drawPopups();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

adoptOldBest();
field = newField(1);             // a pasture to see behind the title
updateStats();
const unsigned = loadRun();
if (unsigned && unsigned.over) {
    run = { ...unsigned, practice: false };
    state = unsigned.won ? 'won' : 'over';
    showResult(unsigned.won);
} else {
    showHome();
}
fitBoard();
window.requestAnimationFrame(frame);
