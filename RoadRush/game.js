// Riders in Haste: the rules. step(ms) moves everything on; the tests call it too.

const START_LIVES = 3;
const MOST_LIVES = 5;
const START_LANE = 1;
const SAFE_MS = 1600;        // after a stumble nothing can be bumped
const TICK_MS = 10;
const MOUNT_EVERY = 3;       // a fresh mount, and a life with it

const RIDE_UNITS = 20;       // a point for each this many ridden
const LETTER_POINTS = 50;
const LETTER_MORE = 10;      // for each letter before it in the run
const LETTER_MOST = 100;
const ROAD_POINTS = 100;     // times the road's number
const EVERY_LETTER = 250;
const LIFE_POINTS = 500;     // at the journey's end

// A bump is judged a little inside what is drawn.
const EASE_X = 5;
const EASE_Y = 6;

let state = 'idle'; // idle | running | paused | cleared | over
let won = false;
let level = 1;      // the road, from 1
let road;           // what buildRoad() laid
let dist = 0;       // how far has been ridden on it
let player;         // { lane, x }: x slides after lane
let score = 0;
let lives = START_LIVES;
let safe = 0;       // ms left of being forgiven
let streak = 0;     // letters delivered in a row
let delivered = 0;  // on this road
let gained = false; // whether the last road cleared brought a life
let carried = 0;    // in this game, on the roads before
let reached = loadReached();
let best = loadBest();

/** Units a second. */
const pace = () => ROADS[level - 1].speed * (1 + RISE * Math.min(1, dist / road.length));

function loadRoad(n) {
    level = n;
    road = buildRoad(n);
    dist = 0;
    player = { lane: START_LANE, x: laneX(START_LANE) };
    safe = streak = delivered = 0;
}

function begin() {
    state = 'running';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = carried = 0;
    lives = START_LIVES;
    won = false;
    loadRoad(n);
    begin();
}

function nextRoad() {
    carried += delivered;
    loadRoad(level + 1);
    begin();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') begin();
}

function endGame() {
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearRoad() {
    score += ROAD_POINTS * level;
    if (delivered === road.letters.length && delivered) score += EVERY_LETTER;
    if (level === ROADS.length) {
        score += LIFE_POINTS * lives;
        won = true;
        endGame();
        return;
    }
    gained = level % MOUNT_EVERY === 0 && lives < MOST_LIVES;
    if (gained) lives++;
    state = 'cleared';
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    updateHud();
    showScreen('cleared');
}

/** Steers for this lane, as near as the road allows. */
function headFor(lane) {
    if (state === 'running') player.lane = Math.min(LANES - 1, Math.max(0, lane));
}

const hop = (by) => headFor(player.lane + by);

/** Whether the rider is on this thing. */
function touches(t) {
    const top = topOf(t, dist);
    const x = xOf(t, dist);
    const { w, len } = KINDS[t.kind];
    return top < RIDER_Y + RIDER_H - EASE_Y && top + len > RIDER_Y + EASE_Y
        && x < player.x + RIDER_W - EASE_X && x + w > player.x + EASE_X;
}

function deliver(letter) {
    letter.gain = Math.min(LETTER_MOST, LETTER_POINTS + LETTER_MORE * streak);
    letter.givenAt = dist;
    score += letter.gain;
    streak++;
    delivered++;
}

function stumble() {
    lives--;
    streak = 0;
    safe = SAFE_MS;
    if (lives <= 0) endGame();
}

function tick(ms) {
    const before = dist;
    dist = Math.min(road.length, dist + (pace() * ms) / 1000);
    score += Math.floor(dist / RIDE_UNITS) - Math.floor(before / RIDE_UNITS);
    safe = Math.max(0, safe - ms);

    const to = laneX(player.lane);
    const most = (LANE_W / HOP_MS) * ms;
    player.x += Math.min(most, Math.max(-most, to - player.x));

    for (const letter of road.letters) {
        if (letter.gain || letter.missed) continue;
        if (touches(letter)) {
            deliver(letter);
        } else if (topOf(letter, dist) > RIDER_Y + RIDER_H) {
            letter.missed = true;
            streak = 0;
        }
    }
    if (!safe && road.things.some(touches)) stumble();
    if (state === 'running' && dist >= road.length) clearRoad();
}

/** Moves the game on by this many ms, in ticks small enough that nothing is skipped. */
function step(ms) {
    for (let left = ms; left > 0 && state === 'running'; left -= TICK_MS) tick(Math.min(TICK_MS, left));
    updateHud();
}
