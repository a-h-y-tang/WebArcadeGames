// Walls of Jericho: a brick-breaker on Joshua 6.
//
// The `paddle` is the priests' ram's-horn trumpet, the `ball` is the trumpet
// blast and the `bricks` are the stones of the wall. All logic is in a fixed
// 500 x 500 world; `fitField()` picks the size on screen.

// --- Field & object dimensions ---
const WIDTH = 500;
const HEIGHT = 500;
const PADDLE_W = 90;
const PADDLE_H = 14;
const LONG_PADDLE_W = 135;
const BALL_R = 7;
const BRICK_ROWS = 5;      // the first circuit's wall
const BRICK_COLS = 9;

// Motion is in pixels per millisecond so it is frame-rate independent.
const BASE_SPEED = 0.28;   // ball speed on the first circuit
const SPEED_STEP = 0.06;   // how much faster each circuit is, as a share of BASE_SPEED
const PADDLE_SPEED = 0.6;  // paddle speed under keyboard control
const PADDLE_Y = HEIGHT - 40;
const MAX_STEER = 0.75;    // fraction of speed that can go sideways off the paddle
const MAX_MOVE = 3;        // the ball never moves further than this between checks

const START_LIVES = 3;
const MAX_LIVES = 5;
const LIFE_BONUS = 500;    // for each life left when the wall falls
const HOLD_MS = 1100;      // the blast waits on the trumpet before a serve
const SHOUT_MS = 15000;    // with no stone struck for this long, the people shout
const GIFT_SPEED = 0.14;
const GIFT_MS = 14000;
const SLOW_PACE = 0.68;
const RESULT_GRACE_MS = 600; // movement keys cannot dismiss a result sooner

// The people went round the city once a day for six days and seven times on the
// seventh (Joshua 6:3-4): thirteen circuits.
//
//   . nothing     1 2 3  a stone that takes that many hits     R  Rahab's house
//   w s l  a one-hit stone holding a gift: Long Horn, Quiet March, Courage
const CIRCUITS = [
    { name: 'The Gates Are Shut', ref: 'Joshua 6:1',
      map: ['111111111', '111111111', '1111w1111', '111111111', '111111111'] },
    { name: 'The Ark Goes Forward', ref: 'Joshua 6:8',
      map: ['..11111..', '.1111111.', '11s111w11', '111...111', '111...111'] },
    { name: 'Seven Priests', ref: 'Joshua 6:4',
      map: ['111111111', '.........', '1.1.w.1.1', '1.1.1.1.1', '1.1.1.1.1', '.........', '121212121'] },
    { name: 'Upon the Town Wall', ref: 'Joshua 2:15',
      map: ['1.11.11.1', '111111111', '111.R.111', '11s...w11', '222222222'] },
    { name: 'The Rear Guard', ref: 'Joshua 6:9',
      map: ['1........', '1w1......', '11111....', '1111111..', '.1111111.', '...111s11', '.....2222'] },
    { name: 'Back to the Camp', ref: 'Joshua 6:14',
      map: ['222222222', '2.......2', '2.11w11.2', '2.1.R.1.2', '2.11s11.2', '2.......2', '222...222'] },
    { name: 'Rising at Dawn', ref: 'Joshua 6:15',
      map: ['....1....', '1..111..1', '.1.111.1.', '..12221..', '112w2s211', '..12221..', '111111111'] },
    { name: 'The Scarlet Cord', ref: 'Joshua 2:18',
      map: ['111121111', '1l1121111', '1111R1111', '22..2..22', '11w.2.s11', '22..2..22', '....2....'] },
    { name: 'Walled Up to Heaven', ref: 'Deuteronomy 1:28',
      map: ['2.2.2.2.2', '222222222', '21w222s12', '211...112', '21..R..12', '211...112', '222...222'] },
    { name: 'Strong and Courageous', ref: 'Joshua 1:9',
      map: ['.22...22.', '2112.2112', '211121112', '.2111112.', '..2w1s2..', '...2l2...', '1...2...1'] },
    { name: 'Not a Word', ref: 'Joshua 6:10',
      map: ['3.1.3.1.3', '.2.1.1.2.', '1.2.s.2.1', '.1.2.2.1.', '3.1.R.1.3', '.1.2.2.1.', '1.2.w.2.1', '.2.1.1.2.'] },
    { name: 'The Long Blast', ref: 'Joshua 6:5',
      map: ['333333333', '1.......1', '1.22w22.1', '1.2...2.1', '1.2.R.2.1', '1.2...2.1', '1.22s22.1', '1.......1', '222...222'] },
    { name: 'The Great Shout', ref: 'Joshua 6:20',
      map: ['3.3.3.3.3', '333333333', '3w2l2l2s3', '322222223', '32.....23', '32..R..23', '32.....23', '321w1s123', '333...333'] },
];
const LAST_LEVEL = CIRCUITS.length;

