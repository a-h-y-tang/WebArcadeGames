// Bread upon the Waters: the picture. It is drawn in the river's own units; fitBoard()
// in ui.js decides how many real pixels that comes to. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const WOOD = '#8a5a30';
const DARK_WOOD = '#5f3b1d';
const SAIL = '#f6ead0';
const CRUST = '#d9963f';
const CRUMB = '#f7d79a';
const RED = '#c4513d';

const screenY = (y) => viewH - BOAT_FOOT - (y - distance);

const box = (x, y, w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
};

const shape = (colour, ...points) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();
};

const oval = (x, y, rx, ry, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
};

const line = (colour, width, ...points) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
};

function label(text, x, y, size, colour) {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(10, 24, 32, 0.8)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

/** Runs a drawing with x, y as its middle. */
function at(x, y, paint) {
    ctx.save();
    ctx.translate(x, y);
    paint();
    ctx.restore();
}

/** Always the same number from 0 to 1 for the same row, so that trees stay put. */
function scatter(n, salt) {
    const v = Math.sin(n * 127.1 + salt * 311.7 + level * 74.7) * 43758.5453;
    return v - Math.floor(v);
}

// ---------------------------------------------------------------------------
// The land and the water
// ---------------------------------------------------------------------------

function bankLine(side, out) {
    for (let sy = -8; sy <= viewH + 8; sy += 8) {
        ctx.lineTo(riverAt(distance + viewH - BOAT_FOOT - sy)[side] + out, sy);
    }
}

const TREES = {
    palm() {
        line(WOOD, 4, [0, 10], [2, -8]);
        for (const a of [-2.8, -2.2, -1.5, -0.8, -0.3]) {
            line('#4d7a3a', 4, [2, -8], [2 + Math.cos(a) * 9, -10 + Math.sin(a) * 6], [2 + Math.cos(a) * 16, -5 + Math.sin(a) * 7]);
        }
    },
    cypress() {
        box(-2, 8, 4, 6, DARK_WOOD);
        oval(0, -4, 7, 15, '#2f5540');
        oval(-2, -6, 3, 10, '#3d6a50');
    },
    bush() {
        oval(-6, 2, 8, 7, '#4a7038');
        oval(6, 3, 9, 7, '#55803f');
        oval(0, -3, 9, 8, '#639048');
    },
    stone() {
        shape('#7d6650', [-13, 8], [-9, -5], [1, -10], [11, -3], [14, 8]);
        shape('#a58a6d', [-9, -5], [1, -10], [4, -2], [-5, 2]);
    },
};

function drawLand() {
    const { look } = river();
    box(0, 0, VIEW_W, viewH, look.land);
    const first = Math.max(0, Math.floor((distance - BOAT_FOOT) / ROW_H) - 1);
    const last = Math.min(rows.length - 1, first + Math.ceil(viewH / ROW_H) + 3);
    for (let n = last; n >= first; n--) {
        for (const side of [0, 1]) {
            const edge = side ? rows[n].right + 26 : rows[n].left - 26;
            const room = side ? VIEW_W - edge : edge;
            const pick = scatter(n, side);
            if (room < 6) continue;
            const x = edge + (side ? 1 : -1) * scatter(n, side + 2) * room;
            const y = screenY((n + 0.5) * ROW_H);
            if (pick < 0.24) at(x, y, TREES[look.tree]);
            else if (pick < 0.6) oval(x, y, 5 + pick * 8, 2.5, 'rgba(0, 0, 0, 0.09)');
        }
    }
}

function drawWater() {
    const { look, current } = river();
    const paint = (out, colour) => {
        ctx.beginPath();
        bankLine('left', -out);
        for (let sy = viewH + 8; sy >= -8; sy -= 8) {
            ctx.lineTo(riverAt(distance + viewH - BOAT_FOOT - sy).right + out, sy);
        }
        ctx.fillStyle = colour;
        ctx.fill();
    };
    paint(9, look.shore);
    paint(0, look.water);

    // Ripples. Where there is a current they slant and slide the way it runs.
    const slide = current * clock;
    const first = Math.floor((distance - BOAT_FOOT) / 26);
    for (let n = first; n * 26 < distance + viewH; n++) {
        const y = Math.max(0, n * 26);
        const b = riverAt(y);
        const width = b.right - b.left - 44;
        for (const k of [0, 1]) {
            const p = scatter(n, 5 + k) * width + slide;
            const x = b.left + 22 + (((p % width) + width) % width);
            const sy = screenY(y);
            if (current) {
                const d = Math.sign(current) * 9;
                line('rgba(255, 255, 255, 0.34)', 2, [x - d, sy - 4], [x + d * 0.6, sy], [x - d, sy + 4]);
            } else {
                line('rgba(255, 255, 255, 0.17)', 2, [x - 8, sy], [x - 3, sy - 2], [x + 3, sy], [x + 8, sy - 2]);
            }
        }
    }
}

// ---------------------------------------------------------------------------
// What is on it
// ---------------------------------------------------------------------------

const person = (x, y, robe) => {
    oval(x, y + 2, 5, 5, robe);
    oval(x, y - 2, 3.4, 3.4, '#a9714a');
};

const PICTURES = {
    raft({ w, h }) {
        for (let i = 0; i < 4; i++) box(-w / 2, -h / 2 + i * 4.6, w, 3.8, i % 2 ? '#b98a55' : '#a87844');
        box(-w / 2 + 6, -h / 2, 3, h, DARK_WOOD);
        box(w / 2 - 9, -h / 2, 3, h, DARK_WOOD);
        person(-6, 0, '#5f86b8');
        person(7, 0, RED);
    },
    reed({ w, vx }) {
        ctx.scale(vx < 0 ? -1 : 1, 1);
        shape('#c9ad55', [-w / 2, -8], [-w / 2 + 6, 7], [w / 2 - 6, 7], [w / 2, -8], [w / 2 - 9, 0], [-w / 2 + 9, 0]);
        line('#8d7430', 1.5, [-8, 0], [-8, 7]);
        line('#8d7430', 1.5, [8, 0], [8, 7]);
        person(0, -5, '#7a5a9c');
    },
    swift({ w, vx }) {
        ctx.scale(vx < 0 ? -1 : 1, 1);
        shape(RED, [-w / 2, 2], [-w / 2 + 6, 10], [w / 2 - 8, 10], [w / 2, 2]);
        line(DARK_WOOD, 2, [-2, 3], [-2, -14]);
        shape(SAIL, [-1, -14], [13, 1], [-1, 1]);
        shape('#e4d2ac', [-3, -10], [-12, 1], [-3, 1]);
    },
    rest({ w, h }) {
        box(-w / 2, -h / 2, w, h, WOOD);
        for (let y = -h / 2 + 5; y < h / 2; y += 7) box(-w / 2, y, w, 1.5, DARK_WOOD);
        // A palm shelter, a jar of water and figs.
        shape('#4f8a45', [-w / 2 - 3, -2], [0, -h / 2 - 5], [w / 2 + 3, -2]);
        line('#79b361', 1.5, [0, -h / 2 - 5], [0, -2]);
        line('#79b361', 1.5, [0, -h / 2 - 5], [-9, -2]);
        line('#79b361', 1.5, [0, -h / 2 - 5], [9, -2]);
        oval(-5, 8, 4.5, 6, '#e8c07a');
        box(-7, 1, 4, 3, '#c79548');
        for (const [x, y] of [[4, 6], [8, 9], [4, 11]]) oval(x, y, 2.6, 2.6, '#6d3f73');
    },
    rock({ w, h }) {
        oval(0, 4, w / 2 + 4, h / 2, 'rgba(255, 255, 255, 0.3)');
        shape('#5d6268', [-w / 2, 7], [-w / 2 + 6, -7], [-2, -h / 2], [w / 2 - 6, -6], [w / 2, 7], [4, h / 2]);
        shape('#858b91', [-w / 2 + 6, -7], [-2, -h / 2], [w / 2 - 6, -6], [2, 0]);
    },
};

function drawGate({ w, h, open }) {
    const half = w / 2;
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * half, 0);
        ctx.scale(side, 1);
        if (open) {
            // Swung back along the bank, up the river.
            box(-9, -58, 9, 50, WOOD);
            box(-9, -40, 9, 3, DARK_WOOD);
            box(-9, -22, 9, 3, DARK_WOOD);
        } else {
            box(-half, -h / 2 + 3, half, h - 6, WOOD);
            for (let x = 12; x < half; x += 14) box(-x, -h / 2 + 3, 3, h - 6, DARK_WOOD);
            box(-half, -2, half, 4, '#b07c45');
        }
        box(-4, -20, 30, 40, '#8f8577');
        box(-4, -20, 30, 7, '#b5aa98');
        for (let x = -4; x < 26; x += 12) box(x, -26, 7, 7, '#b5aa98');
        ctx.restore();
    }
    if (open) return;
    person(0, -h / 2 - 1, '#3f7f77'); // the keeper, on the gate
}

