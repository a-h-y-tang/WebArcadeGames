// Ice Like Morsels: the picture. Reads the state in game.js and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// Edge, face and lit side of each kind of ice.
const ICE = {
    white: ['#b9dcec', '#eef8fd', '#ffffff'],
    blue: ['#2f78c4', '#78b4ee', '#b6d9fb'],
    green: ['#3f9c86', '#9fe0cb', '#d3f6ea'],
};

function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
}

function poly(points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
}

/** Draws a thing, and again at the far side for any part of it over an edge. */
function drawAt(thing, reach, paint) {
    const places = (v, size) => [v, ...(v < reach ? [v + size] : []), ...(v > size - reach ? [v - size] : [])];
    for (const x of places(thing.x, WIDTH)) {
        for (const y of places(thing.y, HEIGHT)) {
            ctx.save();
            ctx.translate(x, y);
            paint();
            ctx.restore();
        }
    }
}

function drawWater(now) {
    const [top, low] = water().water;
    const deep = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    deep.addColorStop(0, top);
    deep.addColorStop(1, low);
    ctx.fillStyle = deep;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Short ripples, scattered evenly, that sway a little.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1.5;
    const sway = calm.matches ? 0 : Math.sin(now / 1400) * 5;
    for (let i = 0; i < 46; i++) {
        const x = (i * 137.5) % WIDTH;
        const y = (i * 61.8 + 12) % HEIGHT;
        const w = 9 + (i % 4) * 3;
        ctx.beginPath();
        ctx.moveTo(x - w + sway, y);
        ctx.quadraticCurveTo(x + sway, y - 5, x + w + sway, y);
        ctx.stroke();
    }
}

/** Streaks along the wind, and an arrow in the corner that says which way. */
function drawWind(now) {
    if (!water().wind) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.rotate(windAngle);
    const run = calm.matches ? 0 : now * 0.09;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
        const x = ((i * 211 + run) % 760) - 380;
        const y = i * 54 - 351;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 34, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(WIDTH - 26, 26);
    ctx.fillStyle = 'rgba(8, 20, 34, 0.55)';
    circle(0, 0, 17);
    ctx.fill();
    ctx.rotate(windAngle);
    ctx.fillStyle = '#ffffff';
    poly([[11, 0], [1, -6], [1, -2], [-10, -2], [-10, 2], [1, 2], [1, 6]]);
    ctx.fill();
    ctx.restore();
}

function drawFloe(f) {
    const [edge, face, lit] = ICE[f.kind];
    const ring = (k) => f.shape.map((s, i) => {
        const a = (i / f.shape.length) * Math.PI * 2;
        return [Math.cos(a) * f.r * s * k, Math.sin(a) * f.r * s * k];
    });
    drawAt(f, f.r * 1.2 + 4, () => {
        ctx.save();
        ctx.translate(2, 4); // the ice under the water
        ctx.rotate(f.turn);
        ctx.fillStyle = 'rgba(5, 20, 35, 0.35)';
        poly(ring(1.05));
        ctx.fill();
        ctx.restore();

        ctx.rotate(f.turn);
        ctx.fillStyle = face;
        ctx.strokeStyle = edge;
        ctx.lineWidth = f.size + 1;
        ctx.lineJoin = 'round';
        poly(ring(1));
        ctx.fill();
        ctx.stroke();
        const inner = ring(0.62);
        ctx.fillStyle = lit;
        poly(inner);
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ring(1).forEach(([x, y], i) => {
            if (i % 2) return;
            ctx.moveTo(...inner[i]);
            ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (f.kind === 'blue') { // a ring while whole, a crack once hit
            ctx.strokeStyle = '#1c4f8a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (f.hits > 1) ctx.arc(0, 0, f.r * 0.36, 0, Math.PI * 2);
            else [[-0.8, -0.2], [-0.25, 0.12], [0.1, -0.22], [0.35, 0.2], [0.8, 0.02]].forEach(([x, y]) => ctx.lineTo(x * f.r, y * f.r));
            ctx.stroke();
        }
        if (f.kind === 'green') { // a curl, the way it bends
            ctx.strokeStyle = '#2b7a67';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, f.r * 0.34, 0, Math.PI * 1.4);
            ctx.stroke();
        }
    });
}

function drawBoat(now) {
    if (state === 'idle' || state === 'over') return;
    // Safe, it blinks, or for less motion is only faint.
    if (safe > 0) ctx.globalAlpha = calm.matches || Math.floor(safe / 150) % 2 ? 0.45 : 1;
    const pull = keys.row && state === 'running' ? Math.sin(now / 90) * 0.5 : 0.15;
    drawAt(boat, 26, () => {
        ctx.rotate(boat.angle);
        if (keys.row) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (const side of [-1, 1]) {
                ctx.moveTo(side * 4, 14);
                ctx.lineTo(side * 9, 24);
            }
            ctx.stroke();
        }
        ctx.strokeStyle = '#e8c48c';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(side * 4, 1);
            ctx.lineTo(side * 16, 1 + pull * 14);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.quadraticCurveTo(10, -4, 7, 13);
        ctx.lineTo(-7, 13);
        ctx.quadraticCurveTo(-10, -4, 0, -16);
        ctx.closePath();
        ctx.fillStyle = '#9a5a2a';
        ctx.strokeStyle = '#ffdca0';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = spread > 0 ? '#ffd75e' : '#5c3315';
        ctx.fillRect(-5, 5, 10, 4);
        ctx.fillStyle = '#d8412f'; // the rower's coat, and head
        circle(0, -1, 4.6);
        ctx.fill();
        ctx.fillStyle = '#f3c9a0';
        circle(0, -2, 2.6);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

function drawCruse() {
    if (!cruse) return;
    if (cruse.life < 3000 && !calm.matches && Math.floor(cruse.life / 200) % 2) return; // about to go
    drawAt(cruse, 22, () => {
        ctx.strokeStyle = 'rgba(255, 215, 94, 0.8)';
        ctx.lineWidth = 2;
        circle(0, 0, 17);
        ctx.stroke();
        ctx.fillStyle = '#c4703a';
        ctx.beginPath();
        ctx.ellipse(0, 2, 9, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d4a22';
        ctx.fillRect(-5, -12, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, -12, 5, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawSalt() {
    for (const s of salt) {
        ctx.globalAlpha = clamp(s.life / 200, 0.2, 1);
        ctx.fillStyle = '#fff2b8';
        for (const [dx, dy] of [[0, 0], [-2.6, 1.8], [2.4, 2.2], [0.4, -2.8]]) {
            circle(s.x + dx, s.y + dy, 1.7);
            ctx.fill();
        }
    }
    ctx.globalAlpha = 1;
}

function drawSplashes() {
    ctx.lineWidth = 2;
    for (const s of splashes) {
        const gone = s.age / 500;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * (1 - gone)})`;
        circle(s.x, s.y, s.r * (0.6 + gone * 0.7));
        ctx.stroke();
    }
}

function draw(now) {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawWater(now);
    drawSplashes();
    drawCruse();
    floes.forEach(drawFloe);
    drawSalt();
    drawBoat(now);
    drawWind(now);
}
