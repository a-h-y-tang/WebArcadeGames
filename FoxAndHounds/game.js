// ---------------------------------------------------------------------------
// The Little Foxes: turns, menus, drawing and input. The rules, the solution
// and the twelve nights are in rules.js.
//
// The state is global so that the tests can set it up and read it directly.
// ---------------------------------------------------------------------------

const SKILLS = {
    gentle: { slips: 0.35 },
    steady: { slips: 0.12 },
    perfect: { slips: 0 },
};
const SAVE_KEY = 'the-little-foxes';
const RESULT_DELAY = 1000;                  // the last position is seen before the message covers it
const MIN_SIZE = 200, MAX_SIZE = 760, SIDE_COLUMN = 230, GAP = 8;

const el = id => document.getElementById(id);
const canvas = el('canvas'), ctx = canvas.getContext('2d');
const wrap = el('wrap'), stage = el('stage'), overlay = el('overlay');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let { fox, hounds, turn } = startPosition();
let state = 'idle';             // 'idle' | 'playing' | 'fox' | 'hounds' (the last two name the winner)
let you = 'hounds';             // 'fox' | 'hounds' | 'both'
let mode = { night: 1 };        // { night } or { night: null, skill }
let past = [];                  // the position before each move
let selected = null;            // the piece picked up
let hint = null;                // { from, to }
let helps = 0;                  // hints and undos this game
let missed = '';                // said when the hounds had to miss their turn
let menuOpen = true;            // a screen is covering the board
let replyDelay = 550;
let replyTimer = 0, resultTimer = 0;
let cursor = null;              // the keyboard's square, shown once an arrow is used

// ---------------------------------------------------------------------------
// Saved progress
// ---------------------------------------------------------------------------

function loadProgress() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* damaged or blocked: start afresh */ }
    const stars = [];
    if (Array.isArray(saved?.stars)) {
        for (const s of saved.stars.slice(0, NIGHTS.length)) {
            if (![1, 2, 3].includes(s)) break;
            stars.push(s);
        }
    }
    return {
        stars,                  // one entry for each night won, in order
        side: ['hounds', 'fox', 'both'].includes(saved?.side) ? saved.side : 'hounds',
        skill: Object.keys(SKILLS).includes(saved?.skill) ? saved.skill : 'steady',
    };
}

function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* play on without saving */ }
}

const progress = loadProgress();
const nextNight = () => Math.min(progress.stars.length + 1, NIGHTS.length);

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

function position() {
    return { fox: { ...fox }, hounds: hounds.map(h => ({ ...h })), turn };
}

function setPieces(pos) {
    ({ fox, hounds, turn } = pos);
}

const legalMovesFrom = (r, c) => stepsFrom(position(), r, c);
const yourTurn = () => state === 'playing' && !menuOpen && (you === 'both' || turn === you);

function begin(pos) {
    cancelReply();
    clearTimeout(resultTimer);
    setPieces(pos);
    state = 'playing';
    past = [];
    helps = 0;
    cursor = null;
    closeOverlay();
    takeTurn();
}

function startNight(n) {
    mode = { night: n, skill: null };
    you = NIGHTS[n - 1].you;
    begin(nightPosition(n));
}

function startFree(side, skill) {
    mode = { night: null, skill };
    you = side;
    begin(startPosition());
}

function restart() {
    if (state === 'idle') return;
    if (mode.night) startNight(mode.night); else startFree(you, mode.skill);
}

/** Tidies up after any change of position, and sets the computer going if it is its turn. */
function takeTurn() {
    hint = null;
    slides.clear();
    // The fox is only one piece, so it never needs picking up.
    selected = state === 'playing' && turn === 'fox' && you !== 'hounds' ? { ...fox } : null;
    scheduleReply();
    render();
}

function cancelReply() {
    clearTimeout(replyTimer);
}

function scheduleReply() {
    cancelReply();
    if (state === 'playing' && !menuOpen && you !== 'both' && turn !== you) replyTimer = setTimeout(reply, replyDelay);
}