function drawBoat() {
    if (boat.safe > 0 && state === 'playing' && Math.floor(boat.safe * 10) % 2) return;
    const w = 27;
    const h = 38;
    const lean = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 0.13;
    at(boat.x, viewH - BOAT_FOOT, () => {
        ctx.rotate(lean);
        shape('rgba(255, 255, 255, 0.28)', [0, -h / 2 - 5], [w / 2 + 7, h / 2 + 8], [-w / 2 - 7, h / 2 + 8]); // the wake
        const pull = Math.sin(distance / 9) * 5;
        for (const side of [-1, 1]) {
            for (const y of [-3, 8]) {
                line('#e0b87a', 2.5, [side * 8, y], [side * (w / 2 + 9), y + pull]);
                oval(side * (w / 2 + 10), y + pull, 3, 2, '#f3dcae');
            }
        }
        const hull = (inset, colour) => {
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.moveTo(0, -h / 2 + inset);
            ctx.quadraticCurveTo(w / 2 - inset + 3, -h / 4, w / 2 - inset, h / 4);
            ctx.lineTo(w / 2 - inset - 4, h / 2 - inset);
            ctx.lineTo(-w / 2 + inset + 4, h / 2 - inset);
            ctx.lineTo(-w / 2 + inset, h / 4);
            ctx.quadraticCurveTo(-w / 2 + inset - 3, -h / 4, 0, -h / 2 + inset);
            ctx.fill();
        };
        hull(0, '#f1d9a6');
        hull(2.5, WOOD);
        oval(0, -6, 6.5, 6, '#c79548'); // the basket
        for (const [x, y] of [[-2.5, -7], [2.5, -6.5], [0, -3.5]]) oval(x, y, 3, 2.4, CRUMB);
        person(0, 9, '#f6f0e2');
    });
}

