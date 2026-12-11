'use strict';

// ---------------------------------------------------------------------------
// Cornerstone — free every dressed stone from the quarry face and the temple
// rises. Plain script scope on purpose: the Playwright specs reach `game`,
// `step`, `autoStep` and the hooks below directly.
// ---------------------------------------------------------------------------

const W = 480;
const H = 620;

const BALL_R = 7;
const BASE_SPEED = 340;          // px/s on the first stage
const SPEED_PER_STAGE = 16;      // added for each stage after the first
const LAUNCH_ANGLE = 0.35;       // rad off vertical, so a launch is repeatable
const MAX_DEFLECT = 1.05;        // rad at the very edge of the board
const MIN_DEFLECT = 0.2;         // never let the chisel lock into a vertical

const PADDLE_W = 84;
const PADDLE_WIDE_W = 128;
const PADDLE_H = 14;
const PADDLE_Y = 580;
const PADDLE_SPEED = 420;        // px/s under the arrow keys

const COLS = 10;
const CELL_W = 44;
const CELL_H = 34;
const BRICK_W = 40;
const BRICK_H = 26;
const FACE_X = (W - COLS * CELL_W) / 2;
const FACE_Y = 96;

const GIFT_SIZE = 18;
const GIFT_SPEED = 110;          // px/s
const WIDE_TIME = 12;            // s
const SLOW_TIME = 10;            // s
const SLOW_FACTOR = 0.7;
const MAX_LIVES = 5;

const START_LIVES = 3;
const STAGE_BONUS = 250;
const BEST_KEY = 'cornerstone.best';

// Stones: s dressed (one strike), r rough (two), g cedar beam, b bedrock.
const STONE = {
    s: { hp: 1, score: [50], gift: 0.12, face: '#d9c49b', side: '#a8906a' },
    r: { hp: 2, score: [25, 75], gift: 0.12, face: '#9f968a', side: '#726a60' },
    g: { hp: 1, score: [150], gift: 0.45, face: '#d9a048', side: '#9d6c24' },
    b: { hp: Infinity, score: [0], gift: 0, face: '#4b4a52', side: '#2f2f36' },
};

const LEVELS = [
    {
        name: 'Quarry Face',
        rows: [
            '..ssssss..',
            '.ssssssss.',
            'ssssssssss',
            '..rrrrrr..',
        ],
    },
    {
        name: 'The Foundation',
        rows: [
            '.ssssssss.',
            'sggssssggs',
            'rrssssssrr',
            '..bssssb..',
        ],
    },
    {
        name: 'The Pillars',
        rows: [
            's.ss..ss.s',
            's.ss..ss.s',
            'r.rr..rr.r',
            's.ssggss.s',
            '.ssssssss.',
        ],
    },
    {
        name: 'The Porch',
        rows: [
            '...gggg...',
            '..rssssr..',
            '.rsbbbbsr.',
            'rssssssssr',
            's.s.ss.s.s',
        ],
    },
    {
        name: 'The Holy Place',
        rows: [
            'gssssssssg',
            '.srrrrrrs.',
            '.sbggggbs.',
            '.ssssssss.',
        ],
    },
];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const game = {
    status: 'ready',      // ready | playing | levelClear | gameover | won
    paused: false,
    score: 0,
    best: 0,
    lives: START_LIVES,
    levelIndex: 0,
    paddle: { x: (W - PADDLE_W) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H },
    balls: [],
    bricks: [],
    gifts: [],
    dust: [],
    effects: { wide: 0, slow: 0 },   // seconds left
    drift: 1,                        // sideways nudge off a flat bounce
};

