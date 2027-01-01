// Leaped over a Wall: lays out the course of a level. The same level always gives the same course.

// The world is 1280 by 720, whatever the size of the window. The runner stays at PLAYER_X and
// the course comes to meet them, between CEILING_Y and GROUND_Y.
const WORLD_W = 1280;
const WORLD_H = 720;
const GROUND_Y = 620;
const CEILING_Y = 100;
const MIDDLE_Y = 360;
const PLAYER_X = 300;
const PLAYER_SIZE = 40;

const COINS_PER_LEVEL = 3;
const MODE_GATE_REACH = 45; // a mode gate takes hold this far before its middle

/** A repeatable stand-in for Math.random (mulberry32). */
function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The line, always at 45 degrees, that the lightning tunnels are cut along. */
function zigzag(random, length) {
    const nodes = [{ x: 0, y: MIDDLE_Y }];
    let x = 0, y = MIDDLE_Y, direction = 1;
    while (x < length) {
        const reach = 100 + random() * 350;
        const wanted = y + direction * reach;
        const turned = Math.max(240, Math.min(480, wanted));
        x += reach - Math.abs(wanted - turned);
        y = turned;
        nodes.push({ x, y });
        direction *= -1;
    }
    return nodes;
}

/** The height of the middle of the tunnels at a place along the course. */
function tunnelMiddle(nodes, x) {
    let low = 0, high = nodes.length - 1;
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (nodes[middle].x <= x) low = middle; else high = middle;
    }
    const a = nodes[low], b = nodes[high];
    if (!b || x > b.x || b.x === a.x) return b ? b.y : a.y;
    return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
}

/** Where a block is after `time` seconds of the run. Most blocks stay put; some slide up and down. */
function blockAt(block, time) {
    if (!block.slide) return block;
    const { from, range, speed, phase } = block.slide;
    const offset = Math.sin(phase + time * speed) * range;
    if (from === 'top') return { x: block.x, w: block.w, y: block.y, h: block.h + offset };
    return { x: block.x, w: block.w, y: block.y + offset, h: Math.max(0, block.h - offset) };
}