// Sun-baked stones, darkest at the top. Tougher stones are greyer.
const ROW_COLORS = ['#9a6b3f', '#a5743f', '#b07d4b', '#ba8752', '#c4925a', '#cd9d63', '#d6a86c', '#deb47b', '#e6c08a'];
const HARD_COLORS = { 2: '#8f8a86', 3: '#646a78' };
const GIFTS = {
    w: { name: 'Long Horn', color: '#fbbf24' },
    s: { name: 'Quiet March', color: '#7dd3fc' },
    l: { name: 'Courage', color: '#fb7185' },
};

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const picker = document.getElementById('picker');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');

// --- State ---
let paddle, ball, bricks, score, best, lives, level, state;
let gifts = [];
let hold = 0;       // ms until the resting ball is served
let wideMs = 0;     // ms of Long Horn left
let slowMs = 0;     // ms of Quiet March left
let quietMs = 0;    // ms since a stone was last struck
let reached = 1;    // furthest circuit seen, kept between visits
let picked = 1;     // circuit the start button will begin
let resultAt = -Infinity;
const keys = {};

// Decoration only: nothing below is read by the rules.
let dust = [];
let banner = null;
let shake = 0;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// -----------------------------------------------------------------------
// Storage (which may be blocked)
// -----------------------------------------------------------------------
function load(key, min, max) {
    let n = NaN;
    try { n = parseInt(localStorage.getItem(key), 10); } catch (_) { /* play on without it */ }
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

function save(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* play on without it */ }
}

// -----------------------------------------------------------------------
// Setup helpers
// -----------------------------------------------------------------------
function speedForLevel(lvl) {
    return BASE_SPEED * (1 + (lvl - 1) * SPEED_STEP);
}

function dayLabel(lvl) {
    return lvl <= 6 ? `Day ${lvl}` : `Day 7, round ${lvl - 6}`;
}

function buildBricks() {
    bricks = [];
    const { map } = CIRCUITS[level - 1];
    const top = 50;
    const padX = 24;
    const gap = 4;
    const bh = 20;
    const bw = (WIDTH - padX * 2 - gap * (BRICK_COLS - 1)) / BRICK_COLS;
    map.forEach((line, row) => {
        [...line].forEach((ch, col) => {
            if (ch === '.') return;
            const hits = Number(ch) || 1;
            bricks.push({
                x: padX + col * (bw + gap),
                y: top + row * (bh + gap),
                w: bw,
                h: bh,
                alive: true,
                house: ch === 'R',
                gift: GIFTS[ch] ? ch : null,
                hits,
                maxHits: hits,
                points: (map.length - row) * 10 * hits, // higher and tougher is worth more
                color: HARD_COLORS[hits] || ROW_COLORS[Math.round(row * (ROW_COLORS.length - 1) / Math.max(4, map.length - 1))],
            });
        });
    });
}