let autoStep = true;
const keys = Object.create(null);
let rng = mulberry32(1);

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const el = {
    score: document.getElementById('score'),
    best: document.getElementById('best'),
    chisels: document.getElementById('chisels'),
    stage: document.getElementById('stage'),
    status: document.getElementById('status'),
    overlay: document.getElementById('overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlaySub: document.getElementById('overlay-sub'),
    next: document.getElementById('btn-next'),
    newGame: document.getElementById('btn-new'),
    pause: document.getElementById('btn-pause'),
};

// A small seeded generator, so a stage releases the same gifts twice over.
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Set-up
// ---------------------------------------------------------------------------

function loadBest() {
    try {
        const v = parseInt(window.localStorage.getItem(BEST_KEY), 10);
        return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
        return 0;
    }
}

function saveBest() {
    try {
        window.localStorage.setItem(BEST_KEY, String(game.best));
    } catch (e) {
        /* a browser with storage switched off still plays, it just forgets */
    }
}

function buildFace(index) {
    const level = LEVELS[index];
    const bricks = [];
    level.rows.forEach((row, r) => {
        for (let c = 0; c < COLS; c++) {
            const kind = row[c];
            if (!kind || kind === '.') continue;
            bricks.push({
                col: c,
                row: r,
                kind,
                hp: STONE[kind].hp,
                x: FACE_X + c * CELL_W + (CELL_W - BRICK_W) / 2,
                y: FACE_Y + r * CELL_H,
                w: BRICK_W,
                h: BRICK_H,
            });
        }
    });
    return bricks;
}

function stageSpeed() {
    return BASE_SPEED + SPEED_PER_STAGE * game.levelIndex;
}

function dockBall() {
    game.balls = [{
        x: game.paddle.x + game.paddle.w / 2,
        y: game.paddle.y - BALL_R,
        vx: 0,
        vy: 0,
        r: BALL_R,
    }];
}

// Build a stage and wait on the board with a docked chisel.
function setLevel(index) {
    game.levelIndex = index;
    game.bricks = buildFace(index);
    game.gifts = [];
    game.dust = [];
    game.effects.wide = 0;
    game.effects.slow = 0;
    game.paddle.w = PADDLE_W;
    game.paddle.x = clamp((W - game.paddle.w) / 2, 0, W - game.paddle.w);
    game.drift = 1;
    game.status = 'ready';
    game.paused = false;
    rng = mulberry32(index * 7919 + 1);
    dockBall();
    hideOverlay();
    updateHud();
    return game.bricks.length;
}

function startGame() {
    game.score = 0;
    game.lives = START_LIVES;
    setLevel(0);
    setStatus('Press Space or click to send the chisel up the quarry face.');
}

function launch() {
    if (game.status !== 'ready') return;
    const speed = stageSpeed() * (game.effects.slow > 0 ? SLOW_FACTOR : 1);
    if (!game.balls.length) dockBall();
    const b = game.balls[0];
    b.vx = Math.sin(LAUNCH_ANGLE) * speed;
    b.vy = -Math.cos(LAUNCH_ANGLE) * speed;
    game.status = 'playing';
    setStatus('Keep the chisel in the air.');
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

// One simulation step. `dt` is in seconds. Returns early while paused or once
// the stage is over, which is what lets the specs drive time by hand.
function step(dt) {
    if (game.paused) return;
    if (game.status !== 'ready' && game.status !== 'playing') return;

    movePaddleFromKeys(dt);
    tickEffects(dt);

    if (game.status === 'ready') {
        const b = game.balls[0];
        if (b) {
            b.x = game.paddle.x + game.paddle.w / 2;
            b.y = game.paddle.y - b.r;
        }
        moveGifts(dt);
        moveDust(dt);
        updateHud();
        return;
    }

    for (const ball of game.balls) moveBall(ball, dt);
    game.balls = game.balls.filter((b) => b.y - b.r <= H);
    moveGifts(dt);
    moveDust(dt);

    if (game.status === 'playing' && game.balls.length === 0) loseChisel();
    updateHud();
}

function movePaddleFromKeys(dt) {
    let dir = 0;
    if (keys.ArrowLeft || keys.a) dir -= 1;
    if (keys.ArrowRight || keys.d) dir += 1;
    if (dir === 0) return;
    movePaddleTo(game.paddle.x + dir * PADDLE_SPEED * dt + game.paddle.w / 2);
}

function movePaddleTo(centreX) {
    game.paddle.x = clamp(centreX - game.paddle.w / 2, 0, W - game.paddle.w);
    if (game.status === 'ready' && game.balls[0]) {
        game.balls[0].x = game.paddle.x + game.paddle.w / 2;
    }
}

function tickEffects(dt) {
    if (game.effects.wide > 0) {
        game.effects.wide -= dt;
        if (game.effects.wide <= 0) {
            game.effects.wide = 0;
            setPaddleWidth(PADDLE_W);
            setStatus('The wide board is gone.');
        }
    }
    if (game.effects.slow > 0) {
        game.effects.slow -= dt;
        if (game.effects.slow <= 0) {
            game.effects.slow = 0;
            scaleBalls(1 / SLOW_FACTOR);
            setStatus('The chisel has its speed back.');
        }
    }
}

function setPaddleWidth(w) {
    const centre = game.paddle.x + game.paddle.w / 2;
    game.paddle.w = w;
    game.paddle.x = clamp(centre - w / 2, 0, W - w);
}

function scaleBalls(factor) {
    for (const b of game.balls) {
        b.vx *= factor;
        b.vy *= factor;
    }
}

function moveBall(ball, dt) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Walls and ceiling.
    if (ball.x - ball.r < 0) {
        ball.x = ball.r;
        ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.r > W) {
        ball.x = W - ball.r;
        ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - ball.r < 0) {
        ball.y = ball.r;
        ball.vy = Math.abs(ball.vy);
    }

    hitStones(ball);
    hitPaddle(ball);
}

function hitStones(ball) {
    for (let i = 0; i < game.bricks.length; i++) {
        const br = game.bricks[i];
        // Grow the stone by the chisel's radius and test the centre against it;
        // the smaller overlap decides which way the chisel turns, so a chisel
        // running along a row cannot tunnel into the stone above.
        const dx = ball.x - (br.x + br.w / 2);
        const dy = ball.y - (br.y + br.h / 2);
        const ox = br.w / 2 + ball.r - Math.abs(dx);
        const oy = br.h / 2 + ball.r - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;

        if (ox < oy) {
            ball.x += dx > 0 ? ox : -ox;
            ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
        } else {
            ball.y += dy > 0 ? oy : -oy;
            ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
        }

        strikeStone(br, i);
        return;   // one stone per step keeps the bounce readable
    }
}

function strikeStone(br, index) {
    const spec = STONE[br.kind];
    if (spec.hp === Infinity) return;      // bedrock: nothing comes loose

    const struck = spec.hp - br.hp;        // 0 for the first strike
    br.hp -= 1;
    game.score += spec.score[Math.min(struck, spec.score.length - 1)];

    if (br.hp > 0) {
        setStatus('The rough stone cracks.');
        return;
    }

    game.bricks.splice(index, 1);
    puffDust(br);
    if (rng() < spec.gift) {
        const kinds = ['wide', 'slow', 'multi', 'chisel'];
        const kind = kinds[Math.floor(rng() * kinds.length)];
        spawnGift(kind, br.x + br.w / 2, br.y + br.h / 2);
    }
    if (game.bricks.every((b) => b.kind === 'b')) clearStage();
}

// A little quarry dust where a stone used to be.
function puffDust(br) {
    const spec = STONE[br.kind];
    for (let i = 0; i < 10; i++) {
        game.dust.push({
            x: br.x + rng() * br.w,
            y: br.y + rng() * br.h,
            vx: (rng() - 0.5) * 70,
            vy: (rng() - 0.5) * 50,
            life: 0.5 + rng() * 0.4,
            age: 0,
            colour: spec.face,
        });
    }
}

function moveDust(dt) {
    for (let i = game.dust.length - 1; i >= 0; i--) {
        const d = game.dust[i];
        d.age += dt;
        if (d.age >= d.life) {
            game.dust.splice(i, 1);
            continue;
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 120 * dt;      // dust settles
    }
}

function hitPaddle(ball) {
    const p = game.paddle;
    if (ball.vy <= 0) return;
    if (ball.y + ball.r < p.y || ball.y - ball.r > p.y + p.h) return;
    if (ball.x + ball.r < p.x || ball.x - ball.r > p.x + p.w) return;

    const speed = Math.hypot(ball.vx, ball.vy);
    const offset = clamp((ball.x - (p.x + p.w / 2)) / (p.w / 2), -1, 1);
    let angle = offset * MAX_DEFLECT;
    if (Math.abs(angle) < MIN_DEFLECT) {
        // A dead-flat bounce would lock the chisel into one column for ever,
        // so nudge it the way it was already drifting.
        const dir = ball.vx < 0 ? -1 : ball.vx > 0 ? 1 : game.drift;
        angle = MIN_DEFLECT * dir;
        game.drift = -dir;
    }
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
    ball.y = p.y - ball.r;
}

function moveGifts(dt) {
    const p = game.paddle;
    for (let i = game.gifts.length - 1; i >= 0; i--) {
        const g = game.gifts[i];
        g.y += GIFT_SPEED * dt;
        const caught =
            g.x + GIFT_SIZE / 2 > p.x &&
            g.x - GIFT_SIZE / 2 < p.x + p.w &&
            g.y + GIFT_SIZE / 2 > p.y &&
            g.y - GIFT_SIZE / 2 < p.y + p.h;
        if (caught) {
            game.gifts.splice(i, 1);
            applyGift(g.kind);
        } else if (g.y - GIFT_SIZE / 2 > H) {
            game.gifts.splice(i, 1);
        }
    }
}

function spawnGift(kind, x, y) {
    game.gifts.push({ kind, x, y });
    return game.gifts[game.gifts.length - 1];
}

function applyGift(kind) {
    if (kind === 'wide') {
        if (game.effects.wide <= 0) setPaddleWidth(PADDLE_WIDE_W);
        game.effects.wide = WIDE_TIME;
        setStatus('A wider board!', 'good');
    } else if (kind === 'slow') {
        if (game.effects.slow <= 0) scaleBalls(SLOW_FACTOR);
        game.effects.slow = SLOW_TIME;
        setStatus('The chisel steadies.', 'good');
    } else if (kind === 'multi') {
        const extra = [];
        for (const b of game.balls) {
            const speed = Math.hypot(b.vx, b.vy) || stageSpeed();
            const base = Math.atan2(b.vx, -b.vy);
            for (const turn of [-0.4, 0.4]) {
                extra.push({
                    x: b.x,
                    y: b.y,
                    vx: Math.sin(base + turn) * speed,
                    vy: -Math.cos(base + turn) * speed,
                    r: BALL_R,
                });
            }
        }
        game.balls = game.balls.concat(extra);
        setStatus('Three chisels at once!', 'good');
    } else if (kind === 'chisel') {
        game.lives = Math.min(MAX_LIVES, game.lives + 1);
        setStatus('A spare chisel for the tally.', 'good');
    }
    updateHud();
}

function loseChisel() {
    game.lives -= 1;
    game.gifts = [];
    game.effects.wide = 0;
    game.effects.slow = 0;
    setPaddleWidth(PADDLE_W);
    if (game.lives <= 0) {
        game.lives = 0;
        game.balls = [];
        game.status = 'gameover';
        recordBest();
        setStatus('The quarry rests. Press New Game to start again.', 'bad');
        showOverlay('The quarry rests', `You cut ${game.score} points of stone. ` +
            'Every stone in its place, and the work begins again.', 'New Game');
    } else {
        game.status = 'ready';
        dockBall();
        setStatus('A chisel gone. Press Space to send the next one.', 'bad');
    }
    updateHud();
}

function clearStage() {
    game.score += STAGE_BONUS * (game.levelIndex + 1);
    game.balls = [];
    game.gifts = [];
    if (game.levelIndex >= LEVELS.length - 1) {
        game.status = 'won';
        recordBest();
        setStatus('The temple is finished!', 'good');
        showOverlay('The temple is finished', 'Every stone was cut and dressed at the quarry, ' +
            'and no hammer was heard at the house itself (1 Kings 6:7). ' +
            `Final score ${game.score}.`, 'New Game');
    } else {
        game.status = 'levelClear';
        setStatus('The face is clear. On to the next stage.', 'good');
        showOverlay(`${LEVELS[game.levelIndex].name} cleared`,
            `Stage bonus ${STAGE_BONUS * (game.levelIndex + 1)}. ` +
            `Next: ${LEVELS[game.levelIndex + 1].name}.`, 'Carry on');
    }
    updateHud();
}

function recordBest() {
    if (game.score > game.best) {
        game.best = game.score;
        saveBest();
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// Page furniture
// ---------------------------------------------------------------------------

function setStatus(text, tone) {
    el.status.textContent = text;
    el.status.className = tone || '';
}

function showOverlay(title, sub, button) {
    el.overlayTitle.textContent = title;
    el.overlaySub.textContent = sub;
    el.next.textContent = button;
    el.overlay.classList.add('visible');
}

function hideOverlay() {
    el.overlay.classList.remove('visible');
}

const shown = {};

function setText(node, key, text) {
    if (shown[key] === text) return;
    shown[key] = text;
    node.textContent = text;
}

function updateHud() {
    setText(el.score, 'score', String(game.score));
    setText(el.best, 'best', String(game.best));
    setText(el.chisels, 'chisels', String(game.lives));
    setText(el.stage, 'stage', LEVELS[game.levelIndex].name);
    setText(el.pause, 'pause', game.paused ? 'Resume' : 'Pause');
}

function onNext() {
    if (game.status === 'levelClear') {
        setLevel(game.levelIndex + 1);
        setStatus(`${LEVELS[game.levelIndex].name}. Press Space to launch.`);
    } else {
        startGame();
    }
}

function togglePause() {
    if (game.status !== 'ready' && game.status !== 'playing') return;
    game.paused = !game.paused;
    setStatus(game.paused ? 'Paused. Press P to carry on.' : 'Keep the chisel in the air.');
    updateHud();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function canvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const inner = canvas.clientWidth || rect.width;      // content box, no border
    const border = (rect.width - inner) / 2;
    return ((clientX - rect.left - border) / inner) * W;
}

canvas.addEventListener('mousemove', (e) => movePaddleTo(canvasX(e.clientX)));
canvas.addEventListener('click', () => launch());

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (e.touches.length) movePaddleTo(canvasX(e.touches[0].clientX));
    launch();
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length) movePaddleTo(canvasX(e.touches[0].clientX));
}, { passive: false });

window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ' || k === 'Spacebar') e.preventDefault();
    if (k === 'ArrowLeft' || k === 'ArrowRight') keys[k] = true;
    if (k === 'a' || k === 'A') keys.a = true;
    if (k === 'd' || k === 'D') keys.d = true;
    if (k === ' ' || k === 'Spacebar') {
        if (game.status === 'levelClear' || game.status === 'won' || game.status === 'gameover') onNext();
        else launch();
    }
    if (k === 'p' || k === 'P') togglePause();
    if (k === 'n' || k === 'N') startGame();
});

