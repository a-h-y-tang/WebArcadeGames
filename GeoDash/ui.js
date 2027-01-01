// Leaped over a Wall: fitting the window, the figures round the picture, the menus and the input.

const $ = (id) => document.getElementById(id);
const container = $('game-container');
const stage = $('stage');
const uiLayer = $('ui-layer');

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const number = (n) => n.toLocaleString('en-US');

/** Makes an element. `kids` are elements or text, so nothing typed by a player is ever read as HTML. */
function make(tag, { className, ...rest } = {}, ...kids) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    for (const [name, value] of Object.entries(rest)) el.setAttribute(name, value);
    el.append(...kids);
    return el;
}

// --- Fitting the window ----------------------------------------------------

// Under this width the figures do not fit on the picture's corners, and the phone layout takes over.
const COMPACT_STAGE_W = 560;
const BAND_TOP = 104, BAND_BOTTOM = 150; // room the phone layout needs above and below the picture
const CORNERS_W = 470;                   // the least width of window that has room for the figures in its corners
const MIN_UI_SCALE = 0.72;               // keeps the smallest figures just over 10 px
// The figures stop shrinking, so a narrow picture sheds buttons. All of them are on the pause menu.
const TIGHT_STAGE_W = 1000;              // drops practice and checkpoints
const VERY_TIGHT_STAGE_W = 700;          // leaves only Pause
const MOST_DOTS = 1920;

/** Fits the picture, at 16:9, into the window, and picks the layout of the figures to match. */
function layoutStage() {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const aspect = WORLD_W / WORLD_H;
    let w = Math.min(vw, vh * aspect);
    let h = w / aspect;
    let top = (vh - h) / 2;
    // The bands are taken from the height the picture leaves. A low window has none to spare, so there
    // the figures stay in the corners, of the window if the picture is small.
    const low = vw >= CORNERS_W && vh - h < BAND_TOP + BAND_BOTTOM;
    const compact = w < COMPACT_STAGE_W && !low;
    const small = w < COMPACT_STAGE_W && low;
    if (compact) {
        h = Math.min(h, Math.max(80, vh - BAND_TOP - BAND_BOTTOM));
        w = h * aspect;
        top = Math.min(BAND_TOP, Math.max(0, (vh - h) / 2));
    }
    const left = (vw - w) / 2;
    Object.assign(stage.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });

    const { classList } = document.body;
    classList.toggle('compact', compact);
    classList.toggle('wide', !compact);
    classList.toggle('portrait', vh > vw);
    classList.toggle('small', small);
    classList.toggle('short', compact && vh - top - h < 290);
    classList.toggle('tight', !compact && w < TIGHT_STAGE_W);
    classList.toggle('very-tight', !compact && w < VERY_TIGHT_STAGE_W);

    const layer = compact ? { left: 0, top: 0, w: vw, h: vh } : small ? { left: 0, top, w: vw, h } : { left, top, w, h };
    Object.assign(uiLayer.style, { left: `${layer.left}px`, top: `${layer.top}px`, width: `${layer.w}px`, height: `${layer.h}px` });
    uiLayer.style.setProperty('--stage-top', `${top}px`);
    uiLayer.style.setProperty('--stage-bottom', `${top + h}px`);
    document.documentElement.style.setProperty('--ui', String(compact ? 1 : Math.max(MIN_UI_SCALE, Math.min(1, w / WORLD_W))));

    // As many dots as the screen shows, in steps of 16 so that the height is whole.
    const dots = Math.min(MOST_DOTS, Math.ceil(w * (window.devicePixelRatio || 1) / 16) * 16);
    if (canvas.width !== dots) { canvas.width = dots; canvas.height = dots / aspect; }
}

// --- The figures -----------------------------------------------------------

const figures = { perc: $('perc'), best: $('best-perc'), attempts: $('attempts'), mode: $('mode-badge'), fill: $('progress-fill') };

