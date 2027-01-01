// Zacchaeus Climb: the size of things, the twelve boughs, and how their
// branches grow. Nothing here touches the page.

const WIDTH = 400;
const HEIGHT = 600;
const PLAYER_W = 34;
const PLAYER_H = 34;
const PLATFORM_W = 68;
const PLATFORM_H = 14;

// Pixels per millisecond, and per ms² for gravity.
const GRAVITY = 0.0018;
const JUMP_VELOCITY = 0.62;    // every ordinary bounce: rises about 107 px
const SPRING_VELOCITY = 0.88;  // off a springy branch: about 215 px
const MOVE_SPEED = 0.32;       // steering
const MOVING_SPEED = 0.12;     // a swaying branch

const START_Y = HEIGHT - 80;         // the branch each bough starts from
const CAMERA_LINE = HEIGHT * 0.4;    // the world scrolls once he is above this
const LOOKOUT_Y = CAMERA_LINE + 60;  // where the lookout comes to rest

const MIN_GAP = 55;
const MAX_GAP = 95; // comfortably below an ordinary bounce

/**
 * length: pixels from the first branch to the lookout.
 * gap: vertical space between branches. width: of a branch.
 * moving, springy, frail: share of the branches that are of that kind.
 * twigs: chance of a dry twig beside a branch. figs: chance of a fig near one.
 * wind: how fast a gust pushes him.
 */
const STAGES = [
    { name: 'The Lowest Bough', hint: 'Land on the leafy branches', length: 1600, gap: [55, 75], width: 76, figs: 0.3, sky: ['#7fb2d9', '#f6e3b4'], verse: 'Jesus entered Jericho and was passing through.', ref: 'Luke 19:1' },
    { name: 'The Dry Twigs', hint: 'Bare twigs snap: keep off them', length: 1800, gap: [55, 80], width: 72, twigs: 0.4, figs: 0.3, sky: ['#74addb', '#f3e5bd'], verse: 'A man was there by the name of Zacchaeus; he was a chief tax collector and was wealthy.', ref: 'Luke 19:2' },
    { name: 'The Swaying Limb', hint: 'Pale branches sway from side to side', length: 2000, gap: [55, 82], width: 70, moving: 0.4, twigs: 0.1, figs: 0.3, sky: ['#68a8de', '#e9ebcf'], verse: 'He wanted to see who Jesus was, but because he was short he could not see over the crowd.', ref: 'Luke 19:3' },
    { name: 'The Young Shoots', hint: 'Curled shoots spring you higher', length: 2200, gap: [60, 88], width: 68, springy: 0.25, moving: 0.15, twigs: 0.15, figs: 0.7, sky: ['#5ea3df', '#dfeedd'], verse: 'So he ran ahead and climbed a sycamore-fig tree to see him, since Jesus was coming that way.', ref: 'Luke 19:4' },
    { name: 'The Old Wood', hint: 'Cracked branches bear you once', length: 2400, gap: [58, 88], width: 68, frail: 0.4, twigs: 0.1, figs: 0.35, sky: ['#589fe0', '#d8edec'], verse: 'I lift up my eyes to the mountains—where does my help come from?', ref: 'Psalm 121:1' },
    { name: 'The Breeze off the Jordan', hint: 'Steer against the wind', length: 2600, gap: [58, 86], width: 70, moving: 0.15, springy: 0.05, figs: 0.35, wind: 0.06, sky: ['#6bb0e0', '#cfe9ea'], verse: 'Seek the Lord while he may be found; call on him while he is near.', ref: 'Isaiah 55:6' },
    { name: 'The Slender Boughs', hint: 'Narrow branches: aim well', length: 2800, gap: [60, 88], width: 54, moving: 0.15, springy: 0.1, figs: 0.35, sky: ['#5a9fd8', '#f0ebcb'], verse: 'You will seek me and find me when you seek me with all your heart.', ref: 'Jeremiah 29:13' },
    { name: 'The Broken Side', hint: 'More dead wood than living', length: 3000, gap: [60, 90], width: 66, frail: 0.3, springy: 0.08, twigs: 0.75, figs: 0.35, sky: ['#5795cf', '#f4e2b8'], verse: 'Ask and it will be given to you; seek and you will find.', ref: 'Matthew 7:7' },
    { name: 'The Dancing Leaves', hint: 'Hardly a branch keeps still', length: 3200, gap: [60, 88], width: 62, moving: 0.8, twigs: 0.1, figs: 0.35, sky: ['#5b8dc6', '#f7d9a6'], verse: 'Let everything that has breath praise the Lord.', ref: 'Psalm 150:6' },
    { name: 'The High Wind', hint: 'Stronger gusts up here', length: 3400, gap: [60, 88], width: 64, frail: 0.15, springy: 0.1, twigs: 0.25, figs: 0.35, wind: 0.095, sky: ['#6685bd', '#f9cf98'], verse: 'Though he may stumble, he will not fall, for the Lord upholds him with his hand.', ref: 'Psalm 37:24' },
    { name: 'The Thinnest Branches', hint: 'Narrow, and many bear you once', length: 3600, gap: [62, 92], width: 50, frail: 0.45, moving: 0.15, springy: 0.05, figs: 0.35, sky: ['#7a86ba', '#fbc88f'], verse: 'That person is like a tree planted by streams of water, which yields its fruit in season.', ref: 'Psalm 1:3' },
    { name: 'The Top of the Tree', hint: 'He is coming down the road', length: 3800, gap: [62, 92], width: 56, moving: 0.3, frail: 0.2, springy: 0.1, twigs: 0.3, figs: 0.4, wind: 0.06, sky: ['#8a8fbd', '#ffcf92'], verse: 'When Jesus reached the spot, he looked up and said to him, “Zacchaeus, come down immediately. I must stay at your house today.”', ref: 'Luke 19:5' },
];