function resetPaddle() {
    paddle = { x: WIDTH / 2 - PADDLE_W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
}

function restBallOnPaddle() {
    ball = {
        x: paddle.x + paddle.w / 2,
        y: paddle.y - BALL_R - 1,
        vx: 0,
        vy: 0,
        r: BALL_R,
    };
}

function launchBall() {
    // Deterministic serve: up and slightly to the right.
    const speed = speedForLevel(level);
    ball.vx = speed * 0.35;
    ball.vy = -Math.sqrt(speed * speed - ball.vx * ball.vx);
}

// Everything a new circuit or a new life starts with. `wait` holds the blast on
// the trumpet; its velocity is already set for when it goes.
function serve(wait) {
    gifts = [];
    wideMs = slowMs = quietMs = 0;
    resetPaddle();
    restBallOnPaddle();
    launchBall();
    hold = wait;
}

function movePaddleTo(x) {
    paddle.x = Math.max(0, Math.min(WIDTH - paddle.w, x));
    if (hold > 0) ball.x = paddle.x + paddle.w / 2;
}

function setPaddleWidth(w) {
    const centre = paddle.x + paddle.w / 2;
    paddle.w = w;
    movePaddleTo(centre - w / 2);
}

function addScore(points) {
    score += points;
    scoreEl.textContent = score;
    if (score > best) {
        best = score;
        bestEl.textContent = best;
        save('breakout-best', best);
    }
}

// -----------------------------------------------------------------------
// Game lifecycle
// -----------------------------------------------------------------------
function startGame(from = picked) {
    score = 0;
    lives = START_LIVES;
    scoreEl.textContent = score;
    livesEl.textContent = lives;
    dust = [];
    shake = 0;
    enterLevel(from, 0);
    state = 'running';
    hideOverlay();
}

function enterLevel(n, wait) {
    level = n;
    levelEl.textContent = level;
    if (level > reached) {
        reached = level;
        save('jericho-reached', reached);
    }
    buildBricks();
    serve(wait);
    const c = CIRCUITS[level - 1];
    banner = { title: c.name, sub: `${dayLabel(level)} · ${c.ref}`, ms: 2200 };
}

function nextLevel() {
    if (level >= LAST_LEVEL) winGame();
    else enterLevel(level + 1, HOLD_MS);
}

function loseLife() {
    lives--;
    livesEl.textContent = Math.max(0, lives);
    if (lives <= 0) {
        endGame();
        return;
    }
    serve(HOLD_MS);
}

function finish(newState, title, sub, next) {
    addScore(0); // the score may beat the best without having changed since
    state = newState;
    resultAt = performance.now();
    picked = next;
    showOverlay(title, `${score} pts`, sub, 'Play Again', true);
}

function endGame() {
    finish('over', 'Game Over', 'Press Space to play again', level);
}

function winGame() {
    addScore(lives * LIFE_BONUS);
    finish('won', 'The Wall Fell Flat', '“Shout; for the LORD hath given you the city.” Joshua 6:16', 1);
}

function pauseGame() {
    state = 'paused';
    showOverlay('Paused', '', 'Press P to resume', 'Resume', false);
}

function resumeGame() {
    state = 'running';
    hideOverlay();
}

// -----------------------------------------------------------------------
// Overlay and circuit picker
// -----------------------------------------------------------------------
function showOverlay(title, scoreText, sub, button, canPick) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    picker.hidden = !canPick || reached < 2;
    showPick();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
    // A focused button would answer the next Space.
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
}

function showPick() {
    pickName.textContent = dayLabel(picked);
    pickNote.textContent = CIRCUITS[picked - 1].name;
    btnPrev.disabled = picked <= 1;
    btnNext.disabled = picked >= reached;
}

function pick(delta) {
    picked = Math.max(1, Math.min(reached, picked + delta));
    showPick();
    showWall(picked);
}

// Put a circuit's wall behind the menu.
function showWall(n) {
    level = n;
    levelEl.textContent = level;
    buildBricks();
    gifts = [];
    resetPaddle();
    restBallOnPaddle();
}