/** Brings the figures of the run up to date. Called for every frame, so it touches only what has changed. */
function showRun() {
    const done = percent(state.run);
    const color = modeColor(state.run.mode);
    setText(figures.perc, `${done}%`);
    setText(figures.best, `${Math.max(game.levels[state.level.index].best, state.practice ? 0 : state.reached)}%`);
    setText(figures.attempts, String(state.attempts));
    setText(figures.mode, MODES[state.run.mode].label);
    if (figures.mode.dataset.color !== color) figures.mode.style.color = figures.mode.dataset.color = color;
    if (figures.fill.dataset.done !== String(done)) figures.fill.style.width = `${figures.fill.dataset.done = done}%`;
}

const showCoins = () => setText($('coin-count'), `COINS: ${purse()}`);

const levelTitle = (level) => (level.secret ? level.name : `LEVEL ${level.index + 1}: ${level.name}`);

function showLevel() {
    const { level } = state;
    setText($('biome-name'), levelTitle(level));
    container.style.setProperty('--level', level.color);
    container.style.backgroundColor = level.bg;
}

/** Asks for the first press, or takes the words away once the run has begun. */
function layPrompt() {
    $('center-prompt').hidden = state.status !== 'ready';
}

/** From the goal until the result, only the way out to the levels can be pressed. */
function lockControls(locked) {
    for (const id of ['pause-btn', 'shop-btn', 'achievements-btn', 'practice-btn', 'auto-chk-btn']) $(id).disabled = locked;
}

/** Puts the buttons that can be on or off in step with what they stand for. */
function showSwitches() {
    const { settings } = game;
    const set = (ids, label, on) => {
        for (const id of ids) {
            setText($(id), `${label}: ${on ? 'ON' : 'OFF'}`);
            $(id).setAttribute('aria-pressed', on);
        }
    };
    set(['practice-btn', 'pause-practice-btn'], 'PRACTICE', state.practice);
    set(['auto-chk-btn', 'pause-autochk-btn'], 'CHECKPOINTS', settings.checkpoints);
    set(['toggle-sound-btn'], 'SOUND', settings.sound);
    set(['toggle-particles-btn'], 'SPARKS', settings.sparks);
    set(['toggle-fps-btn'], 'SHOW FPS', settings.fps);
    $('practice-tools').hidden = !state.practice;
    document.body.classList.toggle('practising', state.practice);
    $('fps-counter').hidden = !settings.fps;
    const volume = Math.round(settings.volume * 100);
    $('vol-slider').value = volume;
    setText($('vol-display'), `${volume}%`);
}

let frames = 0, countedFrom = 0;
function countFrame(now) {
    frames++;
    if (now - countedFrom < 1000) return;
    setText($('fps-counter'), `FPS: ${frames}`);
    frames = 0;
    countedFrom = now;
}

// Notes come one at a time, so that two trophies at once are both seen.
const notes = [];
function toast(title, more = '', passing = false) {
    notes.push({ title, more, passing });
    if (notes.length === 1) showNote();
}
/** A note about what was just pressed. Only the latest waits its turn, and the same one is not said twice. */
function hint(title, more) {
    if (notes.length && notes[0].title === title && notes[0].more === more) return;
    const waiting = notes.findIndex((n, i) => i > 0 && n.passing);
    if (waiting > 0) notes.splice(waiting, 1);
    toast(title, more, true);
}
function showNote() {
    const { title, more } = notes[0];
    $('toast').replaceChildren(make('strong', {}, title), make('span', {}, more));
    $('toast').classList.add('shown');
    setTimeout(() => {
        $('toast').classList.remove('shown');
        setTimeout(() => { notes.shift(); if (notes.length) showNote(); }, 400);
    }, notes.length > 1 ? 1800 : 3200);
}

let bestTimer = 0;
function showBest(percentage) {
    setText($('new-best-value'), `${percentage}%`);
    $('new-best-banner').classList.add('shown');
    tone(900, 'sine', 0.2);
    clearTimeout(bestTimer);
    bestTimer = setTimeout(() => $('new-best-banner').classList.remove('shown'), 2500);
}

// --- Menus -----------------------------------------------------------------

const OVERLAYS = { level: 'level-select', pause: 'pause', shop: 'shop', achievements: 'achievements', settings: 'settings', stats: 'stats', scores: 'scores', clear: 'clear' };
const FILL = { level: fillLevels, shop: fillShop, achievements: fillTrophies, stats: fillStats, scores: fillScores };