function reply() {
    if (state !== 'playing' || turn === you) return;
    const slips = mode.night ? NIGHTS[mode.night - 1].slips : SKILLS[mode.skill].slips;
    const move = computerMove(position(), slips);
    tryMove(move.from, move.to);
}

const squareName = ({ r, c }) => 'abcdefgh'[c] + (N - r);

/** Makes a move for the side to move. Returns false, changing nothing, if it is not allowed. */
function tryMove(from, to) {
    if (state !== 'playing') return false;
    const before = position();
    const move = movesFor(before).find(m => m.from.r === from.r && m.from.c === from.c && m.to.r === to.r && m.to.c === to.c);
    if (!move) return false;

    const after = afterMove(before, move);
    past.push(before);
    setPieces(after);
    missed = before.turn === 'fox' && after.turn === 'fox' ? 'The hounds have no move, so they miss a turn.' : '';
    const winner = winnerOf(after);
    if (winner) state = winner;
    takeTurn();
    const piece = before.turn === 'fox' ? 'fox' : before.hounds.findIndex(h => h.r === from.r && h.c === from.c);
    slide(piece, [move.from, move.to], 170);
    if (winner) finish(winner);
    el('announce').textContent = `${before.turn === 'fox' ? 'Fox' : `Hound ${squareName(from)}`} to ${squareName(to)}. ${winner ? resultTitle() : missed}`;
    return true;
}

function finish(winner) {
    if (winner === 'fox' && fox.r > 0) slide('fox', wayHome(), 130);
    if (mode.night && winner === you) {
        const i = mode.night - 1;
        if (i <= progress.stars.length) {
            progress.stars[i] = Math.max(progress.stars[i] || 0, starsFor(helps));
            saveProgress();
        }
    }
    clearTimeout(resultTimer);
    resultTimer = setTimeout(showResult, RESULT_DELAY);
}

const starsFor = n => (n === 0 ? 3 : n <= 2 ? 2 : 1);

/** Where the fox is drawn running once nothing can stop it. The rows above are empty. */
function wayHome() {
    const path = [past[past.length - 1].fox, { ...fox }];
    for (let { r, c } = fox, dc = 1; r > 0; dc = -dc) {
        if (!inBounds(r - 1, c + dc)) dc = -dc;
        r--; c += dc;
        path.push({ r, c });
    }
    return path;
}

/** How far back Undo goes: to before your last move. -1 when you have not moved. */
function lastOwnMove() {
    return past.findLastIndex(p => you === 'both' || p.turn === you);
}

function goBackTo(i) {
    setPieces(past[i]);
    past.length = i;
    state = 'playing';
    missed = '';
    helps++;
    clearTimeout(resultTimer);
    closeOverlay();
    takeTurn();
}

function undo() {
    if (state === 'idle' || (menuOpen && state === 'playing')) return;
    const i = lastOwnMove();
    if (i >= 0) goBackTo(i);
}

function showHint() {
    if (!yourTurn() || hint) return;
    hint = bestMove(position());
    selected = { ...hint.from };
    helps++;
    render();
}

/** Your last move that turned a won game into a lost one, or null. */
function turningPoint() {
    if (you === 'both') return null;
    const line = [...past, position()];
    let found = null, moveNo = 0;
    for (let i = 0; i < past.length; i++) {
        if (line[i].turn !== you) continue;
        moveNo++;
        const after = i + 1 === past.length ? state : favours(line[i + 1]);
        if (favours(line[i]) === you && after !== you) found = { index: i, moveNo };
    }
    return found;
}

// ---------------------------------------------------------------------------
// Screens over the board
// ---------------------------------------------------------------------------

function closeOverlay() {
    menuOpen = false;
    overlay.classList.remove('visible');
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
}