// -----------------------------------------------------------------------
// Physics: advance the game by dt milliseconds
// -----------------------------------------------------------------------
function step(dt) {
    if (state !== 'running') return;

    if (wideMs > 0 && (wideMs = Math.max(0, wideMs - dt)) === 0) setPaddleWidth(PADDLE_W);
    slowMs = Math.max(0, slowMs - dt);
    if (hold > 0) {
        hold = Math.max(0, hold - dt);
        return;
    }
    moveGifts(dt);

    // Move in short hops, so that neither a fast ball nor a slow frame can carry
    // it through a stone or the trumpet.
    let left = dt * (slowMs > 0 ? SLOW_PACE : 1);
    const served = ball;
    do {
        const speed = Math.hypot(ball.vx, ball.vy);
        const hop = speed * left > MAX_MOVE ? MAX_MOVE / speed : left;
        moveBall(hop);
        left -= hop;
    } while (left > 0 && state === 'running' && ball === served);
    if (state !== 'running' || ball !== served) return;

    quietMs += dt;
    if (quietMs >= SHOUT_MS) shout();
}

function moveBall(dt) {
    // One axis at a time: whichever move runs into a stone is the one undone and
    // turned back, so a ball meeting a seam cannot be turned round twice.
    const x0 = ball.x;
    ball.x += ball.vx * dt;
    if (ball.vx !== 0) {
        const b = brickUnderBall();
        if (b) {
            ball.x = x0;
            ball.vx = -ball.vx;
            strike(b);
            return;
        }
    }
    const y0 = ball.y;
    ball.y += ball.vy * dt;
    if (ball.vy !== 0) {
        const b = brickUnderBall();
        if (b) {
            ball.y = y0;
            ball.vy = -ball.vy;
            strike(b);
            return;
        }
    }

    // Side walls and ceiling
    if (ball.x - ball.r < 0) {
        ball.x = ball.r;
        ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.r > WIDTH) {
        ball.x = WIDTH - ball.r;
        ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - ball.r < 0) {
        ball.y = ball.r;
        ball.vy = Math.abs(ball.vy);
    }

    // Trumpet: any part of the ball touching any part of it counts.
    if (
        ball.vy > 0 &&
        ball.y + ball.r >= paddle.y &&
        ball.y - ball.r <= paddle.y + paddle.h &&
        ball.x + ball.r >= paddle.x &&
        ball.x - ball.r <= paddle.x + paddle.w
    ) {
        ball.y = paddle.y - ball.r;
        const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2); // -1..1
        steer(Math.max(-1, Math.min(1, hit)) * MAX_STEER);
    }

    // Bottom: the ball is lost.
    if (ball.y - ball.r > HEIGHT) loseLife();
}

// Send the ball upwards at its present speed, with this share of it sideways.
function steer(share) {
    const speed = Math.hypot(ball.vx, ball.vy);
    ball.vx = speed * share;
    ball.vy = -Math.sqrt(Math.max(0.0001, speed * speed - ball.vx * ball.vx));
}

// The live stone the ball overlaps most, if any.
function brickUnderBall() {
    let found = null;
    let most = 0;
    for (const b of bricks) {
        if (!b.alive) continue;
        const ox = Math.min(ball.x + ball.r, b.x + b.w) - Math.max(ball.x - ball.r, b.x);
        const oy = Math.min(ball.y + ball.r, b.y + b.h) - Math.max(ball.y - ball.r, b.y);
        if (ox > 0 && oy > 0 && ox * oy > most) {
            most = ox * oy;
            found = b;
        }
    }
    return found;
}

function strike(b) {
    if (b.house) return;
    quietMs = 0;
    b.hits--;
    addDust(b, b.hits > 0 ? 4 : 10);
    if (b.hits > 0) return;
    if (b.gift) gifts.push({ kind: b.gift, x: b.x + b.w / 2, y: b.y + b.h / 2 });
    addScore(b.points);
    fell(b);
}

