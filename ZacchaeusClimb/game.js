// Zacchaeus Climb: the state of a climb and what moves it on. The page is only
// reached through ui.js (showScreen, hideOverlay, updateHud). The names are the
// genre's: `player` is Zacchaeus, `platforms` are branches.

const LIVES = 3;
const FIG_POINTS = 50;
const LIFE_POINTS = 500;   // for each life left at the top of the tree
const CATCH_MS = 900;      // how long he sits on the branch that caught him
const WIND_CALM = 3200;
const WIND_BLOW = 2600;
const MAX_STEP = 16;       // longer frames are taken in pieces

let state = 'idle';        // idle | running | paused | cleared | over | won
let stage = 0;             // the bough, from 0
let player, platforms, figs, facing;
let generated;             // the highest branch grown so far
let height = 0;            // climbed on this bough, in pixels
let bank = 0;              // points from earlier boughs, and from figs
let score = 0;             // bank + height
let lives = LIVES;
let best = loadBest();
let reached = loadReached();
let catchTime = 0;
let windClock = 0;
let clock = 0;             // time played on this bough, for the drawing
let floaters = [];         // "+50" and the like

// ---------------------------------------------------------------------------
// The branches in view
// ---------------------------------------------------------------------------

function fillPlatformsUpTo(topLimit) {
    const spec = STAGES[stage];
    const lookoutY = START_Y - spec.length + height;
    while (generated.y > topLimit && generated.type !== 'lookout') {
        const left = generated.y - lookoutY;
        if (left <= MAX_GAP) {
            generated = makeBranch('lookout', WIDTH / 2, lookoutY, WIDTH);
            platforms.push(generated);
            return;
        }
        // Never leaves a sliver of a gap under the lookout.
        const gap = Math.min(between(...spec.gap), left - MIN_GAP);
        generated = growBranch(spec, generated, generated.y - gap);
        platforms.push(generated);
        if (generated.type !== 'moving' && rand() < (spec.twigs || 0)) platforms.push(growTwig(generated));
        if (rand() < spec.figs) figs.push(growFig(generated));
    }
}

function scrollBy(delta) {
    for (const p of platforms) p.y += delta;
    // Still tracked if it is no longer in the list.
    if (!platforms.includes(generated)) generated.y += delta;
    for (const f of figs) f.y += delta;
    for (const f of floaters) f.y += delta;
    height += delta;
    platforms = platforms.filter((p) => p.y <= HEIGHT + 40);
    figs = figs.filter((f) => f.y <= HEIGHT + 40);
    fillPlatformsUpTo(-PLATFORM_H);
}

function loadStage(i) {
    stage = i;
    height = 0;
    windClock = 0;
    clock = 0;
    catchTime = 0;
    floaters = [];
    figs = [];
    generated = makeBranch('normal', WIDTH / 2, START_Y, PLATFORM_W);
    platforms = [generated];
    fillPlatformsUpTo(-PLATFORM_H);
    player = { x: (WIDTH - PLAYER_W) / 2, y: START_Y - PLAYER_H, vx: 0, vy: 0, w: PLAYER_W, h: PLAYER_H };
    facing = 1;
}

// ---------------------------------------------------------------------------
// A climb
// ---------------------------------------------------------------------------

function startGame(from = 0, seed = Date.now()) {
    seedRng(seed);
    bank = 0;
    score = 0;
    lives = LIVES;
    beginStage(from);
}

function beginStage(i) {
    loadStage(i);
    player.vy = -JUMP_VELOCITY;
    state = 'running';
    hideOverlay();
    updateHud();
}

function nextStage() {
    lives = Math.min(LIVES, lives + 1);
    beginStage(stage + 1);
}

