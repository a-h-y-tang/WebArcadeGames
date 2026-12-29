// On Eagles' Wings: the picture. It reads the state in game.js and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const MAP_TOP = 8;
const MAP_H = 56;
const MAP_MARGIN = 12;
const FAR = 0.25;    // how fast distant things pass, against the land
const MIDDLE = 0.5;
const INK = '#2b1d12';
const TAU = Math.PI * 2;

const BIRD_COLORS = {
    eagle: '#8a5a2b', kite: '#c4622d', strong: '#7b2d3f', vulture: '#3a3340', falcon: '#5b7391',
};
// Brighter, for the dark map.
const MAP_COLORS = { kite: '#ff9d57', strong: '#ff6f8a', vulture: '#d59bff', falcon: '#8fc4ff' };

function draw() {
    const scale = canvas.height / VIEW_H;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    drawScenery();
    drawLand();
    drawTents();
    lambs.forEach(drawLamb);
    thorns.forEach(drawThorn);
    birds.forEach(drawBirdOfPrey);
    gusts.forEach(drawGust);
    if (state !== 'dying' && !(state === 'over' && !won)) drawEagle();
    drawEffects();
    drawWind();
    drawAlarms();
    drawMap();
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

/** Where something fixed in scenery at this depth is on the screen. Depth 1 is the land. */
function sceneX(x, depth) {
    if (depth === 1) return worldToScreen(x);
    return viewW / 2 + wrapDX(wrapX(camTravel * depth) + viewW / 2, x);
}

/** Where the one great thing in the distance is. It comes round again after `period`. */
function landmarkX(halfWidth, period) {
    const x = viewW * 0.6 - camTravel * FAR + halfWidth;
    return ((x % period) + period) % period - halfWidth;
}

/**
 * The points of a ring of land that are in view, and one either side, as [screen x, y]
 * from left to right. The last point of a ring is the first one again.
 */
function visiblePoints(points, depth) {
    const gap = points[1].x;
    const count = points.length - 1;
    const left = depth === 1 ? camX : wrapX(camTravel * depth);
    const out = [];
    for (let i = Math.floor(left / gap); ; i++) {
        const x = i * gap - left;
        out.push([x, points[i % count].y]);
        if (x >= viewW) return out;
    }
}

function fillLand(points, depth, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (const [x, y] of visiblePoints(points, depth)) ctx.lineTo(x, y);
    ctx.lineTo(viewW, VIEW_H);
    ctx.fill();
}

function drawSky() {
    const { sky, night } = here();
    const fade = ctx.createLinearGradient(0, VIEW_TOP, 0, GROUND_Y);
    fade.addColorStop(0, sky[0]);
    fade.addColorStop(1, sky[1]);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, viewW, VIEW_H);
    if (night) {
        ctx.fillStyle = 'rgba(255, 246, 220, 0.8)';
        for (const s of stars) ctx.fillRect(sceneX(s.x, FAR), s.y, s.r, s.r);
        return;
    }
    ctx.fillStyle = 'rgba(255, 250, 230, 0.75)';
    circle(viewW * 0.78, 138, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (const s of stars.slice(0, 14)) { // by day the same places hold a few clouds
        const x = sceneX(s.x, FAR);
        const y = VIEW_TOP + 20 + (s.y - VIEW_TOP) * 0.5;
        for (const [dx, dy, r] of [[-20, 3, 10], [0, 0, 15], [20, 4, 11]]) circle(x + dx, y + dy, r);
    }
}

const SCENES = {
    sinai() {
        const x = landmarkX(330, 1460);
        polygon('#5a3a44', [[x - 330, GROUND_Y], [x - 120, 210], [x - 40, 150], [x + 30, 172], [x + 140, 250], [x + 330, GROUND_Y]]);
        polygon('#70464a', [[x - 40, 150], [x + 30, 172], [x + 140, 250], [x + 330, GROUND_Y], [x + 30, GROUND_Y]]);
        ctx.fillStyle = 'rgba(255, 244, 222, 0.6)'; // the cloud on the mount
        for (const [dx, dy, r] of [[-90, 170, 24], [-45, 152, 32], [5, 158, 30], [50, 182, 22]]) circle(x + dx, dy, r);
    },
    sea() {
        ctx.fillStyle = here().night ? '#1d4a63' : '#3f86a0';
        ctx.fillRect(0, GROUND_Y - 62, viewW, 80);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        for (let i = 0; i < 40; i++) {
            const x = sceneX(i * 80 + (i % 3) * 21, MIDDLE);
            ctx.fillRect(x, GROUND_Y - 56 + (i % 5) * 9, 26, 1.5);
        }
    },
    river() {
        ctx.fillStyle = '#4f94ab';
        ctx.fillRect(0, GROUND_Y - 34, viewW, 60);
    },
    fire() {
        const x = landmarkX(46, 900);
        const glow = ctx.createLinearGradient(x - 46, 0, x + 46, 0);
        glow.addColorStop(0, 'rgba(255, 170, 70, 0)');
        glow.addColorStop(0.5, 'rgba(255, 214, 130, 0.85)');
        glow.addColorStop(1, 'rgba(255, 170, 70, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 46, VIEW_TOP, 92, GROUND_Y - VIEW_TOP);
    },
};

function drawScenery() {
    const { scene, hills } = here();
    if (scene.includes('fire')) SCENES.fire();
    if (scene.includes('sinai')) SCENES.sinai();
    fillLand(ridge, MIDDLE, hills);
    if (scene.includes('sea')) SCENES.sea();
    if (scene.includes('river')) SCENES.river();
}

function drawLand() {
    const { land, scene } = here();
    if (scene.includes('palms')) {
        const every = scene.includes('grove') ? 100 : 320;
        for (let x = 60; x < WORLD_W; x += every) if (onScreen(x, 50)) drawPalm(worldToScreen(x), groundYAt(x), 46 + ((x * 7) % 23));
    }
    fillLand(terrain, 1, land);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x, y] of visiblePoints(terrain, 1)) ctx.lineTo(x, y);
    ctx.stroke();
    if (scene.includes('pool')) {
        ctx.fillStyle = '#4fa0b8';
        for (let x = 200; x < WORLD_W; x += 533) {
            if (!onScreen(x, 60)) continue;
            ctx.beginPath();
            ctx.ellipse(worldToScreen(x), 463, 42, 6, 0, 0, TAU);
            ctx.fill();
        }
    }
}