/** The open menu, or null while the level is in view. */
let menu = null;
/** Where the shop, trophies and the like were opened from: 'level', 'pause', or null for the level in view. */
let cameFrom = null;

function showMenu(name) {
    menu = name;
    for (const [key, id] of Object.entries(OVERLAYS)) $(`${id}-overlay`).hidden = key !== name;
    uiLayer.inert = true;
    if (FILL[name]) FILL[name]();
    // The menu takes the keys, but no button in it does, so a press meant for the run does nothing.
    $(`${OVERLAYS[name]}-overlay`).focus({ preventScroll: true });
}

function closeMenus() {
    menu = null;
    for (const id of Object.values(OVERLAYS)) $(`${id}-overlay`).hidden = true;
    uiLayer.inert = false;
    if (document.activeElement) document.activeElement.blur();
}

let listScroll = 0;

/** Opens a menu that leads back to where it was opened from. */
function visit(name) {
    if (menu === 'level') listScroll = $('level-list-wrapper').scrollTop;
    if (menu) cameFrom = menu;
    else if (state.status === 'ready') cameFrom = null;
    else if (pause()) cameFrom = 'pause';
    else return;
    showMenu(name);
}

function goBack() {
    if (cameFrom) showMenu(cameFrom); else closeMenus();
    if (menu === 'level') $('level-list-wrapper').scrollTop = listScroll;
}

/** Opens the list of levels with this one in view. */
function showLevels(index) {
    showMenu('level');
    const list = $('level-list');
    $('level-list-wrapper').scrollTop = list.children[index].offsetTop - list.children[0].offsetTop - 70;
}

/** Stops the clock. False if there is nothing to stop. */
function pause() {
    if (state.status === 'arriving' || state.status === 'won') return false;
    state.paused = true;
    state.holding = false;
    return true;
}

function togglePause() {
    if (menu === 'pause') {
        state.paused = false;
        state.holding = state.status === 'running' && isHeld();
        closeMenus();
    }
    else if (!menu && pause()) showMenu('pause');
}

/** The level to go on with: the first that is not cleared. */
const nextToClear = () => Math.max(0, game.levels.findIndex((l, i) => l.best < 100 && game.open[i]));

function fillLevels() {
    const next = nextToClear();
    setText($('continue-btn'), LEVELS[next].secret ? '▶ PLAY A HIDDEN LEVEL' : `▶ PLAY LEVEL ${next + 1}`);
    $('level-list').replaceChildren(...LEVELS.map((level, i) => {
        const record = game.levels[i], open = game.open[i];
        const badge = (earned, kind, title) => make('span', { className: `badge ${earned ? kind : ''}`, title, role: 'img', 'aria-label': `${title}: ${earned ? 'yes' : 'not yet'}` });
        const { coins, clear } = level.lock || {};
        const card = make('button', { type: 'button', className: `level-card interactive-btn${level.secret ? ' secret' : ''}${open ? '' : ' locked'}`, 'data-level': i, style: `--level: ${level.color}` },
            make('span', { className: 'card-left' },
                make('span', { className: 'card-title' }, level.secret ? level.name : `${i + 1}. ${level.name}`),
                make('span', { className: 'card-stats' }, level.ref, open ? '' : ` · LOCKED · ${coins ? `Needs ${coins} coins` : `Clear Level ${clear}`}`)),
            make('span', { className: 'card-right' },
                make('span', { className: 'card-score' }, `${record.best}%`),
                make('span', { className: 'badges-wrapper' },
                    badge(record.best === 100, 'complete', 'Cleared'),
                    badge(record.unaided, 'nochk', 'Cleared without going back to a checkpoint'),
                    badge(record.practised, 'prac', 'Cleared in practice'))));
        return card;
    }));
}

