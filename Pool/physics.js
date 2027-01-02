// 8-Ball Pool: the table and the balls on it. Never touches the page.
//
// Time moves in steps of TICK, whatever the frame rate, so a shot always ends
// the same. The computer relies on that to try shots out, and so do saves.

// --- The table ---
const TABLE_W = 800;
const TABLE_H = 440;
const PLAY = { x0: 40, y0: 40, x1: 760, y1: 400 }; // the cushions; balls stay inside
const R = 10;                                      // radius of a ball
const HEAD = { x: 220, y: 220 };                   // the cue ball starts here
const APEX = { x: 560, y: 220 };                   // the front of the rack
const MID = (PLAY.x0 + PLAY.x1) / 2;
const POCKETS = [PLAY.y0, PLAY.y1].flatMap((y) => [PLAY.x0, MID, PLAY.x1].map((x) => ({ x, y })));

// --- Motion, in pixels and seconds ---
const TICK = 1 / 240;
const MAX_SPEED = 1150;      // of the cue ball at full power: under half a ball a tick
const STOP_SPEED = 6;        // slower than this is at rest
const CUSHION_BOUNCE = 0.86; // speed kept off a cushion
const BALL_BOUNCE = 0.985;   // and off another ball

// The rack from the front, with the 8 in the middle.
const RACK = [[1], [9, 2], [10, 8, 3], [11, 7, 14, 4], [5, 13, 15, 6, 12]];
const RACK_GAP = 0.8;        // daylight between racked balls, so a break travels by collisions
const RACK_JOSTLE = 0.15;    // and how far each may sit from its place, so no two breaks are the same

const kindOf = (id) => (id === 0 ? 'cue' : id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe');

class World {
    /** A table with this much drag and pockets of this radius. Nothing is racked yet. */
    constructor({ friction, pocket }) {
        this.friction = friction;
        this.pocket = pocket;
        this.balls = Array.from({ length: 16 }, (_, id) => ({ id, kind: kindOf(id), x: 0, y: 0, vx: 0, vy: 0, potted: true }));
        this.shot = { first: null, potted: [] }; // what the last shot hit first, and what it put down
    }

    get live() { return this.balls.filter((b) => !b.potted); }

    get moving() { return this.balls.some((b) => b.vx !== 0 || b.vy !== 0); }

    rack(random = Math.random) {
        const jostle = () => (random() * 2 - 1) * RACK_JOSTLE;
        const place = (id, x, y) => Object.assign(this.balls[id], { x, y, vx: 0, vy: 0, potted: false });
        place(0, HEAD.x, HEAD.y);
        const across = 2 * R + RACK_GAP;
        RACK.forEach((row, r) => row.forEach((id, i) => {
            place(id, APEX.x + r * across * Math.sqrt(3) / 2 + jostle(), APEX.y + (i - r / 2) * across + jostle());
        }));
        return this;
    }

    copy() {
        const world = new World(this);
        world.balls = this.balls.map((b) => ({ ...b }));
        world.shot = { first: this.shot.first, potted: [...this.shot.potted] };
        return world;
    }

    /** Where each ball lies, by number: [x, y], or null if it is down. */
    save() { return this.balls.map((b) => (b.potted ? null : [b.x, b.y])); }

    load(spots) {
        spots.forEach((spot, id) => {
            Object.assign(this.balls[id], { vx: 0, vy: 0, potted: !spot }, spot && { x: spot[0], y: spot[1] });
        });
    }

    strike(angle, power) {
        this.shot = { first: null, potted: [] };
        Object.assign(this.balls[0], { vx: Math.cos(angle) * MAX_SPEED * power, vy: Math.sin(angle) * MAX_SPEED * power });
    }

    /** Plays the shot out at once. */
    run() { while (this.moving) this.tick(); }

    tick() {
        const { live } = this;
        for (const b of live) {
            const speed = Math.hypot(b.vx, b.vy);
            if (!speed) continue;
            b.x += b.vx * TICK;
            b.y += b.vy * TICK;
            const next = speed - this.friction * TICK;
            const keep = next > STOP_SPEED ? next / speed : 0;
            b.vx *= keep;
            b.vy *= keep;
            if (POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < this.pocket)) {
                Object.assign(b, { potted: true, vx: 0, vy: 0 });
                this.shot.potted.push(b.id);
            } else {
                bounce(b);
            }
        }
        if (this.collide(live)) separate(live);
    }

    /** Resolves every pair that touches, as equal masses. Returns whether any did. */
    collide(live) {
        let touched = false;
        for (let i = 0; i < live.length; i++) {
            for (let j = i + 1; j < live.length; j++) {
                const a = live[i];
                const b = live[j];
                const hit = part(a, b);
                if (!hit) continue;
                touched = true;
                const closing = (b.vx - a.vx) * hit.x + (b.vy - a.vy) * hit.y;
                if (closing < 0) {
                    const push = -(1 + BALL_BOUNCE) * closing / 2;
                    a.vx -= push * hit.x;
                    a.vy -= push * hit.y;
                    b.vx += push * hit.x;
                    b.vy += push * hit.y;
                }
                if (a.id === 0 && this.shot.first === null) this.shot.first = b.id;
            }
        }
        return touched;
    }

    /** Puts a ball back at a point, or as near to it as there is room. */
    spot(id, at) {
        const ball = this.balls[id];
        const free = ({ x, y }) => this.live.every((b) => b === ball || Math.hypot(b.x - x, b.y - y) > 2 * R + 1)
            && POCKETS.every((p) => Math.hypot(p.x - x, p.y - y) > this.pocket + R);
        let place = at;
        for (let n = 0; !free(place); n++) { // round and round, further out each time
            const angle = (n % 24) / 24 * 2 * Math.PI;
            const far = 3 * (1 + Math.floor(n / 24));
            place = {
                x: clamp(at.x + Math.cos(angle) * far, PLAY.x0 + R, PLAY.x1 - R),
                y: clamp(at.y + Math.sin(angle) * far, PLAY.y0 + R, PLAY.y1 - R),
            };
        }
        Object.assign(ball, { x: place.x, y: place.y, vx: 0, vy: 0, potted: false });
    }
}

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

