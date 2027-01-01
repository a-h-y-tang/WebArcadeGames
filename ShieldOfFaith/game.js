// Shield of Faith: the rules. Nothing here knows about the page or the time of day.
// Lengths are in field units (600 × 500, whatever size it is drawn) and times in seconds.

const WIDTH = 600;
const HEIGHT = 500;
const GROUND = 470;
const ROOF = 444;                       // where a dart meets a village
const VILLAGES = [63, 143, 223, 379, 459, 539]; // the middle of each
const TOWER = { x: 300, y: 440 };       // where the rays leave from
const LOWEST = GROUND - 10;             // the lowest a shield can be raised

const DT = 1 / 120;
const RAYS = 25;                        // for each place
const RAY_SPEED = 550;
const SHIELD_RADIUS = 42;
const SHIELD_TIME = 14 / 15;            // half of it growing, half shrinking

const DART_POINTS = 25;
const VILLAGE_POINTS = 100;             // for each that is lit at the end of a place
const RAY_POINTS = 5;                   // and for each ray kept back

const FIRST_DART = 1;
const DART_GAP = [0.6, 1.5];            // the shortest and the longest time between two darts at the first place
// From place to place there are more darts, which fall faster and closer together.
const DARTS = [8, 11, 13, 15, 17, 18, 19, 20, 21, 22, 23, 24];

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const isLast = (place) => place === PLACES.length - 1;
const dartCount = (place) => DARTS[place];
const dartSpeed = (place) => 55 * (1 + 0.1 * place);
const gapScale = (place) => 1 - 0.045 * place;
const litCount = (run) => run.lit.filter(Boolean).length;
const dartsLeft = (run) => run.toCome + run.darts.length;

/** A place at its beginning. `lit` says which villages are; `seed` decides where the darts come. */
function newRun({ place = 0, score = 0, lit = VILLAGES.map(() => true), seed = 1 } = {}) {
    return {
        place,
        score,
        lit: [...lit],
        begun: score,                   // what a saved game goes back to
        rays: RAYS,
        toCome: dartCount(place),
        wait: FIRST_DART,               // until the next dart
        darts: [],                      // { x, y, fromX, vx, vy, village }
        beams: [],                      // rays on their way: { x, y, toX, toY }
        shields: [],                    // { x, y, age }
        luck: seed >>> 0,
    };
}

/** The next number from 0 up to 1 of this run's own chance (mulberry32). */
function chance(run) {
    run.luck = (run.luck + 0x6d2b79f5) >>> 0;
    let t = run.luck;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

/** The nearest point where a shield can be raised. */
const inSky = (x, y) => ({ x: clamp(x, 0, WIDTH), y: clamp(y, 0, LOWEST) });

/** How large a shield is at that age. */
const shieldRadius = (age) => SHIELD_RADIUS * Math.max(0, 1 - Math.abs((2 * age) / SHIELD_TIME - 1));

/** Sends a ray up to open a shield there. False if there is no ray, or nothing left to shield from. */
function raiseShield(run, x, y) {
    if (run.rays < 1 || !dartsLeft(run)) return false;
    const to = inSky(x, y);
    run.beams.push({ x: TOWER.x, y: TOWER.y, toX: to.x, toY: to.y });
    run.rays--;
    return true;
}

/** Looses a dart at a village that is still lit. */
function looseDart(run) {
    const lit = VILLAGES.flatMap((_, i) => (run.lit[i] ? [i] : []));
    const village = lit[Math.floor(chance(run) * lit.length)];
    const x = chance(run) * WIDTH;
    const dx = VILLAGES[village] - x;
    const scale = dartSpeed(run.place) / Math.hypot(dx, ROOF);
    run.darts.push({ x, y: 0, fromX: x, vx: dx * scale, vy: ROOF * scale, village });
    run.toCome--;
    run.wait = (DART_GAP[0] + chance(run) * (DART_GAP[1] - DART_GAP[0])) * gapScale(run.place);
}

function moveBeams(run, now) {
    const reach = RAY_SPEED * DT;
    run.beams = run.beams.filter((b) => {
        const dx = b.toX - b.x;
        const dy = b.toY - b.y;
        const left = Math.hypot(dx, dy);
        if (left <= reach) {
            const shield = { x: b.toX, y: b.toY, age: 0 };
            run.shields.push(shield);
            now.opened.push(shield);
            return false;
        }
        b.x += (dx / left) * reach;
        b.y += (dy / left) * reach;
        return true;
    });
}

function moveDarts(run, now) {
    run.darts = run.darts.filter((d) => {
        d.x += d.vx * DT;
        d.y += d.vy * DT;
        // The shield comes first: a dart it meets at the very roof does no harm.
        if (run.shields.some((s) => Math.hypot(d.x - s.x, d.y - s.y) <= shieldRadius(s.age))) {
            run.score += DART_POINTS;
            now.quenched.push(d);
            return false;
        }
        if (d.y < ROOF) return true;
        if (run.lit[d.village]) {
            run.lit[d.village] = false;
            now.struck.push(d.village);
        }
        return false;
    });
}

/** After the third, sixth and ninth place one dark village is lit again. Returns which, or null. */
function relight(run) {
    const dark = run.lit.indexOf(false);
    if (dark < 0 || isLast(run.place) || (run.place + 1) % 3) return null;
    run.lit[dark] = true;
    return dark;
}

/**
 * One step of DT. Says what came of it: darts quenched, shields opened, villages
 * struck, and how the place ended ('cleared' or 'over') if it did. A cleared place
 * also says what it paid for, and which village is lit again.
 */
function step(run) {
    const now = { quenched: [], opened: [], struck: [], end: null, villages: 0, rays: 0, relit: null };
    for (const s of run.shields) s.age += DT;
    run.shields = run.shields.filter((s) => s.age < SHIELD_TIME);
    moveBeams(run, now);
    run.wait -= DT;
    if (run.toCome && run.wait <= 0) looseDart(run);
    moveDarts(run, now);

    if (!litCount(run)) {
        now.end = 'over';
    } else if (!dartsLeft(run) && !run.beams.length && !run.shields.length) {
        now.end = 'cleared';
        now.villages = litCount(run);
        now.rays = run.rays;
        run.score += now.villages * VILLAGE_POINTS + now.rays * RAY_POINTS;
        now.relit = relight(run);
    }
    return now;
}