window.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') keys[k] = false;
    if (k === 'a' || k === 'A') keys.a = false;
    if (k === 'd' || k === 'D') keys.d = false;
});

el.next.addEventListener('click', onNext);
el.newGame.addEventListener('click', () => startGame());
el.pause.addEventListener('click', togglePause);

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function draw() {
    ctx.clearRect(0, 0, W, H);

    // Quarry wall behind everything.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2b2314');
    sky.addColorStop(0.55, '#1d170c');
    sky.addColorStop(1, '#13100a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    drawQuarryWall();
    drawTempleShadow();
    drawCanvasLabels();

    for (const br of game.bricks) drawStone(br);
    for (const d of game.dust) drawDust(d);
    for (const g of game.gifts) drawGift(g);
    drawPaddle();
    for (const b of game.balls) drawBall(b);

    if (game.paused) {
        ctx.fillStyle = 'rgba(15, 13, 9, 0.6)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#e0b25a';
        ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Paused', W / 2, H / 2);
        ctx.textAlign = 'left';
    }
}

// Chisel marks on the rock the face is cut from.
function drawQuarryWall() {
    const bottom = FACE_Y + 240;
    ctx.save();
    ctx.lineWidth = 1;
    for (let y = 18; y < bottom; y += 16) {
        ctx.strokeStyle = `rgba(255, 236, 198, ${(0.05 * (1 - y / bottom)).toFixed(4)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y - 6);
        ctx.stroke();
    }
    ctx.restore();
}

// The temple rises on the building site below: the whole house is sketched
// out, and one more course is laid for every stage that has been cleared.
function drawTempleShadow() {
    const done = game.levelIndex + (game.status === 'won' ? 1 : 0);
    const baseY = PADDLE_Y - 42;
    const courseH = 22;
    const inset = 104;
    ctx.save();
    for (let i = 0; i < LEVELS.length; i++) {
        const y = baseY - i * courseH;
        if (i < done) {
            ctx.fillStyle = 'rgba(96, 80, 50, 0.55)';
            ctx.fillRect(inset, y, W - inset * 2, courseH - 4);
            ctx.fillStyle = 'rgba(255, 240, 210, 0.07)';
            ctx.fillRect(inset, y, W - inset * 2, 2);
        } else {
            ctx.strokeStyle = 'rgba(190, 160, 110, 0.14)';
            ctx.setLineDash([5, 5]);
            ctx.lineWidth = 1;
            ctx.strokeRect(inset + 0.5, y + 0.5, W - inset * 2 - 1, courseH - 5);
            ctx.setLineDash([]);
        }
    }
    // Jachin and Boaz, the two pillars of the porch.
    for (const px of [inset + 16, W - inset - 22]) {
        const top = baseY - (done > 0 ? Math.min(done, LEVELS.length) : 0) * courseH;
        if (done === 0) continue;
        ctx.fillStyle = 'rgba(110, 92, 58, 0.5)';
        ctx.fillRect(px, top, 6, baseY - top + courseH - 4);
    }

    // The roof goes on when the last course is laid.
    const roofY = baseY - LEVELS.length * courseH;
    ctx.beginPath();
    ctx.moveTo(W / 2 - inset + 8, roofY + courseH - 4);
    ctx.lineTo(W / 2, roofY - 26);
    ctx.lineTo(W / 2 + inset - 8, roofY + courseH - 4);
    ctx.closePath();
    if (done >= LEVELS.length) {
        ctx.fillStyle = 'rgba(120, 96, 56, 0.6)';
        ctx.fill();
    } else {
        ctx.strokeStyle = 'rgba(190, 160, 110, 0.14)';
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.restore();
}

// Stage and chisels, written into the band above the quarry face.
function drawCanvasLabels() {
    ctx.save();
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(224, 178, 90, 0.75)';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Stage ${game.levelIndex + 1} · ${LEVELS[game.levelIndex].name}`, 14, 30);

    // One mark for every chisel left on the tally.
    const n = Math.min(game.lives, MAX_LIVES);
    for (let i = 0; i < n; i++) {
        const x = W - 16 - i * 14;
        ctx.fillStyle = '#c9a86a';
        ctx.beginPath();
        ctx.moveTo(x, 24);
        ctx.lineTo(x - 6, 24);
        ctx.lineTo(x - 3, 37);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function drawDust(d) {
    const t = 1 - d.age / d.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, t) * 0.8;
    ctx.fillStyle = d.colour;
    ctx.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
    ctx.restore();
}

function drawStone(br) {
    const spec = STONE[br.kind];
    const cracked = spec.hp !== Infinity && br.hp < spec.hp;

    ctx.fillStyle = spec.side;
    ctx.fillRect(br.x, br.y, br.w, br.h);

    const grad = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
    grad.addColorStop(0, spec.face);
    grad.addColorStop(1, spec.side);
    ctx.fillStyle = grad;
    ctx.fillRect(br.x + 1, br.y + 1, br.w - 2, br.h - 3);

    // Chiselled highlight along the top edge.
    ctx.fillStyle = 'rgba(255, 248, 230, 0.26)';
    ctx.fillRect(br.x + 2, br.y + 2, br.w - 4, 2);

    if (br.kind === 'g') {
        // Cedar grain.
        ctx.strokeStyle = 'rgba(80, 44, 12, 0.5)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(br.x + 3, br.y + (br.h / 3) * i);
            ctx.lineTo(br.x + br.w - 3, br.y + (br.h / 3) * i + 1);
            ctx.stroke();
        }
    }

    if (br.kind === 'b') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
        for (let i = 0; i < 3; i++) ctx.fillRect(br.x + 5 + i * 11, br.y + 7, 5, 5);
    }

    if (cracked) {
        ctx.strokeStyle = 'rgba(30, 22, 12, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(br.x + br.w * 0.25, br.y + 2);
        ctx.lineTo(br.x + br.w * 0.45, br.y + br.h * 0.55);
        ctx.lineTo(br.x + br.w * 0.3, br.y + br.h - 3);
        ctx.moveTo(br.x + br.w * 0.6, br.y + br.h * 0.3);
        ctx.lineTo(br.x + br.w * 0.78, br.y + br.h - 4);
        ctx.stroke();
    }
}

