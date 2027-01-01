// Rocks of the Wild Goats: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const mapCanvas = document.getElementById('map');
const mapCtx = mapCanvas.getContext('2d');

const TAU = Math.PI * 2;
const LIP = 8; // how far the top of a wall stands up from its foot
const CAVE_COLORS = ['#6cc4ff', '#ff9ad5'];
const MAP_COLORS = {
    you: '#ffffff', friend: '#5fd38a', singer: '#ffd447', searcher: '#ff5a48', scout: '#17120a', bread: '#f3dcb0', open: '#8b7754', wall: '#2a2015',
};
const SKIN = '#c98d5f';

/** A steady number from 0 to 1 for each tile, to scatter stones and leaves with. */
function speck(x, y, k = 0) {
    const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

function disc(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
}

function shadow(x, y, w = 9) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.4, 0, 0, TAU);
    ctx.fill();
}

function draw() {
    // One drawing unit is one world unit, whatever the size of the board.
    const scale = canvas.width / viewW;
    const left = Math.round(camera.x * scale) / scale; // on a whole pixel, or seams show
    const top = Math.round(camera.y * scale) / scale;
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);

    drawGround();
    caves.forEach(drawCave);
    drawWalls();
    if (bread) drawBread(bread);
    for (const f of friends) drawFriend(f);
    for (const h of herds) drawHerd(h);
    for (const s of searchers) drawSearcher(s);
    drawRunner();
    for (const f of floats) drawFloat(f);

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBanner();
    drawMap();
}

function eachTile(paint) {
    const x1 = Math.min(COLS - 1, Math.floor((camera.x + viewW) / TILE));
    const y1 = Math.min(ROWS - 1, Math.floor((camera.y + viewH + LIP) / TILE));
    for (let y = Math.floor(camera.y / TILE); y <= y1; y++) {
        for (let x = Math.floor(camera.x / TILE); x <= x1; x++) paint(x, y);
    }
}

function drawGround() {
    ctx.fillStyle = place().ground;
    ctx.fillRect(camera.x - 1, camera.y - 1, viewW + 2, viewH + 2);
    eachTile((x, y) => {
        if (isWall(x, y)) return;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        for (let k = 0; k < 3; k++) {
            ctx.fillRect((x + 0.1 + speck(x, y, k) * 0.8) * TILE, (y + 0.1 + speck(y, x, k + 5) * 0.8) * TILE, 3, 2);
        }
    });
}

function drawWalls() {
    const { wall, top, look } = place();
    eachTile((x, y) => {
        if (!isWall(x, y)) return;
        const px = x * TILE;
        const py = y * TILE;
        ctx.fillStyle = wall; // the side facing us
        ctx.fillRect(px, py, TILE + 0.5, TILE + 0.5);
        ctx.fillStyle = top;
        ctx.fillRect(px, py - LIP, TILE + 0.5, TILE + 0.5);
        if (look === 'wood') drawTree(x, y, px, py - LIP, wall);
        else if (look === 'town') drawRoof(x, y, px, py - LIP);
        else drawRock(x, y, px, py - LIP);
    });
}

function drawRock(x, y, px, py) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    const w = 10 + speck(x, y) * 14;
    ctx.beginPath();
    ctx.ellipse(px + 8 + speck(x, y, 1) * 22, py + 8 + speck(x, y, 2) * 20, w / 2, w / 4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = 1.5;
    const cx = px + 6 + speck(x, y, 3) * 20;
    const cy = py + 10 + speck(x, y, 4) * 16;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 5, cy + 4);
    ctx.lineTo(cx + 4, cy + 10);
    ctx.stroke();
}

function drawTree(x, y, px, py, wall) {
    ctx.globalAlpha = 0.45;
    disc(ctx, px + 21, py + 22, 17, wall);
    ctx.globalAlpha = 1;
    for (let k = 0; k < 3; k++) {
        disc(ctx, px + 12 + speck(x, y, k) * 16, py + 12 + speck(y, x, k) * 14, 5 + speck(x, y, k + 3) * 3, 'rgba(255, 255, 210, 0.13)');
    }
}

function drawRoof(x, y, px, py) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
    if (speck(x, y) > 0.72) { // a hatch
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(px + 12, py + 12, 11, 9);
    }
}