/** `start` and `back` are { label, go }; either can be left out. */
function openOverlay({ title, stars = '', verse = '', text = '', show = null, start = null, back = null, free = false }) {
    cancelReply();
    clearTimeout(resultTimer);
    menuOpen = true;
    el('overlay-title').textContent = title;
    el('overlay-stars').textContent = stars;
    el('overlay-verse').textContent = verse;
    el('overlay-text').textContent = text;
    el('nights').hidden = show !== 'nights';
    el('free').hidden = show !== 'free';
    for (const [id, choice] of [['btn-start', start], ['btn-back', back]]) {
        el(id).hidden = !choice;
        el(id).textContent = choice?.label || '';
        el(id).onclick = choice?.go || null;
    }
    el('btn-free').hidden = !free;
    overlay.classList.add('visible');
    render();
    [el('btn-start'), el('btn-back')].find(b => !b.hidden)?.focus({ preventScroll: true });
}

function showTitle() {
    openOverlay({
        title: 'The Little Foxes',
        verse: '“Take us the foxes, the little foxes, that spoil the vines: for our vines have tender grapes.” — Song of Solomon 2:15',
        text: 'Four hounds guard the vineyard. They step only forward, and win by closing the fox in. The fox steps any way, and wins by getting past them. Play both sides over twelve nights.',
        start: { label: progress.stars.length ? 'Continue' : 'Begin', go: () => startNight(nextNight()) },
        free: true,
    });
}

/** Leaves a menu for whatever was behind it. */
function closeMenu() {
    if (state === 'idle') return showTitle();
    if (state !== 'playing') return showResult();
    closeOverlay();
    scheduleReply();
    render();
}

function showNights() {
    el('nights').replaceChildren(...NIGHTS.map((night, i) => {
        const b = document.createElement('button');
        const stars = progress.stars[i] || 0;
        b.type = 'button';
        b.disabled = i > progress.stars.length;
        b.classList.toggle('now', mode.night === i + 1);
        b.setAttribute('aria-label', `Night ${i + 1}, ${night.name}, as the ${night.you}, ${stars} stars`);
        b.innerHTML = `${i + 1}<small>${stars ? '★'.repeat(stars) : night.you === 'fox' ? 'Fox' : 'Hounds'}</small>`;
        b.onclick = () => startNight(i + 1);
        return b;
    }));
    openOverlay({ title: 'Twelve nights', show: 'nights', back: { label: 'Back', go: closeMenu }, free: true });
}

function showFree() {
    const { side, skill } = progress;
    for (const b of document.querySelectorAll('#free button')) {
        b.setAttribute('aria-pressed', String(b.dataset.side ? b.dataset.side === side : b.dataset.skill === skill));
        if (b.dataset.skill) b.disabled = side === 'both';
    }
    const other = side === 'fox' ? 'hounds' : 'fox';
    openOverlay({
        title: 'Free game',
        show: 'free',
        text: side === 'both' ? 'Two players share the board. The fox moves first.'
            : skill === 'gentle' ? `The ${other} often moves without thinking.`.replace('hounds often moves', 'hounds often move')
                : skill === 'steady' ? `The ${other} slips up now and then.`.replace('hounds slips', 'hounds slip')
                    : side === 'fox' ? 'Perfect hounds cannot be beaten from the opening. See how long you can last.'
                        : 'The fox takes any gap you leave. Leave none, and you win.',
        start: { label: 'Play', go: () => startFree(progress.side, progress.skill) },
        back: { label: 'Back', go: closeMenu },
    });
}

function resultTitle() {
    if (you === 'both') return state === 'fox' ? 'The fox wins!' : 'The hounds win!';
    if (state === 'hounds') return you === 'hounds' ? 'The fox is caught!' : 'The hounds closed in';
    return you === 'fox' ? 'Through to the vines!' : 'The fox got through';
}