/** How each mode lays its obstacles. Each takes the builder `b` and returns with b.x moved on. */
const LAY = {
    run(b, roll) {
        const { difficulty, random, x, up } = b;
        const floor = (height) => (up ? GROUND_Y - height : CEILING_Y + height); // a point this far off the floor
        const step = (at, height, w, h) => b.block(at, up ? GROUND_Y - height : CEILING_Y + height - h, w, h);
        if (difficulty < 0.3) {
            if (roll < 0.5) b.thorns(x, 1);
            else step(x + 100, 40, 120, 40);
        } else if (difficulty < 0.7) {
            if (roll < 0.4) {
                b.thorns(x, 2);
            } else if (roll < 0.7) {
                step(x + 100, up ? 40 : 20, 80, 20);
                step(x + 300, 80, 80, 20);
            } else {
                b.thorns(x + 40, 2);
                b.orb(x + 60, floor(80));
            }
        } else if (roll < 0.25) {
            b.thorns(x, 3);
        } else if (roll < 0.5) {
            step(x + 150, 30, 40, 30);
            b.thorns(x + 150, 1, floor(30));
        } else if (roll < 0.75) {
            b.orb(x + 100, floor(100));
            b.wheel(x + 100, floor(20), 40);
            step(x + 350, 80, 80, 20);
        } else {
            b.orb(x + 50, floor(50));
            b.wheel(x + 200, MIDDLE_Y, 40);
            step(x + 350, 180, 100, 20);
        }
        b.x += 650 - difficulty * 250 + random() * 200;
    },

    hail(b, roll) {
        const { difficulty, random } = b;
        b.x += 300 + random() * 200 - difficulty * 100;
        const x = b.x;
        if (difficulty < 0.3) {
            b.thorns(x, 1, GROUND_Y, true);
            if (roll > 0.5) b.thorns(x + 200, 1, CEILING_Y, false);
        } else if (difficulty < 0.7) {
            if (roll < 0.4) {
                b.block(x, MIDDLE_Y - 20, 150, 40);
            } else {
                const up = random() > 0.5;
                b.thorns(x, 2, up ? GROUND_Y : CEILING_Y, up);
            }
        } else if (roll < 0.3) {
            b.wheel(x, MIDDLE_Y + random() * 100 - 50, 40);
        } else if (roll < 0.6) {
            b.wheel(x, GROUND_Y - 50, 40);
            b.wheel(x + 400, CEILING_Y + 50, 40);
        } else {
            b.gap(x, 60, CEILING_Y + 120 + random() * 40, 180);
            b.x += 350;
        }
    },

    cloud(b, roll) {
        const { difficulty, random, x } = b;
        const space = Math.max(160, 280 - difficulty * 100);
        const slides = b.slides && random() < (difficulty < 0.7 ? 0.4 : 0.6);
        if (difficulty < 0.3) {
            b.gap(x, 60, MIDDLE_Y + Math.sin(x / 300) * 80 - space / 2, space);
            b.x += 650;
        } else if (difficulty < 0.7) {
            if (roll < 0.5) {
                b.block(x, CEILING_Y, 60, 180);
                b.block(x + 300, GROUND_Y - 180, 60, 180);
                b.x += 650;
            } else {
                b.block(x + 100, CEILING_Y, 60, 180, slides && { from: 'top', range: 40, speed: 2.5, phase: 0 });
                b.wheel(x + 350, MIDDLE_Y, 50);
                b.x += 500;
            }
        } else if (roll < 0.4) {
            const middle = MIDDLE_Y + Math.sin(x / 200) * 130;
            b.wheel(x, Math.max(CEILING_Y + 50, Math.min(GROUND_Y - 50, middle)), 45);
            b.gap(x, 40, middle - space / 2 - 20, space + 40);
            b.x += 650;
        } else if (roll < 0.7) {
            const low = CEILING_Y + 180 + space;
            b.block(x, CEILING_Y, 50, 180);
            b.block(x + 350, low, 50, GROUND_Y - low, slides && { from: 'bottom', range: 50, speed: 3, phase: Math.PI });
            b.block(x + 700, CEILING_Y, 50, 180);
            b.x += 1050;
        } else {
            b.wheel(x + 150, MIDDLE_Y - 120, 45);
            b.wheel(x + 150, MIDDLE_Y + 120, 45);
            b.x += 600;
        }
    },

    wind(b, roll) {
        const { difficulty, random, x } = b;
        const space = Math.max(260, 450 - difficulty * 180);
        if (difficulty < 0.3) {
            b.gap(x, 80, MIDDLE_Y + Math.sin(x / 300) * 80 - space / 2, space);
            b.x += 600;
        } else if (difficulty < 0.7) {
            if (roll < 0.5) {
                b.gap(x, 60, MIDDLE_Y + Math.sin(x / 200) * 120 - space / 2, space);
            } else {
                const slides = b.slides && random() < 0.7;
                const low = CEILING_Y + 200 + space;
                const phase = random() * Math.PI * 2;
                b.block(x + 100, CEILING_Y, 60, 200, slides && { from: 'top', range: 60, speed: 2, phase });
                if (low < GROUND_Y) b.block(x + 350, low, 60, GROUND_Y - low, slides && { from: 'bottom', range: 60, speed: 2, phase });
            }
            b.x += 600;
        } else {
            if (roll < 0.3) {
                b.wheel(x + 200, MIDDLE_Y, 50);
                b.wheel(x + 400, MIDDLE_Y - 120, 40);
                b.wheel(x + 400, MIDDLE_Y + 120, 40);
            } else if (roll < 0.6) {
                const middle = MIDDLE_Y + Math.sin(x / 250) * 120;
                b.wheel(x, Math.max(CEILING_Y + 50, Math.min(GROUND_Y - 50, middle)), 45);
                b.gap(x, 50, middle - space / 2 - 20, space + 40);
            } else {
                const middle = MIDDLE_Y + Math.sin(x / 300) * 100;
                b.block(x, Math.max(CEILING_Y, middle - space / 2 - 30), 200, 30);
                b.block(x, Math.min(GROUND_Y - 30, middle + space / 2), 200, 30);
                b.wheel(x + 100, Math.max(CEILING_Y + 40, Math.min(GROUND_Y - 40, middle)), 30);
            }
            b.x += 650;
        }
    },

    lightning(b) {
        const { difficulty, random, x } = b;
        const space = Math.max(100, 180 - difficulty * 70);
        const end = x + 500 + random() * 600;
        for (const at of [x, end]) b.gap(at, 40, tunnelMiddle(b.nodes, at) - space, space * 2);
        b.tunnels.push({ x: x + 40, end, space });
        b.x = end + 300;
    },
};