function drawCave(cave, i) {
    const color = CAVE_COLORS[i >> 1];
    ctx.globalAlpha = 0.55;
    disc(ctx, cave.x, cave.y, 19, color);
    ctx.globalAlpha = 1;
    disc(ctx, cave.x, cave.y, 15, '#1a120b');
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cave.x, cave.y, 5 + ((clock * 8) % 10), 0, TAU);
    ctx.stroke();
}

/** Somebody in a robe, standing on (x, y + 12). */
function drawPerson(x, y, robe, cloth, stride = 0) {
    shadow(x, y + 12);
    const swing = Math.sin(stride * 14) * 3 * (stride ? 1 : 0);
    ctx.strokeStyle = SKIN;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 7);
    ctx.lineTo(x - 3 + swing, y + 12);
    ctx.moveTo(x + 3, y + 7);
    ctx.lineTo(x + 3 - swing, y + 12);
    ctx.stroke();
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 5);
    ctx.lineTo(x + 4, y - 5);
    ctx.lineTo(x + 8, y + 9);
    ctx.lineTo(x - 8, y + 9);
    ctx.closePath();
    ctx.fill();
    disc(ctx, x, y - 9, 6.5, cloth);
    disc(ctx, x, y - 8, 4.5, SKIN);
}

function arms(x, y, color, left, right) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 2);
    ctx.lineTo(x + left[0], y + left[1]);
    ctx.moveTo(x + 5, y - 2);
    ctx.lineTo(x + right[0], y + right[1]);
    ctx.stroke();
}

function drawRunner() {
    const { x, y, dir } = runner;
    const moving = dir.x || dir.y;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 13, 6, 0, 0, TAU);
    ctx.stroke();
    drawPerson(x, y, '#2f7fd6', '#ffffff', moving ? clock : 0);
    disc(ctx, x + (dir.x > 0 ? -7 : 7), y + 2, 5, '#d9b36a'); // the bag of grain
}

function drawFriend({ x, y, singer }) {
    const wave = Math.sin(clock * 6 + x) * 3;
    if (singer) {
        disc(ctx, x, y, 17, 'rgba(255, 212, 71, 0.4)');
        drawPerson(x, y, '#e0a21c', '#fff3c4');
        ctx.strokeStyle = '#6b3f12'; // a harp
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x + 9, y - 1, 7, 0.2, 4.2);
        ctx.stroke();
        ctx.lineWidth = 1;
        for (const k of [0, 3, 6]) {
            ctx.beginPath();
            ctx.moveTo(x + 6 + k, y - 6 + k);
            ctx.lineTo(x + 6 + k, y + 5);
            ctx.stroke();
        }
        label('×2', x - 13, y - 12, '#5a3a00', 11);
    } else {
        drawPerson(x, y, '#1f8a54', '#d8f5df');
        arms(x, y, '#1f8a54', [-10, -11 + wave], [10, -11 - wave]);
    }
}

function drawSearcher(s) {
    const { x, y } = s;
    const scout = s.kind === 'scout';
    const robe = scout ? '#241a2e' : '#b3261e';
    drawPerson(x, y, robe, scout ? '#d8452f' : '#5b1512', s.held > 0 ? 0 : clock);
    if (s.held > 0) {
        for (const [i, dx] of [-13, 13].entries()) drawGoat(x + dx, y + 11, i ? -1 : 1, i);
        label('?', x, y - 23, '#fff', 15, '#000');
        return;
    }
    const side = s.dir.x < 0 ? -1 : 1; // a lamp held out in front
    arms(x, y, robe, side < 0 ? [-11, 0] : [-8, 5], side < 0 ? [8, 5] : [11, 0]);
    disc(ctx, x + side * 13, y + 1, 7 + Math.sin(clock * 12) * 0.8, 'rgba(255, 190, 70, 0.45)');
    disc(ctx, x + side * 13, y + 1, 3, '#ffe08a');
}