function showResult() {
    const night = mode.night && NIGHTS[mode.night - 1];
    const again = { label: night ? 'Try again' : 'Play again', go: restart };
    if (you === 'both' || (state === you && !night)) {
        openOverlay({ title: resultTitle(), start: again, free: true });
    } else if (state === you) {
        const stars = starsFor(helps);
        const last = mode.night === NIGHTS.length && progress.stars.length === NIGHTS.length;
        openOverlay({
            title: last ? 'All twelve nights won!' : resultTitle(),
            stars: '★'.repeat(stars) + '☆'.repeat(3 - stars),
            verse: `“${night.verse}” — ${night.ref}`,
            text: stars === 3 ? '' : 'Win without a hint or an undo for three stars.',
            start: mode.night < NIGHTS.length
                ? { label: 'Next night', go: () => startNight(mode.night + 1) }
                : { label: 'Choose a night', go: showNights },
            back: stars === 3 ? null : { label: 'Play again', go: restart },
        });
    } else {
        const turned = turningPoint();
        openOverlay({
            title: resultTitle(),
            text: turned ? `Your move ${turned.moveNo} let it slip. Until then you could still have won.`
                : 'The hounds never left a way through.',
            start: again,
            back: turned && { label: `Back to move ${turned.moveNo}`, go: () => goBackTo(turned.index) },
            free: !night,
        });
    }
}

// ---------------------------------------------------------------------------
// Words around the board
// ---------------------------------------------------------------------------

function tipText() {
    if (state !== 'playing') return '';
    if (hint) {
        const lost = favours(position()) !== turn;
        return lost ? 'Hint: there is no sure win now. This holds out best.' : 'Hint: this keeps the win in reach.';
    }
    if (missed) return missed;
    const tip = mode.night && NIGHTS[mode.night - 1].tip;
    if (tip && past.length < 3) return tip;
    if (you !== 'both' && turn !== you) return turn === 'fox' ? 'The fox is moving…' : 'The hounds are moving…';
    if (turn === 'fox') return 'Choose where the fox goes.';
    return selected ? 'Choose where it goes.' : 'Choose a hound.';
}

function render() {
    const names = { fox: 'Fox', hounds: 'Hounds', both: 'Both' };
    const night = mode.night && NIGHTS[mode.night - 1];
    el('where').textContent = night ? `${mode.night} / ${NIGHTS.length}` : 'Free';
    el('side').textContent = names[you];
    el('turn').textContent = state === 'playing' ? names[turn] : '—';
    el('helps').textContent = helps;
    el('board-name').textContent = night ? `${night.name} · ${night.ref}`
        : you === 'both' ? 'Two players' : `${mode.skill[0].toUpperCase()}${mode.skill.slice(1)} ${you === 'fox' ? 'hounds' : 'fox'}`;
    el('tip').textContent = tipText();
    el('btn-undo').disabled = (menuOpen && state === 'playing') || state === 'idle' || lastOwnMove() < 0;
    el('btn-hint').disabled = !yourTurn();
    el('btn-restart').disabled = state === 'idle';
    draw(performance.now());
}

// ---------------------------------------------------------------------------
// Size. The canvas is a square of `viewSize` CSS pixels, as large as the window
// allows once everything around it has its room.
// ---------------------------------------------------------------------------

let viewSize = 400, lastFit = '';
let ground = null;              // the board without pieces, drawn once for each size

function fitBoard() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 640;
    wrap.classList.toggle('side', side);
    const pad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    let availW = innerWidth - 16;
    let availH = innerHeight - pad - 16;
    if (side) {
        availW -= SIDE_COLUMN + 16;
    } else {
        for (const child of wrap.children) {
            const cs = getComputedStyle(child);
            if (child === stage || cs.display === 'none' || cs.position === 'absolute') continue;
            availH -= child.offsetHeight + GAP;
        }
    }
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(Math.min(availW, availH))));
    const dpr = window.devicePixelRatio || 1;
    const key = `${size} ${dpr}`;
    if (key === lastFit) return;
    lastFit = key;
    viewSize = size;
    canvas.width = canvas.height = Math.round(size * dpr);
    document.documentElement.style.setProperty('--s', size + 'px');
    ground = paintGround();
    draw(performance.now());
}

const margin = () => viewSize * 0.012;
const cellSize = () => (viewSize - margin() * 2) / N;

function cellCentre(r, c) {
    return { x: margin() + (c + 0.5) * cellSize(), y: margin() + (r + 0.5) * cellSize() };
}