function drawPalm(x, y, tall) {
    ctx.strokeStyle = '#6b4c2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.quadraticCurveTo(x + 3, y - tall / 2, x + 8, y - tall);
    ctx.stroke();
    ctx.strokeStyle = '#3f7a3f';
    ctx.lineWidth = 3;
    for (const [dx, dy] of [[-24, 6], [-18, -8], [0, -14], [18, -8], [24, 6]]) {
        ctx.beginPath();
        ctx.moveTo(x + 8, y - tall);
        ctx.quadraticCurveTo(x + 8 + dx * 0.6, y - tall + dy - 8, x + 8 + dx, y - tall + dy + 6);
        ctx.stroke();
    }
}

function drawTents() {
    for (let i = 0; i < 16; i++) {
        const x = i * 200 + (i % 3) * 34;
        if (!onScreen(x, 40)) continue;
        const sx = worldToScreen(x);
        const y = groundYAt(x) + 5;
        polygon(['#e8d5ae', '#d8b98a', '#cfa9a0'][i % 3], [[sx - 25, y], [sx - 6, y - 25], [sx + 9, y - 25], [sx + 27, y]]);
        polygon('#5d4330', [[sx - 9, y], [sx - 1, y - 18], [sx + 7, y]]);
    }
}

// ---------------------------------------------------------------------------
// Creatures
// ---------------------------------------------------------------------------

