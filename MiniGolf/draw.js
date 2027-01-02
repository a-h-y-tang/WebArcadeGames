// Mini Golf: the picture. Reads `game` and HOLES and changes neither.

const COLORS = {
    light: '#4fa65a', dark: '#479b53',
    sand: '#e6d2a0', grain: '#c9b07a', sandEdge: '#bfa468',
    water: '#3b8fc4', wave: '#9fd4f2', shore: '#2c6f9d',
    wall: '#a87a4b', wallTop: '#c79a68', wallEdge: '#5d3f22',
    rock: '#8d9499', rockTop: '#b4bbbf', rockEdge: '#555c61',
    flag: '#d93a3a', aim: '#fff3a6',
};

const backdrop = document.createElement('canvas'); // the green of the present hole, drawn once
let backdropOf = '';

/** Draws the hole and the ball. `aim` is { angle, power } or null, `pull` is how far the player has pulled back. */
function drawGreen(canvas, aim, pull) {
    const width = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1));
    if (!width) return;
    if (canvas.width !== width) canvas.width = canvas.height = width;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdropFor(game.hole, width), 0, 0);
    ctx.scale(width / SIZE, width / SIZE);

    if (game.splash) drawSplash(ctx, game.splash);
    if (pull) drawPull(ctx, pull);
    if (aim) drawAim(ctx, aim);
    if (game.phase !== 'sunk' && game.phase !== 'over') drawBall(ctx);
    drawFlag(ctx, HOLES[game.hole].cup);
}

function backdropFor(number, width) {
    const wanted = `${number},${width}`;
    if (backdropOf === wanted) return backdrop;
    backdropOf = wanted;
    backdrop.width = backdrop.height = width;
    const ctx = backdrop.getContext('2d');
    ctx.scale(width / SIZE, width / SIZE);
    const hole = HOLES[number];

    for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? COLORS.dark : COLORS.light;
        ctx.fillRect(0, i * 50, SIZE, 50);
    }
    hole.sand.forEach((area) => drawSand(ctx, area));
    hole.water.forEach((area) => drawWater(ctx, area));
    drawTee(ctx, hole.tee);
    circle(ctx, hole.cup.x, hole.cup.y, CUP_R, '#143b1d', '#e9f5ea', 1.5);
    hole.walls.forEach((area) => drawWall(ctx, area));
    hole.rocks.forEach((rock) => drawRock(ctx, rock));
    return backdrop;
}

function circle(ctx, x, y, r, fill, stroke, line = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
}

/** The area with a border that stays inside it, so that it looks as big as it is. */
function box(ctx, { x, y, w, h }, fill, stroke, line) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = line;
    ctx.strokeRect(x + line / 2, y + line / 2, w - line, h - line);
}

function drawSand(ctx, area) {
    box(ctx, area, COLORS.sand, COLORS.sandEdge, 2);
    ctx.fillStyle = COLORS.grain;
    for (let y = 9, row = 0; y < area.h - 5; y += 11, row++) {
        for (let x = 9 + (row % 3) * 5; x < area.w - 5; x += 16) ctx.fillRect(area.x + x, area.y + y, 2, 2);
    }
}

function drawWater(ctx, area) {
    box(ctx, area, COLORS.water, COLORS.shore, 3);
    ctx.strokeStyle = COLORS.wave;
    ctx.lineWidth = 1.5;
    for (let y = 18, row = 0; y < area.h - 8; y += 20, row++) {
        for (let x = 14 + (row % 2) * 24; x < area.w - 24; x += 48) {
            ctx.beginPath();
            ctx.moveTo(area.x + x, area.y + y);
            ctx.quadraticCurveTo(area.x + x + 4, area.y + y - 5, area.x + x + 8, area.y + y);
            ctx.quadraticCurveTo(area.x + x + 12, area.y + y + 5, area.x + x + 16, area.y + y);
            ctx.stroke();
        }
    }
}

function drawWall(ctx, area) {
    box(ctx, area, COLORS.wall, COLORS.wallEdge, 2);
    ctx.fillStyle = COLORS.wallTop;
    if (area.w > area.h) ctx.fillRect(area.x + 3, area.y + 3, area.w - 6, 4);
    else ctx.fillRect(area.x + 3, area.y + 3, 4, area.h - 6);
}

function drawRock(ctx, { x, y, r }) {
    circle(ctx, x, y, r - 1, COLORS.rock, COLORS.rockEdge, 2);
    circle(ctx, x - r * 0.25, y - r * 0.3, r * 0.45, COLORS.rockTop);
}

function drawTee(ctx, { x, y }) {
    circle(ctx, x, y, 12, 'rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.55)', 1.5);
}

function drawFlag(ctx, { x, y }) {
    ctx.strokeStyle = '#f4f4f4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 36);
    ctx.stroke();
    ctx.fillStyle = COLORS.flag;
    ctx.beginPath();
    ctx.moveTo(x, y - 37);
    ctx.lineTo(x + 21, y - 30);
    ctx.lineTo(x, y - 23);
    ctx.fill();
}

function drawBall(ctx) {
    const { x, y } = game.ball;
    circle(ctx, x + 1.5, y + 2, BALL_R, 'rgba(0, 0, 0, 0.3)');
    circle(ctx, x, y, BALL_R - 0.5, '#ffffff', '#5d6b60', 1);
}

function drawSplash(ctx, { x, y }) {
    circle(ctx, x, y, 7, null, '#ffffff', 2);
    circle(ctx, x, y, 14, null, 'rgba(255, 255, 255, 0.6)', 1.5);
}

function drawAim(ctx, { angle, power }) {
    const { x, y } = game.ball;
    const length = 20 + (power / MAX_POWER) * 70;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const tip = { x: x + dx * length, y: y + dy * length };
    for (const [color, line] of [['rgba(0, 40, 10, 0.6)', 5], [COLORS.aim, 2.5]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = line;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + dx * 11, y + dy * 11);
        ctx.lineTo(tip.x, tip.y);
        for (const side of [-1, 1]) {
            ctx.moveTo(tip.x, tip.y);
            ctx.lineTo(tip.x - (dx - dy * side * 0.7) * 9, tip.y - (dy + dx * side * 0.7) * 9);
        }
        ctx.stroke();
    }
}

/** The pull itself, behind the ball. */
function drawPull(ctx, { x, y }) {
    const { ball } = game;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x + x, ball.y + y);
    ctx.stroke();
    ctx.setLineDash([]);
}
