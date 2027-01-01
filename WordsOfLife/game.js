// Words of Life — a typing game with the words of twelve Bible verses (John 6:68).
// The rules and all the state. Words fall in the order of the verse; type them to
// catch them before they cross the line. A dropped word costs a life and falls again.

const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4;     // verses
const SCORE_PER_LETTER = 10;
const NOTHING_DROPPED = 100;
const NO_WRONG_LETTERS = 100;
const GROUND = 40;              // height of the ground, below the line
const EDGE = 10;                // least room between a word and the side
const SPACE = 14;               // and between two words side by side
const LINE_H = 44;              // words closer than this up and down must not overlap
const WORD_FONT = 'bold 26px "Consolas", "Menlo", monospace';

// For the first verse and the last: letters a second a player must type to keep
// up, and seconds a word takes to fall. `times` multiplies the verse bonuses.
const PACES = {
    gentle: { name: 'Gentle', cps: [0.9, 1.8], fall: [16, 11], times: 1 },
    steady: { name: 'Steady', cps: [1.6, 3.2], fall: [12, 8], times: 2 },
    swift: { name: 'Swift', cps: [3, 6], fall: [8, 5], times: 3 },
};
const FINDING = 2;              // finding a word takes as long as typing this many letters

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let random = Math.random;       // the tests put in their own

// The field, in its own units. resizeField() changes these to suit the screen.
let WIDTH = 700;
let HEIGHT = 560;
let DANGER_Y = HEIGHT - GROUND; // words past this line cost a life

let state = 'idle';             // idle, running, paused, cleared or over
let won = false;
let pace = loadPace();
let level = 1;                  // the verse in hand, from 1
let score = 0;
let best = loadBest();
let reached = loadReached();
let lives = START_LIVES;

let words = [];                 // on the field: { text, at, typed, x, y, speed, width }, lowest first
let activeWord = null;
let queue = [];                 // still to fall: { text, at }
let caught = new Set();         // places in the verse that have been filled
let toCatch = 0;                // how many words of the verse fall
let spawnTimer = 0;             // milliseconds to the next word

let early = 0;                  // points for catching words high up, paid with the verse
let dropped = 0;
let slips = 0;                  // wrong letters
let bonus = { early: 0, dropped: 0, clean: 0, total: 0 };

const verse = () => VERSES[level - 1];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** From the first verse's value to the last's. */
const ramp = ([from, to]) => from + ((to - from) * (level - 1)) / (VERSES.length - 1);

/** Units a second. */
const fallSpeed = () => DANGER_Y / ramp(PACES[pace].fall);

/** Milliseconds from the start of one word to the next. */
const spawnInterval = (text) => ((text.length + FINDING) / ramp(PACES[pace].cps)) * 1000;

// ---------------------------------------------------------------------------
// The field
// ---------------------------------------------------------------------------

/** A new size of field, with the words in play kept in proportion. */
function resizeField(width, height) {
    const across = width / WIDTH;
    const line = height - GROUND;
    const down = line / DANGER_Y;
    WIDTH = width;
    HEIGHT = height;
    DANGER_Y = line;
    for (const w of words) {
        w.x = clamp(w.x * across, EDGE, Math.max(EDGE, WIDTH - w.width - EDGE));
        w.y *= down;
        w.speed *= down;
    }
}

/** A place across the top for a word this wide, clear of the words just above the field. */
function findX(width, y) {
    const near = words.filter((w) => Math.abs(w.y - y) < LINE_H);
    const room = Math.max(0, WIDTH - width - 2 * EDGE);
    const gapAt = (x) => Math.min(Infinity, ...near.map((w) => Math.max(w.x - x - width, x - w.x - w.width)));
    let x = EDGE + random() * room;
    for (let tries = 0; tries < 20 && gapAt(x) < SPACE; tries++) x = EDGE + random() * room;
    if (gapAt(x) >= SPACE) return x;
    // Unlucky, or a tight fit: hard against a side or a word, wherever there is most room.
    return [EDGE, EDGE + room, ...near.flatMap((w) => [w.x + w.width + SPACE, w.x - width - SPACE])]
        .filter((at) => at >= EDGE && at <= EDGE + room)
        .reduce((a, b) => (gapAt(b) > gapAt(a) ? b : a));
}

