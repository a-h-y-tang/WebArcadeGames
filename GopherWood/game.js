// Gopher Wood - chopping cypress timber for Noah's ark.
//
// "Make thee an ark of gopher wood." - Genesis 6:14 (KJV)
//
// The run is twelve named stages taken from the ark instructions in Genesis
// 6-7. Each stage asks for a number of planks; every plank is one chop landed
// on the clear side of the trunk. A timer drains the whole time and each chop
// tops it back up, so the stage is a race you keep winning by swinging.
//
// Globals are deliberate: the Playwright suite drives `chop()`, rewrites the
// incoming segment's branch and reads `state`, `level` and `planks` directly.

// --- Canvas geometry ---------------------------------------------------
// The backing store is a fixed 400x600; the stylesheet scales the canvas to
// whatever the window (or the phone) can spare, so every coordinate below is
// in canvas pixels and never has to change.
const W = 400;
const H = 600;
const VISIBLE = 8;            // trunk segments shown at once (index 0 = bottom)
const SEG_H = 60;             // height of a trunk segment, px
const TRUNK_W = 70;           // trunk width, px
const TRUNK_X = (W - TRUNK_W) / 2;
const GROUND_Y = H - 44;      // top of the ground strip
const BRANCH_W = 62;          // how far a branch reaches out from the trunk
const BRANCH_H = 22;

const CHOP_GAIN = 0.16;       // timer refilled per chop

// --- The twelve stages of the ark --------------------------------------
// Genesis 6-7, in the order the chapter gives the instructions: the timber,
// the rooms, the pitch, the measurements, the window, the door, the three
// storeys, the animals, the food, Noah's obedience, and the shutting of the
// door. `planks` is the quota of chops, `branchChance` how often a new segment
// grows a branch, and `drain` how much of the timer a second costs. A stage
// therefore demands drain / CHOP_GAIN chops a second - never more than three.
const LEVELS = [
    {
        name: 'Gopher Wood', ref: 'Genesis 6:14',
        note: 'The first timber for the ark. Chop the clear side, and keep swinging.',
        planks: 10, branchChance: 0.35, drain: 0.24,
    },
    {
        name: 'Rooms in the Ark', ref: 'Genesis 6:14',
        note: 'Planks for the stalls and partitions inside.',
        planks: 12, branchChance: 0.38, drain: 0.26,
    },
    {
        name: 'Pitch Within and Without', ref: 'Genesis 6:14',
        note: 'Boards to seal with pitch, inside and out.',
        planks: 14, branchChance: 0.42, drain: 0.28,
    },
    {
        name: 'Three Hundred Cubits', ref: 'Genesis 6:15',
        note: 'The long keel timbers. A great deal of chopping.',
        planks: 16, branchChance: 0.45, drain: 0.30,
    },
    {
        name: 'Fifty Cubits Broad', ref: 'Genesis 6:15',
        note: 'Cross beams for the breadth of the hull.',
        planks: 18, branchChance: 0.48, drain: 0.32,
    },
    {
        name: 'A Window Above', ref: 'Genesis 6:16',
        note: 'Light for the ark - but the branches come thicker now.',
        planks: 20, branchChance: 0.51, drain: 0.34,
    },
    {
        name: 'The Door in the Side', ref: 'Genesis 6:16',
        note: 'Heavy boards for the doorway. Watch your side of the trunk.',
        planks: 22, branchChance: 0.54, drain: 0.36,
    },
    {
        name: 'Lower, Second and Third', ref: 'Genesis 6:16',
        note: 'Three decks to floor. Three times the timber.',
        planks: 24, branchChance: 0.57, drain: 0.38,
    },
    {
        name: 'Two of Every Sort', ref: 'Genesis 6:19',
        note: 'Pens for every creature coming aboard.',
        planks: 26, branchChance: 0.60, drain: 0.40,
    },
    {
        name: 'Food for the Voyage', ref: 'Genesis 6:21',
        note: 'Bins and barrels for all the food that is eaten.',
        planks: 28, branchChance: 0.63, drain: 0.42,
    },
    {
        name: 'Thus Did Noah', ref: 'Genesis 6:22',
        note: 'All that was commanded him, so did he. Finish the work.',
        planks: 30, branchChance: 0.66, drain: 0.44,
    },
    {
        name: 'The Lord Shut Him In', ref: 'Genesis 7:16',
        note: 'The last planks before the door is closed. Chop like the rain is coming.',
        planks: 32, branchChance: 0.68, drain: 0.46,
    },
];