function drawLamb(lamb) {
    if (!onScreen(lamb.x, 30)) return;
    ctx.save();
    ctx.translate(worldToScreen(lamb.x), lamb.y - 9);
    if (lamb.state === 'falling') ctx.rotate(Math.sin(clock * 9) * 0.35);
    ctx.scale(lamb.dir, 1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    const kick = lamb.state === 'ground' ? 0 : Math.sin(clock * 16) * 2;
    ctx.beginPath();
    for (const x of [-5, -2, 3, 6]) {
        ctx.moveTo(x, 3);
        ctx.lineTo(x + (x % 2 ? kick : -kick), 9);
    }
    ctx.stroke();
    // Wool, with a dark edge so that it shows on any land.
    for (const [color, grow] of [[INK, 1.2], ['#fffdf4', 0]]) {
        ctx.fillStyle = color;
        for (const [x, y, r] of [[-5, 0, 5], [0, -2, 6], [5, 0, 5]]) circle(x, y, r + grow);
    }
    ctx.fillStyle = '#4a3a30';
    circle(10, -4, 3.5);
    ctx.restore();
}

/** Any bird, facing right, about its middle. Wings go up and down with `flap`, -1 to 1. */
function drawBird({ x, y, facing, size, flap, body, wing, head, tail }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * size, size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255, 248, 230, 0.75)'; // shows a dark bird on a dark sky
    const lift = -flap * 17;
    const shape = (color, path) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        path();
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
    };
    const wingShape = (dx) => () => {
        ctx.moveTo(5 + dx, -1);
        ctx.quadraticCurveTo(2 + dx, lift * 0.7, -6 + dx, lift);
        ctx.lineTo(-9 + dx, lift * 0.75);
        ctx.lineTo(-12 + dx, lift * 0.72);
        ctx.quadraticCurveTo(-9 + dx, lift * 0.2, -6 + dx, 1);
    };
    shape(wing, wingShape(4));
    shape(tail, () => {
        ctx.moveTo(-9, -2);
        ctx.lineTo(-19, -5);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-19, 4);
        ctx.lineTo(-9, 3);
    });
    shape(body, () => ctx.ellipse(0, 0, 11, 5, 0, 0, TAU));
    shape(head, () => ctx.arc(11, -2, 4, 0, TAU));
    shape(wing, wingShape(0));
    polygon('#f2b632', [[14, -3.5], [19, -0.5], [14, 0.5]]);
    ctx.fillStyle = INK;
    circle(12, -3, 1);
    ctx.restore();
}

const PLUMAGE = {
    kite: { size: 0.95, body: BIRD_COLORS.kite, wing: '#8f3f1c', head: '#e0c4a4', tail: '#c4622d' },
    strong: { size: 1.3, body: BIRD_COLORS.strong, wing: '#54182a', head: '#e8b98a', tail: '#7b2d3f' },
    vulture: { size: 1.15, body: BIRD_COLORS.vulture, wing: '#231e2a', head: '#e0665c', tail: '#231e2a' },
    falcon: { size: 0.95, body: '#dfe6ec', wing: BIRD_COLORS.falcon, head: '#3d5068', tail: BIRD_COLORS.falcon },
};

function drawBirdOfPrey(bird) {
    if (!onScreen(bird.x, 40)) return;
    drawBird({
        x: worldToScreen(bird.x), y: bird.y, facing: bird.facing, flap: Math.sin(bird.phase * 2.2),
        ...PLUMAGE[bird.strong ? 'strong' : bird.type],
    });
}

function drawEagle() {
    if (resting > 0 && Math.floor(resting * 6) % 2) ctx.globalAlpha = 0.45;
    const beating = keys.left || keys.right || keys.up || keys.gust;
    drawBird({
        x: worldToScreen(eagle.x), y: eagle.y, facing: eagle.facing, size: 1.35, flap: Math.sin(clock * (beating ? 14 : 5)),
        body: BIRD_COLORS.eagle, wing: '#6b4220', head: '#fffaf0', tail: '#fffaf0',
    });
    ctx.globalAlpha = 1;
}

function drawThorn(t) {
    const x = worldToScreen(t.x);
    ctx.save();
    ctx.translate(x, t.y);
    ctx.fillStyle = '#fff3d0';
    circle(0, 0, 5.5);
    ctx.rotate(clock * 6);
    polygon('#8c1f1f', [[-5, 0], [-1, -1.5], [0, -5], [1, -1.5], [5, 0], [1, 1.5], [0, 5], [-1, 1.5]]);
    ctx.restore();
}

function drawGust(g) {
    const x = worldToScreen(g.x);
    const back = -Math.sign(g.vx);
    ctx.lineCap = 'round';
    for (const [color, width] of [['rgba(43, 29, 18, 0.35)', 5], ['#ffffff', 2.5]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const [dy, len] of [[-4, 16], [0, 28], [4, 16]]) {
            ctx.moveTo(x, g.y + dy);
            ctx.lineTo(x + back * len, g.y + dy);
        }
        ctx.stroke();
    }
}

// ---------------------------------------------------------------------------
// Signs
// ---------------------------------------------------------------------------

function label(text, x, y, size = 15) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(text, x, y);
}