/** Whether the two gates that change the pace belong here, and if so lays one. True if it did. */
function layGate(b, mode, roll) {
    const { random } = b;
    const wander = () => MIDDLE_Y + random() * 150 - 75;
    const backToWalk = (y) => {
        b.gates.push({ kind: 'pace', x: b.x, y, pace: 1, faster: b.pace < 1 });
        b.pace = 1;
    };
    // The late levels do not ask for lightning at a changed pace.
    if (b.index >= 59 && b.nearLightning) {
        if (b.pace !== 1) { backToWalk(MIDDLE_Y); b.x += 300; }
        return false;
    }
    if (b.pace !== 1 && b.x - b.paceSince > (b.pace > 1 ? 10000 : 6000)) {
        backToWalk(wander());
        b.x += 400;
        return true;
    }
    if (roll >= 0.15 || mode === 'lightning' || b.pace !== 1) return false;
    if (random() < 0.5) {
        b.pace = random() < 0.6 ? 1.5 : 0.7;
        b.paceSince = b.x;
        b.gates.push({ kind: 'pace', x: b.x, y: wander(), pace: b.pace, faster: b.pace > 1 });
        b.x += 400;
    } else {
        b.gates.push({ kind: 'turn', x: b.x, y: wander() });
        b.up = !b.up;
        b.x += 800; // room to fall all the way to the other side
    }
    return true;
}

/** `count` of the places given, spread evenly from first to last. */
function spread(places, count) {
    if (places.length <= count) return places;
    return Array.from({ length: count }, (_, i) => places[Math.floor((i + 0.5) * places.length / count)]);
}

/**
 * The course of a level:
 *   solids       thorns, blocks and wheels, from left to right
 *   tunnels      stretches of the zigzag `nodes` that have walls
 *   orbs, coins  what can be caught on the way
 *   gates        what changes the mode, the pace or the way down; `at` is where each takes hold
 *   checkpoints  one at the end of each section
 *   length       how far there is to run before the goal
 */
function buildCourse(level, seed = level.seed) {
    const random = seededRandom(seed);
    const coinPlaces = [];
    const b = {
        random, index: level.index, difficulty: level.difficulty, slides: level.index >= 49,
        x: 1200, up: true, pace: 1, paceSince: 0, nearLightning: false,
        nodes: zigzag(random, 110000),
        solids: [], tunnels: [], orbs: [], gates: [], checkpoints: [],
        thorns(x, count, y = this.up ? GROUND_Y : CEILING_Y, up = this.up) {
            for (let i = 0; i < count; i++) this.solids.push({ type: 'thorn', x: x + i * 40, y, up, left: x + i * 40, right: x + i * 40 + 40 });
        },
        block(x, y, w, h, slide = null) {
            if (h > 0) this.solids.push({ type: 'block', x, y, w, h, slide: slide || null, left: x, right: x + w });
        },
        wheel(x, y, r) { this.solids.push({ type: 'wheel', x, y, r, left: x - r, right: x + r }); },
        /** Blocks from the ceiling and the ground, with a gap left between them. */
        gap(x, w, top, space) {
            this.block(x, CEILING_Y, w, top - CEILING_Y);
            this.block(x, top + space, w, GROUND_Y - top - space);
        },
        orb(x, y) { this.orbs.push({ x, y }); },
    };

    level.seq.forEach((mode, section) => {
        if (section > 0) {
            b.gates.push({ kind: 'mode', x: b.x, y: MIDDLE_Y, mode });
            b.x += 800;
            b.up = true;
        }
        b.nearLightning = mode === 'lightning' || level.seq[section + 1] === 'lightning';
        const end = b.x + 4000 + level.difficulty * 3500;
        while (b.x < end) {
            const roll = random();
            if (layGate(b, mode, roll)) continue;
            LAY[mode](b, roll);
            if (mode === 'lightning') continue;
            const wander = MIDDLE_Y + (random() - 0.5) * 180;
            const height = { run: 130, hail: 90 }[mode];
            coinPlaces.push({ x: b.x - 150, y: height ? (b.up ? GROUND_Y - height : CEILING_Y + height) : wander });
        }
        // Clear ground on both sides of the checkpoint.
        b.solids = b.solids.filter((s) => Math.abs(s.x - b.x) >= 400);
        const flying = mode !== 'run' && mode !== 'hail';
        b.checkpoints.push({
            x: b.x, mode, up: b.up,
            y: flying ? MIDDLE_Y - PLAYER_SIZE / 2 : b.up ? GROUND_Y - PLAYER_SIZE : CEILING_Y,
        });
        b.x += 500;
    });

    const gates = b.gates.map((g) => ({ ...g, at: g.kind === 'mode' ? g.x - MODE_GATE_REACH : g.x }));
    return {
        solids: b.solids.sort((p, q) => p.left - q.left),
        tunnels: b.tunnels, nodes: b.nodes, orbs: b.orbs, gates, checkpoints: b.checkpoints,
        coins: spread(coinPlaces, COINS_PER_LEVEL).map((c, id) => ({ ...c, id })),
        goal: { x: b.x, y: MIDDLE_Y },
        length: b.x - PLAYER_X,
    };
}