function fell(b) {
    b.alive = false;
    if (bricks.every(br => !br.alive || br.house)) nextLevel();
}

// "The people shouted with a great shout, that the wall fell down flat." Stops a circuit from dragging
// on, or a ball from being caught in a loop. No points: they did it, not you.
function shout() {
    quietMs = 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (Math.abs(ball.vx) < speed * 0.3) {
        const up = ball.vy < 0 ? 1 : -1;
        steer(ball.vx < 0 ? -0.35 : 0.35);
        ball.vy *= up;
    }
    banner = { title: 'The people shouted!', sub: 'A stone has fallen', ms: 1400 };
    if (!calm.matches) shake = 300;
    const standing = bricks.filter(b => b.alive && !b.house);
    const lowest = standing[standing.length - 1];
    if (!lowest) return;
    addDust(lowest, 14);
    fell(lowest);
}

function moveGifts(dt) {
    gifts = gifts.filter(g => {
        g.y += GIFT_SPEED * dt;
        const caught = g.y + 10 >= paddle.y && g.y - 10 <= paddle.y + paddle.h &&
            g.x + 14 >= paddle.x && g.x - 14 <= paddle.x + paddle.w;
        if (caught) applyGift(g.kind);
        return !caught && g.y - 10 < HEIGHT;
    });
}

function applyGift(kind) {
    if (kind === 'w') {
        wideMs = GIFT_MS;
        setPaddleWidth(LONG_PADDLE_W);
    } else if (kind === 's') {
        slowMs = GIFT_MS;
    } else if (kind === 'l') {
        lives = Math.min(MAX_LIVES, lives + 1);
        livesEl.textContent = lives;
    }
    banner = { title: GIFTS[kind].name, sub: '', ms: 1000 };
}

// -----------------------------------------------------------------------
// Main loop
// -----------------------------------------------------------------------
function updatePaddleFromKeys(dt) {
    let dx = 0;
    if (keys.ArrowLeft || keys.a) dx -= 1;
    if (keys.ArrowRight || keys.d) dx += 1;
    if (dx !== 0) movePaddleTo(paddle.x + dx * PADDLE_SPEED * dt);
}

let lastTime = null;
function loop(timestamp) {
    const elapsed = lastTime === null ? 0 : Math.min(50, timestamp - lastTime); // clamp big frame gaps
    lastTime = timestamp;
    maybeFit();
    if (state === 'running') {
        updatePaddleFromKeys(elapsed);
        step(elapsed);
    }
    if (state !== 'paused') animate(elapsed);
    draw();
    requestAnimationFrame(loop);
}

// -----------------------------------------------------------------------
// Decoration
// -----------------------------------------------------------------------
function addDust(b, n) {
    if (calm.matches) return;
    for (let i = 0; i < n; i++) {
        dust.push({
            x: b.x + Math.random() * b.w,
            y: b.y + Math.random() * b.h,
            vx: (Math.random() - 0.5) * 0.12,
            vy: -Math.random() * 0.08,
            size: 2 + Math.random() * 4,
            life: 1,
            color: b.color,
        });
    }
}

function animate(dt) {
    for (const d of dust) {
        d.vy += 0.0004 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt / 700;
    }
    dust = dust.filter(d => d.life > 0);
    shake = Math.max(0, shake - dt);
    if (banner && (banner.ms -= dt) <= 0) banner = null;
}

// -----------------------------------------------------------------------
// Rendering
// -----------------------------------------------------------------------

// Six days that go from dawn to dusk, then one long day from first light to noon.
const SKIES = [
    ['#3a4a78', '#d99a6c'], ['#3f6a9a', '#dcb98a'], ['#2f6f9f', '#c9b183'],
    ['#3a5f8a', '#c99a63'], ['#4a3f70', '#c9764a'], ['#2b1a3d', '#7a4527'],
    ['#141a38', '#5b4660'], ['#2a2f5c', '#a0645c'], ['#40508a', '#d08c60'],
    ['#3d6496', '#dba972'], ['#2f6da0', '#dcbf8c'], ['#24679c', '#e2c78f'],
    ['#1f6aa5', '#f0d59a'],
];