const BEST_KEY = 'lumberjack-best';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const levelEl = document.getElementById('level');
const planksEl = document.getElementById('planks');
const levelNameEl = document.getElementById('level-name');
const levelRefEl = document.getElementById('level-ref');
const levelCountEl = document.getElementById('level-count');
const levelNoteEl = document.getElementById('level-note');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// --- State ---
let state;        // 'idle' | 'running' | 'cleared' | 'over' | 'won'
let trunk;        // array of { branch: 'left'|'right'|'none' }, index 0 = bottom
let player;       // { side: 'left'|'right' }
let level;        // 1..LEVELS.length
let planks;       // planks landed on the current stage
let score, best;  // score is every plank cut this run
let timer;        // 0..1 remaining time
let chunks;       // flying log pieces (visual only)
let chopFlash;    // frames of axe-swing highlight remaining
let hitSide;      // which side got hit (for the game-over pose)
let lastTime, animId;

function stage() {
    return LEVELS[Math.min(Math.max(level, 1), LEVELS.length) - 1];
}

// A new segment's branch, at the current stage's density. Never forces a loss:
// a segment only ever carries a branch on one side, so the other is always safe.
function randomSegment(avoidBranch) {
    if (avoidBranch || Math.random() >= stage().branchChance) return { branch: 'none' };
    return { branch: Math.random() < 0.5 ? 'left' : 'right' };
}

function buildTrunk() {
    const t = [];
    for (let i = 0; i < VISIBLE; i++) {
        // Keep the bottom two segments clear so the first chop is always fair.
        t.push(randomSegment(i < 2));
    }
    return t;
}

function drainRate() {
    return stage().drain;
}

// --- Read-outs ---
function showStage() {
    const cfg = stage();
    levelEl.textContent = level;
    planksEl.textContent = `${planks} / ${cfg.planks}`;
    levelNameEl.textContent = cfg.name;
    levelRefEl.textContent = cfg.ref;
    levelCountEl.textContent = `Stage ${level} of ${LEVELS.length}`;
    levelNoteEl.textContent = cfg.note;
}