function drawGoat(x, y, facing, k) {
    const nod = Math.sin(clock * 7 + k * 2) * 1.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    shadow(0, 5, 8);
    ctx.strokeStyle = '#5a3d24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const leg of [-5, -2, 3, 5]) { ctx.moveTo(leg, 0); ctx.lineTo(leg, 5); }
    ctx.stroke();
    ctx.fillStyle = k % 2 ? '#a8794a' : '#8a5f38';
    ctx.beginPath();
    ctx.ellipse(0, -1, 8, 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(8, -5 + nod, 3.5, 2.6, 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#33220f'; // long, swept-back horns
    ctx.beginPath();
    ctx.arc(3, -6 + nod, 5, -1.9, -0.1);
    ctx.stroke();
    ctx.restore();
}

function drawHerd({ x, y, life }) {
    ctx.globalAlpha = clamp(life * 2, 0, 1); // they wander off at the end
    for (let k = 0; k < 7; k++) disc(ctx, x - 12 + speck(k, 1) * 24, y - 6 + speck(k, 2) * 18, 1.3, '#f4d98a');
    const come = clamp((HERD_LIFE - life) * 5, 0, 1); // and leap down at the start
    [[-9, -6, 1], [9, -3, -1], [-6, 7, 1], [8, 10, -1]].forEach(([dx, dy, facing], k) => {
        drawGoat(x + dx, y + dy - (1 - come) * 16, facing, k);
    });
    ctx.globalAlpha = 1;
}

function drawBread({ x, y }) {
    shadow(x, y + 9, 12);
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 12, 7, 0, 0, TAU);
    ctx.fill();
    for (const [dx, dy] of [[-5, 0], [5, 0], [0, -4]]) {
        ctx.fillStyle = '#f0c27a';
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, 6, 4, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#a8702f';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

function label(text, x, y, color, size, edge) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = size / 4;
        ctx.lineJoin = 'round';
        ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawFloat({ x, y, text, life }) {
    ctx.globalAlpha = clamp(life * 2, 0, 1);
    label(text, x, y - 20, '#fff', 15, '#2a1a05');
    ctx.globalAlpha = 1;
}

/** Breaks a line in two, near the middle, if it is wider than this. */
function wrapped(text, width) {
    if (ctx.measureText(text).width <= width) return [text];
    const words = text.split(' ');
    let first = '';
    while (words.length && first.length < text.length / 2) first += `${words.shift()} `;
    return [first.trim(), words.join(' ')];
}

function drawBanner() {
    if (banner.life <= 0 || state !== 'playing') return;
    ctx.globalAlpha = clamp(banner.life * 2, 0, 1);
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    const lines = wrapped(banner.sub, viewW - 60);
    ctx.fillStyle = 'rgba(20, 14, 7, 0.78)';
    ctx.fillRect(0, 0, viewW, 46 + lines.length * 17);
    label(banner.text, viewW / 2, 22, '#ffd98a', 20);
    lines.forEach((line, i) => label(line, viewW / 2, 46 + i * 17, '#fff', 13));
    ctx.globalAlpha = 1;
}

function drawMap() {
    const scale = mapCanvas.width / WORLD_W;
    const dot = (thing, r, color) => disc(mapCtx, thing.x, thing.y, r, color);
    mapCtx.setTransform(scale, 0, 0, scale, 0, 0);
    mapCtx.fillStyle = MAP_COLORS.open;
    mapCtx.fillRect(0, 0, WORLD_W, WORLD_H);
    mapCtx.fillStyle = MAP_COLORS.wall;
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) if (isWall(x, y)) mapCtx.fillRect(x * TILE, y * TILE, TILE + 1, TILE + 1);
    }

    caves.forEach((c, i) => {
        mapCtx.strokeStyle = CAVE_COLORS[i >> 1];
        mapCtx.lineWidth = 12;
        mapCtx.strokeRect(c.x - 15, c.y - 15, 30, 30);
    });
    if (bread) {
        mapCtx.fillStyle = MAP_COLORS.bread;
        mapCtx.fillRect(bread.x - 20, bread.y - 20, 40, 40);
    }
    for (const f of friends) dot(f, 22, f.singer ? MAP_COLORS.singer : MAP_COLORS.friend);
    for (const s of searchers) {
        mapCtx.globalAlpha = s.held > 0 ? 0.45 : 1;
        dot(s, 25, MAP_COLORS.searcher);
        if (s.kind === 'scout') dot(s, 14, MAP_COLORS.scout);
        mapCtx.globalAlpha = 1;
    }
    dot(runner, 30, '#000');
    dot(runner, 23, MAP_COLORS.you);

    mapCtx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    mapCtx.lineWidth = 5;
    mapCtx.strokeRect(camera.x + 3, camera.y + 3, viewW - 6, viewH - 6);
}