function drawEffects() {
    for (const f of feathers) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.fillStyle = f.color;
        ctx.fillRect(worldToScreen(f.x) - 2, f.y - 1.5, 5, 3);
    }
    for (const f of floats) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        label(f.text, worldToScreen(f.x), Math.max(VIEW_TOP + 16, f.y));
    }
    ctx.globalAlpha = 1;
}

/** Streaks: always at a camp with a wind, and all across when the great wind blows. */
function drawWind() {
    const { wind } = here();
    const great = windTimer / WIND_SHOWN;
    if (!wind && !great) return;
    ctx.strokeStyle = `rgba(255, 255, 255, ${great ? 0.75 * great : 0.3})`;
    ctx.lineWidth = great ? 3 : 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < (great ? 36 : 14); i++) {
        const way = great ? eagle.facing * 900 : wind * 4;
        const x = sceneX(wrapX(i * 227 + clock * way), 1);
        const y = VIEW_TOP + 20 + ((i * 83) % (GROUND_Y - VIEW_TOP - 40));
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 25, y - 5, x + (great ? 90 : 50), y);
    }
    ctx.stroke();
}

/** At the edge of the view, the way to each lamb in danger out of sight. */
function drawAlarms() {
    if (state !== 'playing') return;
    const shown = {};
    for (const lamb of lambs) {
        if (lamb.state !== 'carried' && lamb.state !== 'falling') continue;
        const d = wrapDX(camX + viewW / 2, lamb.x);
        if (Math.abs(d) < viewW / 2) continue;
        const side = Math.sign(d);
        // Only the nearest on each side.
        if (!shown[side] || Math.abs(d) < shown[side].far) shown[side] = { far: Math.abs(d), y: lamb.y };
    }
    for (const side of [-1, 1]) {
        if (!shown[side]) continue;
        const x = side < 0 ? 8 : viewW - 8;
        const y = clamp(shown[side].y, VIEW_TOP + 24, GROUND_Y);
        polygon(INK, [[x + side * 4, y], [x - side * 19, y - 15], [x - side * 19, y + 15]]);
        polygon('#ffd34d', [[x, y], [x - side * 16, y - 11], [x - side * 16, y + 11]]);
        label('!', x - side * 27, y + 6, 18);
    }
}

const mapWidth = () => viewW - 2 * MAP_MARGIN;
const mapX = (x) => MAP_MARGIN + (wrapX(x) / WORLD_W) * mapWidth();
const mapY = (y) => MAP_TOP + 4 + clamp((y - VIEW_TOP) / (GROUND_Y - VIEW_TOP), 0, 1) * (MAP_H - 10);

/** The whole ring of land along the top, with what is in view marked out. */
function drawMap() {
    ctx.fillStyle = 'rgba(16, 14, 32, 0.88)';
    ctx.fillRect(MAP_MARGIN, MAP_TOP, mapWidth(), MAP_H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(MAP_MARGIN, MAP_TOP, mapWidth(), MAP_H);
    ctx.clip();
    ctx.fillStyle = here().land;
    ctx.fillRect(MAP_MARGIN, MAP_TOP + MAP_H - 4, mapWidth(), 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(255, 246, 220, 0.8)';
    ctx.lineWidth = 1.5;
    for (const lap of [0, -mapWidth()]) { // the view may lie across the ends
        const box = [mapX(camX) + lap, MAP_TOP + 1, (viewW / WORLD_W) * mapWidth(), MAP_H - 2];
        ctx.fillRect(...box);
        ctx.strokeRect(...box);
    }
    ctx.restore();

    for (const lamb of lambs) {
        const danger = lamb.state === 'carried' || lamb.state === 'falling';
        ctx.fillStyle = danger ? '#ffd34d' : '#ffffff';
        circle(mapX(lamb.x), mapY(lamb.y), danger ? 3.5 : 2);
    }
    for (const b of birds) {
        const [x, y] = [mapX(b.x), mapY(b.y)];
        polygon(MAP_COLORS[b.strong ? 'strong' : b.type], [[x - 5, y - 3], [x + 5, y - 3], [x, y + 4]]);
    }
    if (state !== 'dying') {
        const [x, y, f] = [mapX(eagle.x), mapY(eagle.y), eagle.facing];
        polygon('#7dffb0', [[x + 7 * f, y], [x - 5 * f, y - 5], [x - 5 * f, y + 5]]);
    }
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
}

function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
}