// --- Flow ---
/** Starts stage `n` of the same run: fresh trunk, full timer, planks back to nought. */
function loadLevel(n) {
    level = Math.min(Math.max(n, 1), LEVELS.length);
    planks = 0;
    trunk = buildTrunk();
    player = { side: 'left' };
    timer = 1;
    chunks = [];
    chopFlash = 0;
    hitSide = null;
    lastTime = null;
    state = 'running';

    showStage();
    scoreEl.textContent = score;
    overlay.classList.remove('visible');

    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

function startGame() {
    score = 0;
    loadLevel(1);
}

function nextLevel() {
    if (state !== 'cleared') return;
    loadLevel(level + 1);
}

function chop(side) {
    if (state !== 'running') return;

    player.side = side;
    chopFlash = 6;

    // The segment one above the bottom is dropping to the player's level.
    const incoming = trunk[1];
    if (incoming && incoming.branch === side) {
        hitSide = side;
        endGame();
        return;
    }

    // Fling the chopped-off bottom segment away for effect.
    chunks.push({
        x: TRUNK_X, y: GROUND_Y - SEG_H,
        vx: side === 'left' ? 260 : -260,
        vy: -240, rot: 0,
        vr: side === 'left' ? 8 : -8,
    });

    trunk.shift();
    trunk.push(randomSegment(false));
    score++;
    planks++;
    scoreEl.textContent = score;
    planksEl.textContent = `${planks} / ${stage().planks}`;
    timer = Math.min(1, timer + CHOP_GAIN);

    if (planks >= stage().planks) completeLevel();
}

function recordBest() {
    if (score > best) {
        best = score;
        bestEl.textContent = best;
        try { localStorage.setItem(BEST_KEY, best); } catch (e) { /* private browsing */ }
    }
}

function completeLevel() {
    if (level >= LEVELS.length) {
        winGame();
        return;
    }
    state = 'cleared';
    recordBest();
    overlayTitle.textContent = 'Stage Cleared';
    overlayScore.textContent = `${planks} planks`;
    overlaySub.textContent = `${stage().name} is done. Next: ${LEVELS[level].name} — ` +
        'press ← / → or Space to carry on';
    btnStart.textContent = 'Next Stage';
    overlay.classList.add('visible');
}

function winGame() {
    state = 'won';
    recordBest();
    overlayTitle.textContent = 'The Ark Is Finished';
    overlayScore.textContent = `${score} planks`;
    overlaySub.textContent = 'All twelve stages built, and the Lord shut him in. ' +
        'Press ← / → or Space to build it again';
    btnStart.textContent = 'Build Again';
    overlay.classList.add('visible');
}

function endGame() {
    state = 'over';
    recordBest();
    overlayTitle.textContent = 'Game Over';
    overlayScore.textContent = `${score} pts`;
    overlaySub.textContent = `Stage ${level} of ${LEVELS.length} — ${stage().name}. ` +
        'Press ← / → or Space to play again';
    btnStart.textContent = 'Play Again';
    overlay.classList.add('visible');
}

// --- Main loop ---
function loop(timestamp) {
    if (lastTime === null) lastTime = timestamp;
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    if (dt > 0.05) dt = 0.05;

    if (state === 'running') {
        timer -= drainRate() * dt;
        if (timer <= 0) {
            timer = 0;
            endGame();
        }
        if (chopFlash > 0) chopFlash--;
    }
    stepChunks(dt);
    draw();

    if (state === 'running' || chunks.length) {
        animId = requestAnimationFrame(loop);
    }
}

function stepChunks(dt) {
    for (const c of chunks) {
        c.vy += 1400 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
    }
    chunks = chunks.filter(c => c.y < H + 120);
}

// --- Rendering ---
function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5b86b8');
    g.addColorStop(1, '#cfe0c3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Ground strip.
    ctx.fillStyle = '#1e2a1e';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = '#2f4a2f';
    ctx.fillRect(0, GROUND_Y, W, 4);
}

function drawSegment(seg, i) {
    const y = GROUND_Y - (i + 1) * SEG_H;

    // Trunk block with bark shading.
    ctx.fillStyle = '#7a4a24';
    ctx.fillRect(TRUNK_X, y, TRUNK_W, SEG_H);
    ctx.fillStyle = '#633a1b';
    ctx.fillRect(TRUNK_X, y, 10, SEG_H);
    ctx.fillStyle = '#8f5a2c';
    ctx.fillRect(TRUNK_X + TRUNK_W - 12, y, 12, SEG_H);
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = 2;
    ctx.strokeRect(TRUNK_X + 1, y + 1, TRUNK_W - 2, SEG_H - 2);

    // Branch.
    if (seg.branch === 'left' || seg.branch === 'right') {
        const by = y + (SEG_H - BRANCH_H) / 2;
        const bx = seg.branch === 'left' ? TRUNK_X - BRANCH_W : TRUNK_X + TRUNK_W;
        ctx.fillStyle = '#63401f';
        ctx.fillRect(bx, by + BRANCH_H / 2 - 4, BRANCH_W, 8);
        // Leaves.
        ctx.fillStyle = '#3f7d3f';
        const leafX = seg.branch === 'left' ? bx : bx + BRANCH_W;
        ctx.beginPath();
        ctx.arc(leafX, by + BRANCH_H / 2, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ea34e';
        ctx.beginPath();
        ctx.arc(leafX + (seg.branch === 'left' ? -8 : 8), by + BRANCH_H / 2 - 6, 12, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawLumberjack() {
    const onLeft = player.side === 'left';
    const cx = onLeft ? TRUNK_X - 42 : TRUNK_X + TRUNK_W + 42;
    const feetY = GROUND_Y;
    const dir = onLeft ? 1 : -1; // facing toward the trunk

    // Noah: a long brown robe (the genre's lumberjack).
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(cx - 12, feetY - 46, 24, 28);
    // Head.
    ctx.fillStyle = '#f0c39a';
    ctx.beginPath();
    ctx.arc(cx, feetY - 56, 11, 0, Math.PI * 2);
    ctx.fill();
    // White hair and beard.
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(cx - 12, feetY - 68, 24, 7);
    ctx.beginPath();
    ctx.arc(cx, feetY - 49, 8, 0, Math.PI);
    ctx.fill();
    // Hem of the robe.
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(cx - 11, feetY - 20, 9, 20);
    ctx.fillRect(cx + 2, feetY - 20, 9, 20);

    // Axe swinging toward the trunk (raised, or striking on chop flash).
    const striking = chopFlash > 0;
    ctx.save();
    ctx.translate(cx + dir * 10, feetY - 40);
    ctx.rotate(dir * (striking ? 0.15 : -0.9));
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 34, -6);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(dir * 30, -14);
    ctx.lineTo(dir * 46, -10);
    ctx.lineTo(dir * 44, 4);
    ctx.lineTo(dir * 28, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawChunks() {
    for (const c of chunks) {
        ctx.save();
        ctx.translate(c.x + TRUNK_W / 2, c.y + SEG_H / 2);
        ctx.rotate(c.rot);
        ctx.fillStyle = '#7a4a24';
        ctx.fillRect(-TRUNK_W / 2, -SEG_H / 2, TRUNK_W, SEG_H);
        ctx.strokeStyle = '#4a2c14';
        ctx.lineWidth = 2;
        ctx.strokeRect(-TRUNK_W / 2, -SEG_H / 2, TRUNK_W, SEG_H);
        ctx.restore();
    }
}

function bar(x, y, w, h, frac, colour) {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, w * Math.max(0, Math.min(1, frac))), h, h / 2);
    ctx.fill();
}

/** The draining timer, and under it how much of the stage's quota is cut. */
function drawBars() {
    const pad = 40, barW = W - pad * 2;
    const frac = Math.max(0, Math.min(1, timer));
    bar(pad, 18, barW, 12, frac, `hsl(${120 * frac}, 70%, 48%)`);
    bar(pad, 36, barW, 7, planks / stage().planks, '#fbbf24');

    // Stage label on the canvas, so a screenshot reads on its own.
    ctx.fillStyle = 'rgba(13, 17, 23, 0.75)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Stage ${level}/${LEVELS.length} — ${stage().name}`, W / 2, 60);
    ctx.textAlign = 'left';
}

function draw() {
    drawBackground();
    for (let i = 0; i < trunk.length; i++) drawSegment(trunk[i], i);
    drawChunks();
    if (state !== 'idle') drawLumberjack();
    if (state === 'running') drawBars();
}

// --- Input ---
/** One chop input: chops while running, otherwise moves the run along. */
function action(side) {
    if (state === 'running') chop(side);
    else if (state === 'cleared') nextLevel();
    else startGame();
}

/** Space / Enter / the button: never chops, only moves the run along. */
function advance() {
    if (state === 'running') return;
    if (state === 'cleared') nextLevel();
    else startGame();
}

document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        action('left');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        action('right');
    } else if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        advance();
    }
});

canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (state !== 'running') {
        advance();
        return;
    }
    // The canvas is scaled by CSS, so the half is measured on the rendered box.
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    chop(x < rect.width / 2 ? 'left' : 'right');
});

btnStart.addEventListener('click', e => {
    e.stopPropagation();
    advance();
});

// --- Init ---
best = 0;
try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { /* private browsing */ }
bestEl.textContent = best;
state = 'idle';
level = 1;
planks = 0;
score = 0;
trunk = buildTrunk();
player = { side: 'left' };
timer = 1;
chunks = [];
chopFlash = 0;
showStage();
scoreEl.textContent = score;
draw();