function draw() {
    const k = canvas.width / WIDTH;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawLand();
    ctx.save();
    if (shake > 0) ctx.translate(Math.sin(shake / 14) * 3, 0);
    for (const b of bricks) if (b.alive) drawBrick(b);
    ctx.restore();

    for (const d of dust) {
        ctx.globalAlpha = Math.max(0, d.life);
        ctx.fillStyle = d.color;
        ctx.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
    }
    ctx.globalAlpha = 1;

    for (const g of gifts) drawGift(g.kind, g.x, g.y, 12);
    drawTrumpet();
    drawBall();
    if (banner && state === 'running') drawBanner();
}

function drawLand() {
    const [top, low] = SKIES[level - 1];
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, top);
    sky.addColorStop(1, low);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // The hills of the Jordan valley, and the plain below them.
    ctx.fillStyle = 'rgba(40, 24, 30, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 400);
    ctx.bezierCurveTo(90, 340, 150, 400, 230, 375);
    ctx.bezierCurveTo(320, 345, 380, 405, WIDTH, 355);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.lineTo(0, HEIGHT);
    ctx.fill();
    ctx.fillStyle = 'rgba(40, 24, 20, 0.45)';
    ctx.fillRect(0, 430, WIDTH, HEIGHT - 430);
    // Jericho, "the city of palm trees" (Deuteronomy 34:3).
    for (const [x, h] of [[38, 62], [66, 44], [442, 50], [470, 68]]) drawPalm(x, 432, h);
}

function drawPalm(x, y, h) {
    ctx.strokeStyle = 'rgba(30, 20, 24, 0.5)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 3, y - h / 2, x, y - h);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    for (const [dx, dy] of [[-18, 6], [-14, -7], [0, -13], [14, -7], [18, 6]]) {
        ctx.beginPath();
        ctx.moveTo(x, y - h);
        ctx.quadraticCurveTo(x + dx * 0.6, y - h + dy - 7, x + dx, y - h + dy);
        ctx.stroke();
    }
}

function drawBrick(b) {
    if (b.house) {
        drawHouse(b);
        return;
    }
    ctx.fillStyle = b.color;
    roundRect(ctx, b.x, b.y, b.w, b.h, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(b.x + 2, b.y + 1, b.w - 4, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(b.x + 2, b.y + b.h - 3, b.w - 4, 2);

    // A squared border for each extra hit it can take, and cracks for those taken.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < b.hits; i++) ctx.strokeRect(b.x + 1 + i * 3, b.y + 1 + i * 3, b.w - 2 - i * 6, b.h - 2 - i * 6);
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.75)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < b.maxHits - b.hits; i++) {
        const x = b.x + b.w * (0.35 + i * 0.3);
        ctx.beginPath();
        ctx.moveTo(x, b.y);
        ctx.lineTo(x - 5, b.y + b.h * 0.4);
        ctx.lineTo(x + 4, b.y + b.h * 0.6);
        ctx.lineTo(x - 2, b.y + b.h);
        ctx.stroke();
    }
    if (b.gift) drawGift(b.gift, b.x + b.w / 2, b.y + b.h / 2, 8);
}

// Rahab's house, with the scarlet cord in the window (Joshua 2:18).
function drawHouse(b) {
    ctx.fillStyle = '#f3e6cd';
    roundRect(ctx, b.x, b.y, b.w, b.h, 2);
    ctx.strokeStyle = '#7c5a3a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    const cx = b.x + b.w / 2;
    ctx.fillStyle = '#3b2a20';
    ctx.fillRect(cx - 6, b.y + 4, 12, 9);
    ctx.fillRect(b.x + 6, b.y + 9, 7, 10);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 5, b.y + 12);
    ctx.quadraticCurveTo(cx, b.y + 16, cx + 3, b.y + 12);
    ctx.lineTo(cx + 4, b.y + b.h + 5);
    ctx.stroke();
}

