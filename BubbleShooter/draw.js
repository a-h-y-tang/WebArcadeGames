// Clusters of Eshcol: everything painted on the canvas. Reads the state, never
// changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

const FRUIT_COLORS = {
    pomegranate: '#d23a4b',
    olive: '#6f9a34',
    honey: '#f0a022',
    grapes: '#8a4bc4',
    fig: '#3f6fc6',
    barley: '#f2e3a4',
    leaf: '#8c6d4f',
};

function circle(g, x, y, r) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
}

/** A shape through these points, closed. */
function shape(g, points) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
}

// Each fruit carries its own mark, so that colour is never the only difference.
// Drawn about (0, 0) for a fruit of radius 20.
const MARKS = {
    pomegranate(g) {
        g.fillStyle = '#ffe3dc';
        shape(g, [[-8, -9], [-8, -1], [8, -1], [8, -9], [4, -5], [0, -11], [-4, -5]]);
        g.fill();
        for (const [x, y] of [[-5, 5], [0, 9], [5, 5]]) { circle(g, x, y, 2.3); g.fill(); }
    },
    olive(g) {
        g.fillStyle = '#e4f0b8';
        g.beginPath();
        g.ellipse(0, 1, 7, 10.5, 0.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#4d6f20';
        circle(g, 4, -6, 2.6);
        g.fill();
    },
    honey(g) {
        g.strokeStyle = '#6b3c00';
        g.lineWidth = 3;
        shape(g, [0, 1, 2, 3, 4, 5].map((i) => [10 * Math.cos((i * Math.PI) / 3), 10 * Math.sin((i * Math.PI) / 3)]));
        g.stroke();
    },
    grapes(g) {
        g.fillStyle = '#ecd9ff';
        for (const [x, y] of [[-7, -6], [0, -6], [7, -6], [-3.5, 0.5], [3.5, 0.5], [0, 7]]) { circle(g, x, y, 3.2); g.fill(); }
    },
    fig(g) {
        g.fillStyle = '#d7e6ff';
        g.beginPath();
        g.moveTo(0, -12);
        g.bezierCurveTo(3, -4, 10, -2, 10, 4);
        g.bezierCurveTo(10, 13, -10, 13, -10, 4);
        g.bezierCurveTo(-10, -2, -3, -4, 0, -12);
        g.fill();
    },
    barley(g) {
        g.strokeStyle = '#7a5a12';
        g.lineWidth = 2.6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(0, 12);
        g.lineTo(0, -11);
        for (const y of [-6, 0, 6]) {
            g.moveTo(-7, y - 5);
            g.lineTo(0, y);
            g.lineTo(7, y - 5);
        }
        g.stroke();
    },
};

// Fruit is painted once for each size of board and then stamped.
let sprites = {};
let spriteScale = 0;

function paintSprite(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(D * spriteScale);
    const g = c.getContext('2d');
    g.scale(c.width / D, c.height / D);
    g.translate(R, R);
    const color = FRUIT_COLORS[kind];
    if (kind === LEAF) {
        // Pointed, and not round like the fruit.
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(-17, 10);
        g.quadraticCurveTo(-14, -16, 17, -12);
        g.quadraticCurveTo(16, 16, -17, 10);
        g.fill();
        g.strokeStyle = '#5d452f';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-17, 10);
        g.lineTo(11, -7);
        g.moveTo(-5, 3);
        g.lineTo(-4, -6);
        g.moveTo(-1, 0.5);
        g.lineTo(7, 5);
        g.stroke();
        return c;
    }
    g.fillStyle = color;
    circle(g, 0, 0, R - 1);
    g.fill();
    g.strokeStyle = 'rgba(40, 20, 10, 0.35)';
    g.lineWidth = 1.5;
    g.stroke();
    MARKS[kind](g);
    g.fillStyle = 'rgba(255, 255, 255, 0.4)';
    g.beginPath();
    g.ellipse(-9, -11, 5, 2.8, -0.7, 0, Math.PI * 2);
    g.fill();
    return c;
}