function cellAt(x, y) {
    const r = Math.floor((y - margin()) / cellSize()), c = Math.floor((x - margin()) / cellSize());
    return inBounds(r, c) ? { r, c } : null;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const slides = new Map();       // 'fox' or a hound's index -> { path, start, step }: how it is drawn moving

function slide(piece, path, step) {
    if (calm.matches) return;
    slides.set(piece, { path, start: performance.now(), step });
    requestAnimationFrame(frame);
}

function frame(now) {
    for (const [piece, s] of slides) {
        // The fox stays at the vines after its last run, until the next move or game.
        if (now >= s.start + s.step * (s.path.length - 1) && s.path.length === 2) slides.delete(piece);
    }
    draw(now);
    if ([...slides.values()].some(s => now < s.start + s.step * (s.path.length - 1))) requestAnimationFrame(frame);
}

function drawnAt(piece, square, now) {
    const s = slides.get(piece);
    if (!s) return cellCentre(square.r, square.c);
    const t = Math.min(s.path.length - 1, Math.max(0, (now - s.start) / s.step));
    const i = Math.min(Math.floor(t), s.path.length - 2);
    const a = cellCentre(s.path[i].r, s.path[i].c), b = cellCentre(s.path[i + 1].r, s.path[i + 1].c);
    let k = t - i;
    if (s.path.length === 2) k = k * k * (3 - 2 * k);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

function circle(g, x, y, r, fill) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
}

function leaf(g, x, y, r, angle, fill) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0, r);
    for (const [px, py] of [[-1, 0.35], [-0.55, 0.1], [-0.85, -0.6], [-0.3, -0.4], [0, -1.05], [0.3, -0.4], [0.85, -0.6], [0.55, 0.1], [1, 0.35]]) g.lineTo(px * r, py * r);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.restore();
}

function grapes(g, x, y, r) {
    for (const [i, n] of [3, 4, 3, 2, 1].entries()) {
        for (let k = 0; k < n; k++) {
            const gx = x + (k - (n - 1) / 2) * r * 1.75, gy = y + i * r * 1.5;
            circle(g, gx, gy, r, '#7a3f9c');
            circle(g, gx - r * 0.3, gy - r * 0.3, r * 0.32, '#c79be0');
        }
    }
}

/** Earth paths between blocks of vines. The top row, which the hounds guard, is in fruit. */
function paintGround() {
    const off = document.createElement('canvas');
    off.width = off.height = canvas.width;
    const g = off.getContext('2d');
    g.scale(canvas.width / viewSize, canvas.width / viewSize);
    g.fillStyle = '#2a1d14';
    g.fillRect(0, 0, viewSize, viewSize);
    const s = cellSize();
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            const { x, y } = cellCentre(r, c);
            const noise = k => ((Math.sin((r * 31 + c * 17 + k) * 12.9898) * 43758.5453) % 1 + 1) % 1;
            if (isDark(r, c)) {
                g.fillStyle = r === 0 ? '#c79a63' : '#ad8156';
                g.fillRect(x - s / 2, y - s / 2, s + 0.5, s + 0.5);
                for (let k = 0; k < 5; k++) circle(g, x + (noise(k) - 0.5) * s * 0.85, y + (noise(k + 9) - 0.5) * s * 0.85, s * 0.018, 'rgba(70, 42, 20, 0.35)');
            } else {
                g.fillStyle = '#2f5136';
                g.fillRect(x - s / 2, y - s / 2, s + 0.5, s + 0.5);
                for (const [k, dx, dy] of [[0, -0.27, -0.25], [1, 0.26, -0.27], [2, -0.25, 0.27], [3, 0.27, 0.25], [4, 0, 0]]) {
                    leaf(g, x + dx * s, y + dy * s, s * 0.19, (noise(k) - 0.5) * 2.4, ['#3f6e45', '#4a7c4c', '#396541'][Math.floor(noise(k + 5) * 3)]);
                }
                if (r === 0) grapes(g, x, y - s * 0.2, s * 0.075);
            }
        }
    }
    return off;
}

function shape(points, fill, close = true) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const p of points.slice(1)) if (p.length === 2) ctx.lineTo(...p); else ctx.quadraticCurveTo(...p);
    if (close) ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
}