let shopTab = 'skins';
function fillShop() {
    setText($('shop-coin-display'), `COINS: ${number(game.coins)}`);
    $('shop-tabs').replaceChildren(...Object.entries(SHOP_TABS).map(([tab, label]) => (
        make('button', { type: 'button', className: 'shop-tab-btn', 'data-tab': tab, 'aria-pressed': tab === shopTab }, label))));
    $('shop-list').replaceChildren(...SHOP[shopTab]
        .filter((item) => !item.hidden || game.owned[shopTab].includes(item.id))
        .map((item) => {
            const owned = game.owned[shopTab].includes(item.id), worn = game.worn[shopTab] === item.id;
            const short = !owned && game.coins < item.cost;
            return make('div', { className: 'shop-card' }, make('strong', {}, item.name),
                make('button', { type: 'button', className: 'shop-btn-action', 'data-item': item.id, 'aria-pressed': worn, ...(short && { 'aria-disabled': true }) },
                    worn ? 'WEARING' : owned ? 'WEAR' : `BUY · ${item.cost}`));
        }));
}

function buyOrWear(id) {
    const item = SHOP[shopTab].find((i) => i.id === id);
    if (!game.owned[shopTab].includes(id)) {
        if (game.coins < item.cost) {
            hint(`${item.cost - game.coins} more coins needed`, 'There are three in every level.');
            tone(180, 'sawtooth', 0.2);
            return;
        }
        game.coins -= item.cost;
        game.owned[shopTab].push(id);
        tone(900, 'sine', 0.2);
    }
    game.worn[shopTab] = id;
    keep();
    showCoins();
    fillShop();
    document.querySelector(`[data-item="${id}"]`).focus({ preventScroll: true });
}

function fillTrophies() {
    $('achievements-list').replaceChildren(...TROPHIES.map(({ id, name, desc, reward }) => {
        const won = game.trophies.includes(id);
        const hide = id === 'hacker' && !won;
        return make('div', { className: `shop-card trophy${won ? ' won' : ''}` },
            make('span', {}, make('strong', {}, name), make('span', { className: 'card-stats' }, hide ? '???' : desc, won ? '' : ` +${reward} coins`)),
            make('span', { className: 'mark', role: 'img', 'aria-label': won ? 'Won' : 'Not yet won' }, won ? '✓' : '🔒'));
    }));
}

function fillStats() {
    setText($('stat-coins'), number(game.coins));
    setText($('stat-jumps'), number(game.leaps));
    setText($('stat-deaths'), number(game.falls));
    setText($('stat-levels'), `${game.levels.filter((l) => l.best === 100).length} / ${LEVELS.length}`);
}

/** The top five as a table, with the row at `mine` marked. */
function scoreTable(mine = -1) {
    const list = loadScores();
    return make('table', { className: 'score-table' },
        make('thead', {}, make('tr', {}, ...['#', 'Name', 'Score', 'Level'].map((h) => make('th', { scope: 'col' }, h)))),
        make('tbody', {}, ...list.map((s, i) => make('tr', { className: i === mine ? 'mine' : '' },
            ...[String(i + 1), s.name, number(s.score), LEVELS[s.level - 1].secret ? 'Hidden' : String(s.level)].map((t) => make('td', {}, t))))));
}

function fillScores() {
    const any = loadScores().length > 0;
    $('scores-list').replaceChildren(any ? scoreTable() : make('p', {}, 'No scores yet. Clear a level, outside practice, to set the first.'));
}

/** What the clear was worth, and a place to sign it if it is one of the best five. */
function showResult() {
    const { level, result } = state;
    const { points, coins, practice, place } = result;
    setText($('clear-title'), practice ? 'PRACTICE CLEAR' : 'LEVEL CLEAR');
    setText($('clear-level'), `${levelTitle(level)} (${level.ref})`);
    const rows = practice
        ? [['Coins caught', String(coins)]]
        : [['Level', number(points.clear)], [`Coins caught: ${coins}`, number(points.coins)],
            ['No checkpoint needed', number(points.unaided)], [`Falls: ${state.attempts - 1}`, number(points.falls)]];
    $('clear-lines').replaceChildren(...rows.map(([what, n]) => make('div', {}, make('span', {}, what), make('span', {}, n))));
    setText($('clear-total'), practice ? 'Practice has no score.' : number(points.total));
    const ranked = !practice && place >= 0;
    $('name-form').hidden = !ranked;
    $('name-input').value = loadName();
    $('clear-scores').replaceChildren(...(ranked ? [scoreTable(place)] : []));
    const next = level.index + 1;
    $('clear-next-btn').hidden = practice || next >= LEVELS.length || !game.open[next];
    showMenu('clear');
}