function drawPaddle() {
    const p = game.paddle;
    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
    grad.addColorStop(0, '#c08a46');
    grad.addColorStop(1, '#6d4a1d');
    ctx.fillStyle = grad;
    roundRect(p.x, p.y, p.w, p.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 228, 170, 0.5)';
    ctx.lineWidth = 1;
    roundRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1, 5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 44, 14, 0.35)';
    ctx.beginPath();
    ctx.moveTo(p.x + 6, p.y + p.h / 2);
    ctx.lineTo(p.x + p.w - 6, p.y + p.h / 2);
    ctx.stroke();
}

function drawBall(b) {
    const grad = ctx.createRadialGradient(b.x - 2, b.y - 3, 1, b.x, b.y, b.r);
    grad.addColorStop(0, '#fff6e2');
    grad.addColorStop(1, '#b9a177');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 44, 20, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
}

const GIFT_LOOK = {
    wide: { mark: 'W', fill: '#5a8f46' },
    slow: { mark: 'S', fill: '#3f7f9a' },
    multi: { mark: 'M', fill: '#9a5a9a' },
    chisel: { mark: '+', fill: '#c08a46' },
};

function drawGift(g) {
    const look = GIFT_LOOK[g.kind] || GIFT_LOOK.wide;
    const s = GIFT_SIZE;
    ctx.fillStyle = look.fill;
    roundRect(g.x - s / 2, g.y - s / 2, s, s, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 246, 226, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fff6e2';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(look.mark, g.x, g.y + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------

let lastTime = 0;

function frame(now) {
    if (autoStep) {
        if (lastTime) step(Math.min(0.05, (now - lastTime) / 1000));
        lastTime = now;
    } else {
        lastTime = 0;
    }
    draw();
    requestAnimationFrame(frame);
}

game.best = loadBest();
startGame();
requestAnimationFrame(frame);