function token(x, y, r, face, rim) {
    circle(ctx, x, y + r * 0.1, r * 1.04, 'rgba(20, 10, 0, 0.45)');
    circle(ctx, x, y, r, rim);
    circle(ctx, x, y, r * 0.89, face);
}

/** Both heads are drawn in a square running from -1 to 1. */
function drawHead(x, y, r, paint) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    paint();
    ctx.restore();
}

function drawFox(x, y, r) {
    token(x, y, r, '#fbe9c6', '#d9571c');
    drawHead(x, y + r * 0.06, r * 0.78, () => {
        for (const m of [-1, 1]) {
            shape([[m * 0.12, -0.45], [m * 0.72, -0.98], [m * 0.88, -0.1]], '#e8641f');
            shape([[m * 0.36, -0.5], [m * 0.66, -0.76], [m * 0.72, -0.28]], '#4a2413');
        }
        shape([[-0.88, -0.15], [-0.4, -0.62, 0, -0.55], [0.4, -0.62, 0.88, -0.15], [0.6, 0.45, 0, 0.92], [-0.6, 0.45, -0.88, -0.15]], '#e8641f');
        for (const m of [-1, 1]) shape([[m * 0.88, -0.12], [m * 0.4, 0.02, m * 0.12, 0.42], [0, 0.92], [m * 0.6, 0.45, m * 0.88, -0.12]], '#fffaf0');
        for (const m of [-1, 1]) circle(ctx, m * 0.34, 0, 0.1, '#2b150b');
        circle(ctx, 0, 0.8, 0.14, '#2b150b');
    });
}

function drawHound(x, y, r) {
    token(x, y, r, '#dfe9f7', '#3d64a8');
    drawHead(x, y, r * 0.78, () => {
        shape([[-0.6, -0.3], [-0.6, -0.85, 0, -0.85], [0.6, -0.85, 0.6, -0.3], [0.62, 0.2, 0.38, 0.45], [0.38, 0.9, 0, 0.9], [-0.38, 0.9, -0.38, 0.45], [-0.62, 0.2, -0.6, -0.3]], '#b98a5a');
        shape([[-0.13, -0.84], [0, -0.87, 0.13, -0.84], [0.12, -0.2, 0.38, 0.45], [0.38, 0.9, 0, 0.9], [-0.38, 0.9, -0.38, 0.45], [-0.12, -0.2, -0.13, -0.84]], '#fffaf0');
        for (const m of [-1, 1]) {
            shape([[m * 0.42, -0.78], [m * 1.05, -0.75, m * 0.98, 0.1], [m * 0.92, 0.55, m * 0.7, 0.38], [m * 0.5, 0.1, m * 0.55, -0.3]], '#6b4527');
            circle(ctx, m * 0.3, -0.18, 0.1, '#22160d');
        }
        shape([[-0.19, 0.3], [0, 0.22, 0.19, 0.3], [0.14, 0.52, 0, 0.54], [-0.14, 0.52, -0.19, 0.3]], '#22160d');
    });
}

function ring(p, r, colour, width) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
}

function drawArrow(from, to, s) {
    const a = cellCentre(from.r, from.c), b = cellCentre(to.r, to.c);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [x, y] of [[-0.82, -0.07], [-0.14, -0.07], [-0.14, -0.22], [0.2, 0], [-0.14, 0.22], [-0.14, 0.07], [-0.82, 0.07]]) ctx.lineTo(x * s, y * s);
    ctx.closePath();
    ctx.strokeStyle = '#0b2f45';
    ctx.lineWidth = s * 0.07;
    ctx.stroke();
    ctx.fillStyle = '#7fe0ff';
    ctx.fill();
    ctx.restore();
}