/** Goes on from the result. A name that was typed but not saved still counts. */
function leaveResult(go) {
    if (!$('name-form').hidden && $('name-input').value.trim()) signScore();
    go();
}

function signScore() {
    const { place, points } = state.result;
    saveName($('name-input').value);
    renameScore(place, points.total, $('name-input').value);
    $('name-form').hidden = true;
    $('clear-scores').replaceChildren(scoreTable(place));
    $('clear-overlay').focus({ preventScroll: true });
}

// --- The run's one control -------------------------------------------------

/** What is pressed just now: keys, 'mouse' and 'touch'. A pause or a fall lets go of the run, not of these. */
const held = new Set();
const isHeld = () => held.size > 0;

function pressDown(by = 'script') {
    wakeSound();
    if (menu || state.paused) return;
    held.add(by);
    if (state.status === 'ready') { state.status = 'running'; layPrompt(); }
    if (state.status !== 'running' && state.status !== 'hurt') return;
    state.holding = true;
    press(state.run);
}

function letGo(by = 'script') {
    held.delete(by);
    state.holding = state.holding && isHeld();
}

const isLeapKey = (e) => e.code === 'Space' || e.code === 'ArrowUp' || e.key === ' ' || e.key === 'ArrowUp';

/** The letter on a key: as the keyboard is set, or by its place where the letters are not Latin. */
const letterOf = (e) => (/^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : (e.code || '').replace('Key', ''));

function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const letter = letterOf(e);
    if (e.key === 'Escape') {
        if (e.repeat) return;
        if (menu === 'pause' || !menu) togglePause();
        else if (menu === 'clear') leaveResult(leaveLevel);
        else if (menu !== 'level') goBack();
        return;
    }
    if (menu) {
        // A key held since the run must not go on to press a button here.
        if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
        if (menu === 'pause' && !e.repeat && letter === 'P') togglePause();
        return;
    }
    if (isLeapKey(e)) {
        e.preventDefault(); // neither scrolls nor presses the button last clicked
        if (!e.repeat) pressDown(e.code || e.key);
    } else if (e.repeat) {
        return;
    } else if (letter === 'P') togglePause();
    else if (letter === 'Z') addMark();
    else if (letter === 'X') removeMark();
}

const isControl = (target) => target instanceof Element && !!target.closest('.interactive-btn, .overlay, button, input');

function listenForPresses() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', (e) => { if (isLeapKey(e)) letGo(e.code || e.key); });
    // The whole window is the control, so the space round the picture counts as well.
    container.addEventListener('mousedown', (e) => { if (e.button === 0 && !isControl(e.target)) pressDown('mouse'); });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) letGo('mouse'); });
    container.addEventListener('touchstart', (e) => {
        if (isControl(e.target)) return;
        e.preventDefault(); // no mouse events after it, and no scrolling
        pressDown('touch');
    }, { passive: false });
    // A thumb that lifts while the other still presses does not let go.
    const lifted = (e) => { if (![...e.touches].some((t) => !isControl(t.target))) letGo('touch'); };
    window.addEventListener('touchend', lifted);
    window.addEventListener('touchcancel', lifted);
}

/** Nobody is looking: keep what has been done, and wait. */
function stepAway() {
    held.clear();
    state.holding = false;
    if (state.status === 'ready') return;
    keepBest();
    keep();
    if (!menu) togglePause();
}

// --- Buttons ---------------------------------------------------------------

let brandClicks = 0;
function clickBrand() {
    if (++brandClicks < 5) { tone(300 + brandClicks * 80, 'sine', 0.05); return; }
    brandClicks = 0;
    game.coins += 50;
    if (!game.owned.skins.includes('tangdev')) {
        game.owned.skins.push('tangdev');
        award('hacker');
        toast('👑 A hidden look', 'It is in the shop now. +50 coins');
    } else {
        toast('You found it again!', '+50 coins');
    }
    keep();
    showCoins();
    checkTrophies();
}