function finishStage() {
    player.vy = 0;
    height = climbOf(stage); // he may land before the view has quite caught up
    countScore();
    bank = score;
    if (stage === STAGES.length - 1) {
        score += lives * LIFE_POINTS;
        endClimb('won');
        return;
    }
    if (reached < stage + 2) {
        reached = stage + 2;
        store.set(REACHED_KEY, reached);
    }
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endClimb(how) {
    state = how;
    keepBest();
    updateHud();
    showScreen(how);
}

function endGame() { endClimb('over'); }

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

/** A fall costs a life; the lowest branch in view catches him. */
function fall() {
    lives--;
    if (lives <= 0) {
        lives = 0;
        endGame();
        return;
    }
    for (const p of platforms) if (p.type === 'frail') p.alive = true;
    let catcher = null;
    for (const p of platforms) {
        if (p.type === 'breakable' || p.type === 'lookout' || p.y > HEIGHT - 60) continue;
        if (!catcher || p.y > catcher.y) catcher = p;
    }
    if (!catcher) {
        catcher = makeBranch('normal', WIDTH / 2, START_Y, PLATFORM_W);
        platforms.push(catcher);
    }
    sitOn(catcher);
    player.vy = 0;
    catchTime = CATCH_MS;
    player.seat = catcher;
    updateHud();
}

function sitOn(p) {
    player.x = p.x + (p.w - player.w) / 2;
    player.y = p.y - player.h;
}

// ---------------------------------------------------------------------------
// Moving on by dt milliseconds
// ---------------------------------------------------------------------------

function step(dt) {
    for (let left = dt; left > 0 && state === 'running'; left -= MAX_STEP) {
        advance(Math.min(left, MAX_STEP));
    }
}

/** The push of the wind now: 0 when calm, and each gust the other way. */
function windNow() {
    const strength = STAGES[stage].wind || 0;
    const cycle = WIND_CALM + WIND_BLOW;
    if (!strength || windClock % cycle < WIND_CALM) return 0;
    return Math.floor(windClock / cycle) % 2 ? -strength : strength;
}

function advance(dt) {
    clock += dt;
    windClock += dt;
    swayBranches(dt);
    floaters.forEach((f) => { f.t -= dt; });
    floaters = floaters.filter((f) => f.t > 0);

    if (catchTime > 0) {
        sitOn(player.seat);
        catchTime -= dt;
        if (catchTime <= 0) player.vy = -JUMP_VELOCITY;
        return;
    }

    const dir = steering();
    if (dir) facing = dir;
    player.x += (dir * MOVE_SPEED + windNow()) * dt;
    if (player.x > WIDTH) player.x -= WIDTH;
    else if (player.x + player.w < 0) player.x += WIDTH;

    const feet = player.y + player.h;
    // Exact for constant gravity, so a bounce is as high at any frame rate.
    player.y += player.vy * dt + (GRAVITY * dt * dt) / 2;
    player.vy += GRAVITY * dt;

    pickFigs();
    if (player.vy > 0) land(feet);
    if (state !== 'running') return;

    if (player.y < CAMERA_LINE) {
        const delta = Math.min(CAMERA_LINE - player.y, climbOf(stage) - height);
        if (delta > 0) {
            player.y += delta;
            scrollBy(delta);
        }
    }
    countScore();
    if (player.y > HEIGHT) fall();
}

function countScore() {
    const now = bank + Math.floor(height);
    if (now === score) return;
    score = now;
    updateHud();
}

function swayBranches(dt) {
    for (const p of platforms) {
        if (p.type !== 'moving') continue;
        p.x += p.vx * dt;
        if (p.x <= 0) {
            p.x = 0;
            p.vx = Math.abs(p.vx);
        } else if (p.x + p.w >= WIDTH) {
            p.x = WIDTH - p.w;
            p.vx = -Math.abs(p.vx);
        }
    }
}

/** Comes down on the highest branch his feet passed since `before`. */
function land(before) {
    const now = player.y + player.h;
    let on = null;
    for (const p of platforms) {
        if (!p.alive || p.y < before - 0.01 || p.y > now) continue;
        if (!overlaps(player.x, player.w, p.x, p.w)) continue;
        if (p.type === 'breakable') p.alive = false; // snaps, and he falls on through
        else if (!on || p.y < on.y) on = p;
    }
    if (!on) return;
    player.y = on.y - player.h;
    if (on.type === 'lookout') {
        finishStage();
        return;
    }
    player.vy = on.type === 'springy' ? -SPRING_VELOCITY : -JUMP_VELOCITY;
    if (on.type === 'frail') on.alive = false;
    // Broken branches above him grow back, or the next one could be out of reach.
    for (const p of platforms) if (p.type === 'frail' && p.y < on.y) p.alive = true;
}

function pickFigs() {
    figs = figs.filter((f) => {
        const near = overlaps(player.x, player.w, f.x - 8, 16)
            && f.y + 9 > player.y && f.y - 9 < player.y + player.h;
        if (near) {
            bank += FIG_POINTS;
            floaters.push({ x: f.x, y: f.y, text: `+${FIG_POINTS}`, t: 800 });
        }
        return !near;
    });
}