function bounce(b) {
    if (b.x < PLAY.x0 + R) { b.x = PLAY.x0 + R; b.vx = Math.abs(b.vx) * CUSHION_BOUNCE; }
    if (b.x > PLAY.x1 - R) { b.x = PLAY.x1 - R; b.vx = -Math.abs(b.vx) * CUSHION_BOUNCE; }
    if (b.y < PLAY.y0 + R) { b.y = PLAY.y0 + R; b.vy = Math.abs(b.vy) * CUSHION_BOUNCE; }
    if (b.y > PLAY.y1 - R) { b.y = PLAY.y1 - R; b.vy = -Math.abs(b.vy) * CUSHION_BOUNCE; }
}

/** Moves two balls apart if they overlap. Returns the direction from a to b, or null. */
function part(a, b) {
    if (a.potted || b.potted) return null;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) >= 2 * R || Math.abs(dy) >= 2 * R) return null;
    const apart = Math.hypot(dx, dy);
    if (apart >= 2 * R || apart === 0) return null;
    const x = dx / apart;
    const y = dy / apart;
    const push = (2 * R - apart) / 2;
    a.x -= x * push;
    a.y -= y * push;
    b.x += x * push;
    b.y += y * push;
    return { x, y };
}

/** Pushing one pair apart can press another together: two more rounds settle a cluster. */
function separate(live) {
    for (let round = 0; round < 2; round++) {
        for (let i = 0; i < live.length; i++) {
            for (let j = i + 1; j < live.length; j++) part(live[i], live[j]);
        }
    }
}

/**
 * Where the cue ball is when it first touches something: { x, y, far, ball, line }.
 * `ball` is the one it meets, or null for a cushion, and `line` the way that ball will go.
 */
function guideFor(world, angle) {
    const cue = world.balls[0];
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const wall = (at, d, low, high) => (d > 0 ? (high - R - at) / d : d < 0 ? (low + R - at) / d : Infinity);
    let far = Math.min(wall(cue.x, dx, PLAY.x0, PLAY.x1), wall(cue.y, dy, PLAY.y0, PLAY.y1));
    let met = null;
    for (const b of world.live) {
        if (b === cue) continue;
        const along = (b.x - cue.x) * dx + (b.y - cue.y) * dy;
        const aside = (b.x - cue.x) * dy - (b.y - cue.y) * dx;
        if (along <= 0 || Math.abs(aside) >= 2 * R) continue;
        const reach = Math.max(0, along - Math.sqrt(4 * R * R - aside * aside));
        if (reach < far) {
            far = reach;
            met = b;
        }
    }
    const x = cue.x + dx * far;
    const y = cue.y + dy * far;
    return { x, y, far, ball: met && met.id, line: met && { x: (met.x - x) / (2 * R), y: (met.y - y) / (2 * R) } };
}