function drawGift(kind, x, y, r) {
    ctx.fillStyle = '#1c1420';
    ctx.strokeStyle = GIFTS[kind].color;
    ctx.lineWidth = r / 6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = GIFTS[kind].color;
    const s = r * 0.6;
    ctx.beginPath();
    if (kind === 'w') {             // a double arrow: longer
        ctx.moveTo(x - s * 1.2, y);
        ctx.lineTo(x - s * 0.4, y - s * 0.7);
        ctx.lineTo(x - s * 0.4, y + s * 0.7);
        ctx.moveTo(x + s * 1.2, y);
        ctx.lineTo(x + s * 0.4, y - s * 0.7);
        ctx.lineTo(x + s * 0.4, y + s * 0.7);
        ctx.rect(x - s * 0.5, y - s * 0.18, s, s * 0.36);
    } else if (kind === 's') {      // an hourglass: slower
        ctx.moveTo(x - s * 0.8, y - s);
        ctx.lineTo(x + s * 0.8, y - s);
        ctx.lineTo(x - s * 0.8, y + s);
        ctx.lineTo(x + s * 0.8, y + s);
    } else {                        // a heart: a life
        ctx.moveTo(x, y + s);
        ctx.bezierCurveTo(x - s * 1.9, y - s * 0.3, x - s * 0.8, y - s * 1.5, x, y - s * 0.4);
        ctx.bezierCurveTo(x + s * 0.8, y - s * 1.5, x + s * 1.9, y - s * 0.3, x, y + s);
    }
    ctx.fill();
}