function draw(now) {
    if (!ground) return;
    const s = cellSize(), r = s * 0.42;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(canvas.width / viewSize, 0, 0, canvas.width / viewSize, 0, 0);

    const active = yourTurn();
    // Where the last piece came from.
    if (past.length && state !== 'idle') {
        const before = past[past.length - 1];
        const from = before.turn === 'fox' ? before.fox : before.hounds.find((h, i) => h.r !== hounds[i].r);
        if (from) ring(cellCentre(from.r, from.c), s * 0.2, 'rgba(255, 246, 220, 0.6)', s * 0.04);
    }

    hounds.forEach((h, i) => {
        const p = drawnAt(i, h, now);
        drawHound(p.x, p.y, r);
        if (active && turn === 'hounds' && !selected && legalMovesFrom(h.r, h.c).length) ring(p, r * 1.05, '#ffe27a', s * 0.04);
    });
    const p = drawnAt('fox', fox, now);
    drawFox(p.x, p.y, r);

    if (active && selected) {
        ring(cellCentre(selected.r, selected.c), r * 1.06, '#ffe27a', s * 0.075);
        for (const m of legalMovesFrom(selected.r, selected.c)) {
            const q = cellCentre(m.r, m.c);
            circle(ctx, q.x, q.y, s * 0.17, '#3a2410');
            circle(ctx, q.x, q.y, s * 0.13, '#ffe27a');
        }
    }
    if (hint) drawArrow(hint.from, hint.to, s);
    if (cursor && active) {
        const q = cellCentre(cursor.r, cursor.c);
        ctx.strokeStyle = '#8fd3ff';
        ctx.lineWidth = s * 0.06;
        ctx.strokeRect(q.x - s * 0.46, q.y - s * 0.46, s * 0.92, s * 0.92);
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** Picks up a piece, or moves the one picked up. */
function choose(cell) {
    if (!cell || !yourTurn()) return;
    const mine = whoIsAt(position(), cell.r, cell.c) === (turn === 'fox' ? 'fox' : 'hound');
    if (mine) selected = cell;
    else if (selected && tryMove(selected, cell)) return;
    else if (turn === 'hounds') selected = null;
    render();
}

canvas.addEventListener('click', e => {
    const box = canvas.getBoundingClientRect();
    cursor = null;
    choose(cellAt((e.clientX - box.left) * viewSize / box.width, (e.clientY - box.top) * viewSize / box.height));
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target instanceof HTMLButtonElement;
    if (ARROWS[e.key] && !menuOpen && state === 'playing') {
        e.preventDefault();
        const [dr, dc] = ARROWS[e.key];
        const from = cursor || selected || (you === 'fox' ? fox : hounds[0]);
        cursor = inBounds(from.r + dr, from.c + dc) ? { r: from.r + dr, c: from.c + dc } : { r: from.r, c: from.c };
        draw(performance.now());
        return;
    }
    if (e.repeat) return;
    if ((e.key === 'Enter' || e.key === ' ') && !onButton && !menuOpen) {
        e.preventDefault();
        choose(cursor && { ...cursor });
    }
    const act = { u: undo, h: showHint, r: restart, m: toggleMenu }[e.key.toLowerCase()];
    if (act) act();
    if (e.key === 'Escape' && menuOpen && state === 'playing') closeMenu();
});

function toggleMenu() {
    if (menuOpen && !el('nights').hidden) closeMenu(); else showNights();
}

el('btn-undo').onclick = undo;
el('btn-hint').onclick = showHint;
el('btn-restart').onclick = restart;
el('btn-menu').onclick = toggleMenu;
el('btn-free').onclick = showFree;
el('free').onclick = e => {
    const { side, skill } = e.target.dataset;
    if (!side && !skill) return;
    if (side) progress.side = side; else progress.skill = skill;
    saveProgress();
    showFree();
    e.target.focus({ preventScroll: true });
};

// The menu behind the title shows the night that Begin will open.
mode = { night: nextNight(), skill: null };
you = NIGHTS[mode.night - 1].you;
showTitle();
fitBoard();
addEventListener('resize', fitBoard);
setInterval(fitBoard, 150);     // a phone's address bar can change the room without a resize

// Solve the game a little at a time while the title is being read.
(function solveInBackground() {
    if (!solveSome(8)) setTimeout(solveInBackground, 4);
})();
