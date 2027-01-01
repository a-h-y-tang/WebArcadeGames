// Locust Swarm: the picture. Reads the state in game.js and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const COLOURS = {
    a: ['#5f8f1f', '#a9cf5c'],
    b: ['#82b32a', '#cbe57f'],
    c: ['#b7dd3f', '#eef9b4'],
    H: ['#8a5a2c', '#d9a765'],
    L: ['#e0762b', '#ffc98a'],
};
const SOIL = '#4a3220';

function ellipse(x, y, rx, ry, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
}

function line(...points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function drawBackdrop() {
    const { sky, leaf } = field();
    const air = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    air.addColorStop(0, sky[0]);
    air.addColorStop(0.9, sky[1]);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Hills, then the tilled ground the pot stands on.
    ctx.fillStyle = 'rgba(30, 40, 50, 0.28)';
    ellipse(110, 440, 210, 70);
    ellipse(400, 445, 240, 95);
    ctx.fillStyle = leaf;
    ctx.globalAlpha = 0.45;
    ellipse(250, 470, 420, 45);
    ctx.globalAlpha = 1;
    ctx.fillStyle = SOIL;
    ctx.fillRect(0, 434, WIDTH, HEIGHT - 434);
    ctx.strokeStyle = 'rgba(255, 220, 170, 0.1)';
    ctx.lineWidth = 2;
    for (let y = 446; y < HEIGHT; y += 13) line([0, y], [WIDTH, y]);
}

/** One piece of a clump, 10 by 10. What it looks like depends on the field. */
function drawPiece(c, i) {
    const { crop: kind, leaf, fruit } = field();
    const x = c.x + 5;
    const low = c.y + c.h;
    ctx.strokeStyle = leaf;
    ctx.fillStyle = leaf;
    ctx.lineWidth = 1.6;
    if (kind === 'grain') {
        for (const dx of [-3, 0.5, 3.5]) {
            line([x + dx, low], [x + dx, c.y + 2]);
            ctx.fillStyle = fruit;
            ellipse(x + dx, c.y + 2.5, 1.7, 3.6);
        }
        return;
    }
    if (kind === 'palm') {
        line([x - 5, low - 1], [x, c.y + 2], [x + 5, low - 1]);
        line([x, low], [x, c.y]);
    } else {
        ellipse(x, c.y + 5, 6.2, 5.6);
    }
    if (i % 2 === 0 || kind === 'vine') {
        ctx.fillStyle = fruit;
        ellipse(x + (i % 3) - 1, c.y + 5, 2.5, 2.5);
        if (kind === 'vine') ellipse(x + (i % 3) - 1, c.y + 8.5, 1.8, 1.8);
    }
}

/** A locust seen from the front: legs, wings, body, head. */
function drawLocust(l, time) {
    const [dark, light] = COLOURS[l.kind];
    const x = l.x + l.w / 2;
    const y = l.y + l.h / 2;
    const beat = calm.matches ? 0.4 : (Math.sin(time / 60 + l.x) + 1) / 2;
    const leaping = Boolean(l.dive);

    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.8;
    const knee = l.kind === 'L' ? 13 : 10.5;
    for (const side of [-1, 1]) {
        line([x + side * 4, y + 2], [x + side * knee, y - 3], [x + side * (knee - 1), y + (leaping ? 13 : 8.5)]);
        line([x + side * 2, y - 6], [x + side * 6, y - 10]);
    }
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.75;
    for (const side of [-1, 1]) ellipse(x + side * 7, y - 1 - beat * 3, 7, 2.6, side * (-0.2 - beat * 0.5));
    ctx.globalAlpha = 1;
    ctx.fillStyle = dark;
    ellipse(x, y + 2, 5, 7);
    ctx.fillStyle = light;
    if (l.kind === 'H' && l.puffs > 1) { // the hard back, gone after the first puff
        ellipse(x, y + 3, 6.5, 5.5);
        ctx.fillStyle = dark;
        ctx.fillRect(x - 5.5, y + 1.5, 11, 1.4);
        ctx.fillRect(x - 5.5, y + 4.6, 11, 1.4);
    } else {
        ctx.fillRect(x - 3.4, y + 3, 6.8, 1.2);
        ctx.fillRect(x - 2.8, y + 5.6, 5.6, 1.2);
    }
    ctx.fillStyle = dark;
    ellipse(x, y - 4, 4.4, 3.6);
    ctx.fillStyle = '#17200b';
    ellipse(x - 2.6, y - 4.6, 1.5, 1.7);
    ellipse(x + 2.6, y - 4.6, 1.5, 1.7);
}

function drawSmoke(x, y, r, alpha) {
    ctx.fillStyle = `rgba(245, 246, 250, ${alpha})`;
    ellipse(x, y, r, r);
}

function drawPot(time) {
    // While nothing can hit it, it blinks, or is faint for those who want less motion.
    if (safe > 0 && !calm.matches && Math.floor(safe / 125) % 2) return;
    if (safe > 0 && calm.matches) ctx.globalAlpha = 0.5;
    const x = pot.x + pot.w / 2;
    const { y } = pot;
    if (state !== 'over') {
        const sway = calm.matches ? 0 : Math.sin(time / 260) * 2;
        drawSmoke(x + sway, y - 6, 4.5, 0.35);
        drawSmoke(x - sway, y - 1, 5.5, 0.5);
    }
    ctx.fillStyle = '#7d4522';
    ellipse(x, y + 9, pot.w / 2, 7.5);
    ctx.fillStyle = '#b06a38';
    ellipse(x, y + 7, pot.w / 2 - 2, 6);
    ctx.fillStyle = '#7d4522';
    ctx.fillRect(x - 8, y - 1, 16, 5);
    ctx.fillStyle = '#ff9d3c'; // embers
    ellipse(x, y, 6, 1.8);
    ctx.globalAlpha = 1;
}

function drawCloud() {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    const { x, y, w, h } = cloud;
    ellipse(x + w / 2, y + h * 0.65, w / 2, h * 0.36);
    ellipse(x + w * 0.35, y + h * 0.4, 10, 7);
    ellipse(x + w * 0.6, y + h * 0.35, 12, 8);
}

function drawWind() {
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * (wind / WIND_MS)})`;
    ctx.lineWidth = 2;
    const blown = calm.matches ? 0 : (WIND_MS - wind) * 0.5;
    for (let i = 0; i < 9; i++) {
        const x = ((i * 137 + blown) % (WIDTH + 160)) - 120;
        const y = 50 + i * 38;
        line([x, y], [x + 60, y - 6], [x + 120, y - 2]);
    }
}

function draw(time = 0) {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    drawBackdrop();
    crop.forEach((c, i) => { if (c.alive) drawPiece(c, i); });
    if (cloud) drawCloud();
    for (const l of locusts) if (l.alive) drawLocust(l, time);
    for (const e of effects) { // driven off, up and away
        ctx.save();
        ctx.translate(0, calm.matches ? 0 : -e.age * 0.09);
        drawSmoke(e.x + e.w / 2, e.y + e.h / 2, 8 + e.age / 60, 0.5 * (1 - e.age / 700));
        ctx.restore();
    }
    ctx.fillStyle = '#e9c27a';
    ctx.strokeStyle = '#6a4316';
    ctx.lineWidth = 1;
    for (const h of husks) {
        ctx.beginPath();
        ctx.ellipse(h.x + h.w / 2, h.y + h.h / 2, 3, 5.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    for (const p of puffs) {
        drawSmoke(p.x + p.w / 2, p.y + 13, 3, 0.35);
        drawSmoke(p.x + p.w / 2, p.y + 5, 4.5, 0.95);
    }
    drawPot(time);
    if (wind > 0) drawWind();
}