function drawLoaf() {
    at(loaf.x, screenY(loaf.y), () => {
        ctx.rotate(clock * 7);
        oval(0, 0, 8, 6, CRUST);
        oval(0, -1, 6, 3.8, CRUMB);
        line(CRUST, 1.4, [-3, -3], [-1, 2]);
        line(CRUST, 1.4, [1, -4], [3, 1]);
    });
}

function drawEffect(e) {
    const t = e.age / e.life;
    const y = screenY(e.y);
    ctx.globalAlpha = 1 - t * t;
    if (e.kind === 'text') {
        label(e.text, clamp(e.x, 30, VIEW_W - 30), y - 16 - t * 26, 17, '#ffe7a8');
    } else if (e.kind === 'fed') {
        // On its way home, with thanks.
        at(e.x + e.side * t * 46, y, () => PICTURES[e.type]({ ...KINDS[e.type], vx: e.side }));
    } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        const size = e.kind === 'splash' ? 40 : 14;
        for (const r of [0.4, 1]) {
            ctx.beginPath();
            ctx.ellipse(e.x, y, size * r * (0.3 + t), size * r * (0.3 + t) * 0.7, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    ctx.globalAlpha = 1;
}

function draw() {
    const scale = canvas.width / VIEW_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    drawLand();
    drawWater();
    // From far to near, so that what is nearer is drawn over what is behind it.
    for (const o of [...things].sort((a, b) => b.y - a.y)) {
        const y = screenY(o.y);
        if (y < -70 || y > viewH + 90) continue;
        at(o.x, y, () => (o.type === 'gate' ? drawGate(o) : PICTURES[o.type](o)));
    }
    drawBoat();
    if (loaf) drawLoaf();
    effects.forEach(drawEffect);
    if (state === 'playing' && strength <= LOW) {
        label(resting ? 'Resting' : 'Find a place to rest!', VIEW_W / 2, 30, 18, '#ffd3a0');
    }
}