function drawFruit(kind, x, y, size = 1) {
    if (!sprites[kind]) sprites[kind] = paintSprite(kind);
    const half = R * size;
    ctx.drawImage(sprites[kind], x - half, y - half, 2 * half, 2 * half);
}

function drawLand() {
    const { sky, hill } = here();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky[0]);
    g.addColorStop(1, sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = hill;
    for (const [alpha, base, height] of [[0.3, 400, 34], [0.55, 440, 22]]) {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 10) ctx.lineTo(x, base - height * Math.sin(x / 62 + base + place));
        ctx.lineTo(W, H);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

/** The branch, and the leaves above it once it has come down. */
function drawBranch(y) {
    if (y > 0) {
        ctx.fillStyle = '#4d6b34';
        ctx.fillRect(0, 0, W, y - 4);
        ctx.fillStyle = '#5f8240';
        for (let row = 0, top = y - 14; top > -14; top -= 16, row++) {
            for (let x = row % 2 ? 0 : 14; x <= W; x += 28) {
                ctx.beginPath();
                ctx.ellipse(x, top, 13, 6, row % 2 ? 0.5 : -0.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    ctx.fillStyle = '#6d4a2b';
    ctx.fillRect(0, y - 5, W, 7);
}

function drawLine() {
    ctx.strokeStyle = '#a02c1c';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(0, DEATH_Y + R);
    ctx.lineTo(W, DEATH_Y + R);
    ctx.stroke();
    ctx.setLineDash([]);
}

// The guide is worked out again only when something it depends on has changed.
let guide = null;
let guideKey = '';
function currentGuide() {
    const key = [shooter.angle, tosses, sag, place, grid.flat().join('')].join();
    if (key !== guideKey) {
        guideKey = key;
        guide = traceShot(shooter.angle);
    }
    return guide;
}

function drawGuide() {
    const { points, cell } = currentGuide();
    for (let i = 5; i < points.length - 1; i += 3) {
        circle(ctx, points[i].x, points[i].y, 2.6);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(50, 30, 10, 0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    if (!cell) return;
    const p = gridToPixel(cell.r, cell.c);
    ctx.globalAlpha = 0.45;
    drawFruit(shooter.color, p.x, p.y);
    ctx.globalAlpha = 1;
}

function drawBasket() {
    // The next fruit waits inside; the one in hand sits above the rim.
    ctx.fillStyle = '#7d5229';
    ctx.beginPath();
    ctx.moveTo(SHOOTER_X - 46, SHOOTER_Y + 8);
    ctx.lineTo(SHOOTER_X + 92, SHOOTER_Y + 8);
    ctx.lineTo(SHOOTER_X + 80, H);
    ctx.lineTo(SHOOTER_X - 34, H);
    ctx.fill();
    ctx.strokeStyle = '#a87842';
    ctx.lineWidth = 3;
    for (const y of [16, 26, 36]) {
        ctx.beginPath();
        ctx.moveTo(SHOOTER_X - 44 + y / 4, SHOOTER_Y + y);
        ctx.lineTo(SHOOTER_X + 90 - y / 4, SHOOTER_Y + y);
        ctx.stroke();
    }
    drawFruit(shooter.nextColor, SHOOTER_X + 56, SHOOTER_Y + 2, 0.75);
    ctx.fillStyle = '#c08c50';
    ctx.fillRect(SHOOTER_X - 49, SHOOTER_Y + 10, 144, 7);
    drawFruit(shooter.color, SHOOTER_X, SHOOTER_Y);
    ctx.fillStyle = '#fff3dc';
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('next', SHOOTER_X + 56, SHOOTER_Y + 33);
}

function draw() {
    const scale = canvas.width / W;
    if (scale !== spriteScale) {
        spriteScale = scale;
        sprites = {};
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawLand();
    drawBranch(branchY() - R);
    drawLine();
    for (const [r, c, kind] of filledCells()) {
        const p = gridToPixel(r, c);
        drawFruit(kind, p.x, p.y);
    }
    if (state === 'ready') drawGuide();
    drawBasket();
    if (movingBubble) drawFruit(movingBubble.color, movingBubble.x, movingBubble.y);
    if (!stillness.matches) for (const f of falling) drawFruit(f.color, f.x, f.y);
}