const switchSetting = (name) => () => { game.settings[name] = !game.settings[name]; keep(); showSwitches(); wakeSound(); };
const switchPractice = () => { setPractice(!state.practice); showSwitches(); };
const switchCheckpoints = () => { setCheckpoints(!game.settings.checkpoints); showSwitches(); };

const BUTTONS = {
    hamburger: leaveLevel,
    'pause-btn': togglePause, 'pause-resume-btn': togglePause, 'pause-exit-btn': leaveLevel,
    'practice-btn': switchPractice, 'pause-practice-btn': switchPractice,
    'auto-chk-btn': switchCheckpoints, 'pause-autochk-btn': switchCheckpoints,
    'mark-btn': addMark, 'unmark-btn': removeMark,
    'shop-btn': () => visit('shop'), 'pause-shop-btn': () => visit('shop'), 'level-select-shop-btn': () => visit('shop'),
    'achievements-btn': () => visit('achievements'), 'pause-achievements-btn': () => visit('achievements'), 'level-select-achievements-btn': () => visit('achievements'),
    'level-select-stats-btn': () => visit('stats'), 'level-select-settings-btn': () => visit('settings'), 'level-select-scores-btn': () => visit('scores'),
    'close-shop': goBack, 'close-achievements': goBack, 'close-settings': goBack, 'close-stats': goBack, 'close-scores': goBack,
    'continue-btn': () => openLevelAt(nextToClear()),
    'clear-next-btn': () => leaveResult(() => openLevelAt(state.level.index + 1)),
    'clear-again-btn': () => leaveResult(() => openLevelAt(state.level.index)),
    'clear-levels-btn': () => leaveResult(leaveLevel),
    'toggle-sound-btn': switchSetting('sound'), 'toggle-particles-btn': switchSetting('sparks'), 'toggle-fps-btn': switchSetting('fps'),
    'rotate-hint': () => document.body.classList.add('hint-dismissed'),
    'tang-brand-signature': clickBrand,
};

function listenForButtons() {
    for (const [id, act] of Object.entries(BUTTONS)) {
        $(id).addEventListener('click', () => {
            wakeSound();
            act();
            if (!menu) $(id).blur(); // the next Space is for the run
        });
    }
    $('level-list').addEventListener('click', (e) => {
        const card = e.target.closest('.level-card');
        if (!card) return;
        wakeSound();
        const index = Number(card.dataset.level);
        if (game.open[index]) { openLevelAt(index); return; }
        const { coins, clear } = LEVELS[index].lock;
        hint('Still locked', coins ? `Have ${coins} coins at once to open it.` : `Clear Level ${clear} to open it.`);
        tone(140, 'sawtooth', 0.2);
    });
    $('shop-tabs').addEventListener('click', (e) => {
        const tab = e.target.closest('[data-tab]');
        if (!tab) return;
        shopTab = tab.dataset.tab;
        fillShop();
        document.querySelector(`[data-tab="${shopTab}"]`).focus({ preventScroll: true });
    });
    $('shop-list').addEventListener('click', (e) => {
        const item = e.target.closest('[data-item]');
        if (item) buyOrWear(item.dataset.item);
    });
    $('name-form').addEventListener('submit', (e) => { e.preventDefault(); signScore(); });
    $('vol-slider').addEventListener('input', (e) => {
        game.settings.volume = e.target.value / 100;
        setText($('vol-display'), `${e.target.value}%`);
    });
    $('vol-slider').addEventListener('change', () => { keep(); wakeSound(); tone(520, 'sine', 0.2); });
}

// --- Start -----------------------------------------------------------------

window.addEventListener('resize', layoutStage);
window.addEventListener('blur', stepAway);
window.addEventListener('pagehide', stepAway);
// Another window of the game has saved: take up what it did, rather than undo it with the next save.
window.addEventListener('storage', (e) => {
    if (e.key !== SAVE_KEY) return;
    Object.assign(game, loadProgress(SHOP, TROPHIES));
    showSwitches();
    showCoins();
    if (FILL[menu]) FILL[menu]();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stepAway(); });
listenForPresses();
listenForButtons();
layoutStage();
openLevelAt(0);
showSwitches();
checkTrophies();
showLevels(nextToClear());
requestAnimationFrame((now) => { last = now; frame(now); });