/** How far the world scrolls on a bough before the lookout is in place. */
const climbOf = (i) => STAGES[i].length - (START_Y - LOOKOUT_Y);

// ---------------------------------------------------------------------------
// Random numbers that can be repeated (mulberry32)
// ---------------------------------------------------------------------------

let rngState = 0;
function seedRng(s) { rngState = s >>> 0; }
function rand() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rand() * (b - a);

// ---------------------------------------------------------------------------
// The tree goes round: its left edge joins its right
// ---------------------------------------------------------------------------

const wrapX = (x) => ((x % WIDTH) + WIDTH) % WIDTH;

/** The shorter way from a to b, negative to the left. */
function wrapDelta(a, b) {
    const d = wrapX(b - a);
    return d > WIDTH / 2 ? d - WIDTH : d;
}

/** Whether two spans meet, given that the tree goes round. */
function overlaps(x1, w1, x2, w2) {
    return Math.abs(wrapDelta(x1 + w1 / 2, x2 + w2 / 2)) < (w1 + w2) / 2;
}

// ---------------------------------------------------------------------------
// Growing the branches
// ---------------------------------------------------------------------------

/** Milliseconds from leaving a branch to coming down on one `gap` higher. */
function airTime(gap) {
    const apex = JUMP_VELOCITY ** 2 / (2 * GRAVITY);
    return JUMP_VELOCITY / GRAVITY + Math.sqrt((2 * (apex - gap)) / GRAVITY);
}

/** How far apart the middles of two branches may be, with something to spare. */
function reach(gap, width, wind) {
    return 0.6 * airTime(gap) * (MOVE_SPEED - wind) + 0.35 * (width + PLAYER_W);
}

function makeBranch(type, middle, y, w) {
    return { x: middle - w / 2, y, w, h: PLATFORM_H, type, alive: true, vx: 0 };
}

/** The kind of the next branch. He cannot wait on a frail one for a swaying one. */
function pickType(spec, below) {
    const { moving = 0, springy = 0, frail = 0 } = spec;
    const r = rand();
    if (r < springy) return 'springy';
    if (r < springy + frail) return 'frail';
    if (r < springy + frail + moving && below.type !== 'frail') return 'moving';
    return 'normal';
}

/** The next branch up, always within reach of `below`. */
function growBranch(spec, below, y) {
    const w = spec.width;
    const type = pickType(spec, below);
    const limit = reach(below.y - y, w, spec.wind || 0);
    // A swaying branch comes to him, or takes him where he needs to be.
    const free = type === 'moving' || below.type === 'moving';
    const from = below.x + below.w / 2;
    let middle = from;
    for (let tries = 0; tries < 30; tries++) {
        const m = between(w / 2, WIDTH - w / 2);
        const across = Math.abs(wrapDelta(from, m));
        if (free || (across <= limit && across > w / 3)) {
            middle = m;
            break;
        }
    }
    middle = Math.max(w / 2, Math.min(WIDTH - w / 2, middle));
    const branch = makeBranch(type, middle, y, w);
    if (type === 'moving') branch.vx = rand() < 0.5 ? -MOVING_SPEED : MOVING_SPEED;
    return branch;
}

/** A dry twig level with a branch, on the roomier side of it. */
function growTwig(branch) {
    const w = branch.w;
    const middle = branch.x + w / 2;
    const right = middle < WIDTH / 2;
    const m = right ? between(middle + w + 12, WIDTH - w / 2) : between(w / 2, middle - w - 12);
    return makeBranch('breakable', m, branch.y, w);
}

/** A fig hanging a little above a branch and off to one side. */
function growFig(branch) {
    const side = rand() < 0.5 ? -1 : 1;
    const x = wrapX(branch.x + branch.w / 2 + side * between(45, 95));
    return { x: Math.max(14, Math.min(WIDTH - 14, x)), y: branch.y - between(30, 70) };
}