function spawnWord(text, x, at = -1) {
    ctx.font = WORD_FONT;
    const { width } = ctx.measureText(text);
    const y = -24;
    const word = { text, at, typed: 0, x: x === undefined ? findX(width, y) : x, y, speed: fallSpeed(), width };
    words.push(word);
    return word;
}

/** Sends the next word when its time comes, or at once if the field is empty. */
function sendWords(dtMs) {
    spawnTimer -= dtMs;
    if (!queue.length || (words.length && spawnTimer > 0)) return;
    const { text, at } = queue.shift();
    spawnWord(text, undefined, at);
    spawnTimer = spawnInterval(text);
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function step(dtMs) {
    if (state !== 'running') return;
    sendWords(dtMs);
    update(dtMs);
}

/** Lets the words fall. */
function update(dtMs) {
    for (const w of [...words]) {
        w.y += (w.speed * dtMs) / 1000;
        if (w.y > DANGER_Y) dropWord(w);
        if (state !== 'running') return;
    }
}

function removeWord(w) {
    words = words.filter((other) => other !== w);
    if (activeWord === w) activeWord = null;
}

function dropWord(w) {
    removeWord(w);
    if (w.at >= 0) queue.unshift({ text: w.text, at: w.at });
    dropped++;
    lives--;
    showDrop(w);
    updateHud();
    if (lives <= 0) endGame();
}

function catchWord(w) {
    const points = w.text.length * SCORE_PER_LETTER;
    score += points;
    early += Math.round(points * clamp(1 - w.y / DANGER_Y, 0, 1));
    removeWord(w);
    showCatch(w, points);
    if (w.at >= 0) {
        caught.add(w.at);
        fillGap(w.at);
    }
    updateHud();
    if (toCatch > 0 && caught.size === toCatch) finishVerse();
}

// ---------------------------------------------------------------------------
// Typing
// ---------------------------------------------------------------------------

function typeKey(key) {
    if (state !== 'running') return;
    const ch = key.toLowerCase();
    if (!/^[a-z]$/.test(ch)) return;

    if (!activeWord) {
        // The lowest word that begins with this letter.
        activeWord = words.filter((w) => w.text[0] === ch)
            .reduce((low, w) => (low && low.y >= w.y ? low : w), null);
    }
    if (!activeWord || activeWord.text[activeWord.typed] !== ch) {
        slips++;
        showSlip();
        return;
    }
    activeWord.typed++;
    if (activeWord.typed === activeWord.text.length) catchWord(activeWord);
}

/** Lets go of the word being typed, so that another can be. */
function letGo() {
    if (state !== 'running' || !activeWord) return;
    activeWord.typed = 0;
    activeWord = null;
}

// ---------------------------------------------------------------------------
// From verse to verse
// ---------------------------------------------------------------------------

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    startVerse(n);
}

/** Puts a verse on the field with none of its words caught. */
function loadVerse(n) {
    level = n;
    words = [];
    activeWord = null;
    queue = fallingWords(verse().text);
    toCatch = queue.length;
    caught = new Set();
    spawnTimer = 0;
    early = 0;
    dropped = 0;
    slips = 0;
    showVerse();
    updateHud();
}

function startVerse(n) {
    loadVerse(n);
    state = 'running';
    hideOverlay();
}

function finishVerse() {
    bonus = {
        early,
        dropped: dropped ? 0 : NOTHING_DROPPED,
        clean: slips ? 0 : NO_WRONG_LETTERS,
    };
    bonus.total = (bonus.early + bonus.dropped + bonus.clean) * PACES[pace].times;
    score += bonus.total;
    if (level === VERSES.length) {
        won = true;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives++;
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    keepBest();
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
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