// A ram's horn lying along the ground, bell to the right. The flat top edge is
// exactly the edge the blast bounces from.
function drawTrumpet() {
    const { x, y, w, h } = paddle;
    // In its last two seconds the Long Horn blinks.
    if (wideMs > 0 && wideMs < 2000 && Math.floor(wideMs / 200) % 2) ctx.globalAlpha = 0.6;
    const horn = ctx.createLinearGradient(0, y, 0, y + h);
    horn.addColorStop(0, '#fff0c2');
    horn.addColorStop(0.5, '#e9bd6c');
    horn.addColorStop(1, '#9b6a2c');
    ctx.fillStyle = horn;
    ctx.beginPath();
    ctx.moveTo(x + 3, y);
    ctx.lineTo(x + w - 2, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + 3);
    ctx.lineTo(x + w, y + h + 5);
    ctx.quadraticCurveTo(x + w * 0.8, y + h - 1, x + w * 0.5, y + h - 2);
    ctx.quadraticCurveTo(x + w * 0.2, y + h - 3, x + 3, y + 8);
    ctx.quadraticCurveTo(x, y + 4, x + 3, y);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 55, 20, 0.6)';
    ctx.lineWidth = 2;
    for (const f of [0.14, 0.2, 0.86]) {
        ctx.beginPath();
        ctx.moveTo(x + w * f, y + 1);
        ctx.lineTo(x + w * f, y + (f > 0.5 ? h - 1 : 8));
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

function drawBall() {
    const glow = ctx.createRadialGradient(ball.x, ball.y, 2, ball.x, ball.y, ball.r * 2.4);
    const tint = slowMs > 0 ? '125, 211, 252' : '253, 230, 138';
    glow.addColorStop(0, `rgba(${tint}, 0.8)`);
    glow.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbe9';
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r - 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

function drawBanner() {
    ctx.globalAlpha = Math.min(1, banner.ms / 400);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 12, 24, 0.85)';
    ctx.fillStyle = '#fff3cf';
    const line = (text, size, y) => {
        ctx.font = `700 ${size}px 'Segoe UI', system-ui, sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeText(text, WIDTH / 2, y);
        ctx.fillText(text, WIDTH / 2, y);
    };
    line(banner.title, 28, 340);
    if (banner.sub) line(banner.sub, 16, 366);
    ctx.globalAlpha = 1;
}

function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
}

// -----------------------------------------------------------------------
// Fitting the screen
// -----------------------------------------------------------------------

// Give the field the largest square the window has room for. On a phone held
// upright the touch buttons get a strip along the bottom; held sideways they sit
// in the corners and the field goes between them.
const MIN_VIEW = 180;
const MAX_VIEW = 900;

function fitField() {
    const bar = document.getElementById('tc-bar');
    let sideW = 0;
    let below = 0;
    if (bar) {
        if (window.innerWidth > window.innerHeight) {
            const l = bar.querySelector('.tc-left').getBoundingClientRect();
            const r = bar.querySelector('.tc-right').getBoundingClientRect();
            sideW = Math.max(l.right, window.innerWidth - r.left) + 6;
        } else {
            below = bar.getBoundingClientRect().height;
        }
    }
    document.body.style.paddingBottom = below ? Math.ceil(below) + 'px' : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The text around the field wraps differently at different widths, so its
    // height depends on the answer: settle in a few passes, only ever shrinking.
    let size = MAX_VIEW;
    for (let pass = 0; pass < 4; pass++) {
        const chromeH = container.offsetHeight - wrapper.offsetHeight;
        size = Math.max(MIN_VIEW, Math.floor(Math.min(size, roomW, window.innerWidth - 2 * sideW, roomH - chromeH)));
        container.style.setProperty('--view', size + 'px');
    }

    // Back the canvas with real device pixels so it stays sharp.
    const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 3));
    if (canvas.width !== px) canvas.width = canvas.height = px;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitField();
}

// -----------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------
const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'a', 'd'];

// Letters in lower case: pressing "d" and letting go of "D" (Shift or Caps Lock
// changed in between) must be the same key.
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

function releaseKeys() {
    for (const k in keys) keys[k] = false;
}

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = keyName(e);

    if (k === 'p') {
        if (e.repeat) return;
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        return;
    }

    if (k === ' ') {
        // The picker's arrows, reached with Tab, keep their own Space.
        if (state !== 'running' && picker.contains(e.target)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'running') hold = 0;
        else if (state === 'paused') resumeGame();
        else startGame();
        return;
    }

    if (!MOVE_KEYS.includes(k)) return;
    e.preventDefault();
    if (state === 'running') {
        keys[k] = true;
    } else if (state !== 'paused' && !e.repeat && performance.now() - resultAt > RESULT_GRACE_MS) {
        startGame();
        keys[k] = true;
    }
});

document.addEventListener('keyup', e => {
    keys[keyName(e)] = false;
});

function leave() {
    releaseKeys();
    if (state === 'running') pauseGame();
}
window.addEventListener('blur', leave);
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

// On the whole page, so the trumpet reaches the wall even when the pointer has
// already left the field.
document.addEventListener('mousemove', e => {
    if (state !== 'running') return;
    const rect = canvas.getBoundingClientRect();
    movePaddleTo((e.clientX - rect.left) * (WIDTH / rect.width) - paddle.w / 2);
});

canvas.addEventListener('click', () => { if (state === 'running') hold = 0; });

btnStart.addEventListener('click', () => {
    if (state === 'paused') resumeGame();
    else if (state !== 'running') startGame();
});
btnPrev.addEventListener('click', () => pick(-1));
btnNext.addEventListener('click', () => pick(1));

// -----------------------------------------------------------------------
// Init (idle screen)
// -----------------------------------------------------------------------
best = load('breakout-best', 0, Number.MAX_SAFE_INTEGER);
reached = load('jericho-reached', 1, LAST_LEVEL);
picked = reached;
bestEl.textContent = best;
score = 0;
lives = START_LIVES;
state = 'idle';
showWall(picked);
showOverlay('Walls of Jericho', '', 'Press Space or an arrow key to start', 'Start Game', true);
requestAnimationFrame(loop);
