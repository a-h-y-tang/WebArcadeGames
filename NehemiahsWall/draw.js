// Nehemiah's Wall: the board on the canvas. Nothing here changes the rules.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const C_VALLEY = '#7d6545';
const C_VALLEY_DEEP = '#54422c';
const C_LAND = '#4c5f38';
const C_LAND_HI = '#53673d';
const C_WALL = '#cbbd9d';
const C_WALL_DARK = '#8d8068';
const C_CASTLE = '#d9ae36';
const C_CASTLE_DARK = '#8d6f16';
const C_WOOD = '#6b4a2f';
const C_WOOD_DARK = '#3d2b1f';
const C_POOL = '#2f6f93';

const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };

function drawValley() {
    const grad = ctx.createLinearGradient(0, 0, (GATES[gateIndex(round)].edge + 1) * CELL, 0);
    grad.addColorStop(0, C_VALLEY_DEEP);
    grad.addColorStop(1, C_VALLEY);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Loose stones and scrub on the valley floor.
    for (const d of decor) {
        const x = (d.x / CANVAS_W) * shore[0] * CELL;
        ctx.fillStyle = d.shade > 0.6 ? 'rgba(225, 200, 155, 0.35)' : 'rgba(40, 28, 16, 0.35)';
        ctx.beginPath();
        ctx.ellipse(x, d.y, d.r * 1.6, d.r, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawLand() {
    for (let r = 0; r < ROWS; r++) {
        const x = shore[r] * CELL;
        ctx.fillStyle = C_LAND;
        ctx.fillRect(x, r * CELL, CANVAS_W - x, CELL);
        // A faint checker keeps the grid readable without banding the field.
        ctx.fillStyle = C_LAND_HI;
        for (let c = shore[r]; c < COLS; c++) {
            if ((c + r) % 2) ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
        }
        // The bank at the edge of the high ground.
        ctx.fillStyle = 'rgba(214, 196, 142, 0.55)';
        ctx.fillRect(x, r * CELL, 3, CELL);
        ctx.fillStyle = 'rgba(30, 20, 10, 0.4)';
        ctx.fillRect(x - 6, r * CELL, 6, CELL);
    }

    for (const d of decor) {
        const col = clamp(Math.floor(d.x / CELL), 0, COLS - 1);
        const row = clamp(Math.floor(d.y / CELL), 0, ROWS - 1);
        if (terrain[row][col] !== LAND) continue;
        ctx.fillStyle = d.shade > 0.5 ? 'rgba(170, 190, 130, 0.35)' : 'rgba(40, 56, 32, 0.45)';
        circle(d.x, d.y, d.r);
        ctx.fill();
    }

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (terrain[r][c] === POOL) drawPoolCell(c * CELL, r * CELL, c + r);
            else if (terrain[r][c] === HEAP) drawHeapCell(c * CELL, r * CELL, c * 3 + r);
        }
    }
}

function drawPoolCell(x, y, n) {
    ctx.fillStyle = C_POOL;
    ctx.fillRect(x, y, CELL, CELL);
    ctx.fillStyle = 'rgba(190, 228, 245, 0.35)';
    ctx.fillRect(x + (n % 3) * 4 + 2, y + 6, 8, 1.5);
    ctx.fillRect(x + ((n + 1) % 3) * 4 + 1, y + 14, 6, 1.5);
}

function drawHeapCell(x, y, n) {
    ctx.fillStyle = '#4a4034';
    ctx.fillRect(x, y, CELL, CELL);
    const stones = [[5, 6, 4.5], [14, 5, 4], [8, 14, 5], [16, 14, 3.5]];
    stones.forEach(([dx, dy, size], i) => {
        ctx.fillStyle = (i + n) % 2 ? '#857660' : '#6e614f';
        circle(x + dx, y + dy, size);
        ctx.fill();
    });
}

function drawWallCell(c, r) {
    const x = c * CELL;
    const y = r * CELL;
    ctx.fillStyle = C_WALL_DARK;
    ctx.fillRect(x, y, CELL, CELL);
    ctx.fillStyle = C_WALL;
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x + 1, y + CELL / 2 - 1, CELL - 2, 1.5);
    ctx.fillRect(x + CELL / 2 - 1, y + 1, 1.5, CELL / 2 - 2);
    ctx.fillRect(x + CELL / 4, y + CELL / 2, 1.5, CELL / 2 - 2);
}

function drawCastles() {
    for (const castle of castles) {
        const x = castle.col * CELL;
        const y = castle.row * CELL;
        const size = castle.size * CELL;
        const held = isEnclosed(castle);

        ctx.fillStyle = held ? C_CASTLE_DARK : '#6b5a48';
        ctx.fillRect(x, y, size, size);
        ctx.fillStyle = held ? C_CASTLE : '#8b7a66';
        ctx.fillRect(x + 3, y + 3, size - 6, size - 6);

        // Battlements along the top.
        ctx.fillStyle = held ? C_CASTLE_DARK : '#6b5a48';
        for (let i = 0; i < castle.size * 2; i++) {
            if (i % 2) continue;
            ctx.fillRect(x + i * (CELL / 2), y, CELL / 2, 6);
        }

        // Keep + banner.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(x + size / 2 - 6, y + size / 2 - 6, 12, 14);
        ctx.fillStyle = held ? '#f2e3a8' : '#5c5147';
        ctx.fillRect(x + size / 2 - 1, y + 8, 2, size / 2 - 8);
        ctx.fillStyle = held ? '#e2584a' : '#6e5b52';
        ctx.beginPath();
        ctx.moveTo(x + size / 2 + 1, y + 9);
        ctx.lineTo(x + size / 2 + 11, y + 13);
        ctx.lineTo(x + size / 2 + 1, y + 17);
        ctx.closePath();
        ctx.fill();
    }
}

// Debris marks every hole the raiders have made, so the repair phase reads at
// a glance: patch the grey scars and the ring closes again.
function drawRubble() {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!rubble[r][c] || structures[r][c] !== EMPTY) continue;
            const x = c * CELL;
            const y = r * CELL;
            ctx.fillStyle = 'rgba(38, 32, 26, 0.45)';
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
            ctx.fillStyle = 'rgba(150, 156, 160, 0.75)';
            ctx.fillRect(x + 4, y + 5, 4, 3);
            ctx.fillRect(x + 11, y + 4, 3, 3);
            ctx.fillRect(x + 6, y + 12, 3, 3);
            ctx.fillRect(x + 12, y + 11, 5, 4);
        }
    }
}

function drawStructures() {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (structures[r][c] === WALL) drawWallCell(c, r);
        }
    }
    drawCastles();
    drawGateway();
    for (const cannon of cannons) drawCannon(cannon);
}

// The gate itself: doors in the first wall, for as long as that stone stands.
function drawGateway() {
    const row = Math.floor((RING.top + RING.bottom) / 2);
    if (structures[row][RING.left] !== WALL) return;
    const x = RING.left * CELL;
    const y = row * CELL;
    ctx.fillStyle = C_WOOD_DARK;
    ctx.fillRect(x + 2, y + 1, CELL - 4, CELL - 2);
    ctx.fillStyle = C_WOOD;
    ctx.fillRect(x + 4, y + 3, CELL - 8, 6);
    ctx.fillRect(x + 4, y + 11, CELL - 8, 6);
}

function drawCannon(cannon) {
    const { x, y } = cannonCenter(cannon);
    const x0 = cannon.col * CELL;
    const y0 = cannon.row * CELL;

    ctx.fillStyle = '#6f6553';
    ctx.fillRect(x0 + 1, y0 + 1, CELL * 2 - 2, CELL * 2 - 2);
    ctx.fillStyle = '#8d816a';
    ctx.fillRect(x0 + 3, y0 + 3, CELL * 2 - 6, CELL * 2 - 6);

    // A timber frame, with the throwing arm thrown forward just after a shot.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cannon.angle);
    ctx.fillStyle = C_WOOD_DARK;
    ctx.fillRect(-13, -10, 26, 4);
    ctx.fillRect(-13, 6, 26, 4);
    ctx.fillRect(-2, -10, 4, 20);
    ctx.fillStyle = '#b98a55';
    const reach = -14 + cannon.recoil * 26;
    ctx.fillRect(Math.min(0, reach), -1.5, Math.abs(reach), 3);
    ctx.fillStyle = cannon.cool > 0 ? C_WOOD_DARK : '#efe6d2'; // a stone in the cup when loaded
    circle(reach, 0, 4);
    ctx.fill();
    ctx.restore();
}

const RAIDER_LOOK = {
    cart: { body: C_WOOD, banner: '#e6dccb' },
    scout: { body: '#9a6b36', banner: '#f0b429' },
    heavy: { body: '#3f3a3a', banner: '#c2473a' },
};

function drawShips() {
    for (const ship of ships) {
        const look = RAIDER_LOOK[ship.kind];
        const x = ship.x;
        const y = ship.row * CELL + Math.sin(ship.bob * 2) * 0.6;
        const big = ship.kind === 'heavy' ? 3 : 0;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(x + SHIP_W / 2, y + SHIP_H, SHIP_W / 2, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Banner, throwing arm and wagon; it flashes pale when struck.
        ctx.fillStyle = C_WOOD_DARK;
        ctx.fillRect(x + 12, y - 14, 2, 18);
        ctx.fillStyle = look.banner;
        ctx.beginPath();
        ctx.moveTo(x + 14, y - 14);
        ctx.lineTo(x + 27, y - 10);
        ctx.lineTo(x + 14, y - 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#a57c4e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 42, y + 4);
        ctx.lineTo(x + 30, y - 7);
        ctx.stroke();
        ctx.fillStyle = '#d8ccb4';
        circle(x + 30, y - 7, 3);
        ctx.fill();
        ctx.fillStyle = ship.flash > 0 ? '#f6e7c8' : look.body;
        ctx.fillRect(x + 4, y + 3 - big, SHIP_W - 8, 10 + big);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(x + 4, y + 7, SHIP_W - 8, 1.5);

        for (const wx of [x + 14, x + SHIP_W - 14]) {
            ctx.fillStyle = '#2a1d13';
            circle(wx, y + 14, 6);
            ctx.fill();
            ctx.strokeStyle = '#b98a55';
            ctx.lineWidth = 1.2;
            const turn = ship.x / 6;
            ctx.beginPath();
            for (const a of [turn, turn + Math.PI / 2]) {
                ctx.moveTo(wx - Math.cos(a) * 5, y + 14 - Math.sin(a) * 5);
                ctx.lineTo(wx + Math.cos(a) * 5, y + 14 + Math.sin(a) * 5);
            }
            ctx.stroke();
        }

        // One pip for every hit it can still take.
        ctx.fillStyle = '#ffe08a';
        for (let i = 0; ship.hp > 1 && i < ship.hp; i++) ctx.fillRect(x + 38 + i * 5, y - 14, 3, 4);
    }
}

function drawShots() {
    for (const shot of shots) {
        const k = Math.min(1, shot.t / shot.dur);
        const groundY = shot.y0 + (shot.ty - shot.y0) * k;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath();
        ctx.ellipse(shot.x, groundY, 4, 2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = shot.side === 'player' ? '#f4f0e6' : '#33261b';
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawBlasts() {
    for (const blast of blasts) {
        const k = blast.t / blast.life;
        const radius = BLAST_R * (0.4 + k);
        ctx.strokeStyle = `rgba(255, ${blast.side === 'player' ? 210 : 150}, 90, ${1 - k})`;
        ctx.lineWidth = 3 * (1 - k) + 0.5;
        ctx.beginPath();
        ctx.arc(blast.x, blast.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 236, 190, ${0.5 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(blast.x, blast.y, radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawTerritoryTint() {
    ctx.fillStyle = 'rgba(190, 255, 170, 0.22)';
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (isTerritory(c, r)) {
                ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
            }
        }
    }
}

function drawCursor() {
    if (state !== 'running') return;

    if (phase === 'place') {
        if (cannonsLeft <= 0) return;
        const ok = canPlaceCannon(cursor.col, cursor.row);
        ctx.fillStyle = ok ? 'rgba(120, 230, 150, 0.35)' : 'rgba(230, 100, 90, 0.3)';
        ctx.fillRect(cursor.col * CELL, cursor.row * CELL, CELL * 2, CELL * 2);
        ctx.strokeStyle = ok ? '#7ce696' : '#e2584a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cursor.col * CELL + 0.5, cursor.row * CELL + 0.5, CELL * 2 - 1, CELL * 2 - 1);
        if (ok) {
            // How far a catapult set here would throw.
            const { x, y } = cannonCenter(cursor);
            ctx.strokeStyle = 'rgba(255, 220, 140, 0.55)';
            ctx.setLineDash([6, 6]);
            circle(x, y, CANNON_RANGE);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        return;
    }

    if (phase === 'repair' && currentPiece) {
        const ok = canPlacePiece(cursor.col, cursor.row);
        ctx.fillStyle = ok ? 'rgba(200, 220, 235, 0.55)' : 'rgba(230, 100, 90, 0.35)';
        for (const [dc, dr] of currentPiece.cells) {
            ctx.fillRect((cursor.col + dc) * CELL + 1, (cursor.row + dr) * CELL + 1, CELL - 2, CELL - 2);
        }
        return;
    }

    // Battle: where the stones will be thrown.
    const x = cellCenter(cursor.col);
    const y = cellCenter(cursor.row);
    ctx.strokeStyle = canReach(x, y) ? 'rgba(255, 220, 140, 0.8)' : 'rgba(230, 100, 90, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x + 13, y);
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x, y + 13);
    ctx.stroke();
}

function drawNextPiece() {
    if (phase !== 'repair' || !nextPiece) return;
    const boxW = 76;
    const boxH = 54;
    const x = 8; // over the valley, which is empty while you build
    const y = 8;
    ctx.fillStyle = 'rgba(8, 18, 28, 0.78)';
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeStyle = 'rgba(160, 190, 215, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, boxW - 1, boxH - 1);
    ctx.fillStyle = '#9db6c9';
    ctx.font = 'bold 9px "Segoe UI", sans-serif';
    ctx.fillText('NEXT', x + 6, y + 12);

    const w = Math.max(...nextPiece.cells.map((c) => c[0])) + 1;
    const h = Math.max(...nextPiece.cells.map((c) => c[1])) + 1;
    const size = 9;
    const ox = x + boxW / 2 - (w * size) / 2;
    const oy = y + 18 + (30 - h * size) / 2;
    ctx.fillStyle = C_WALL;
    for (const [dc, dr] of nextPiece.cells) {
        ctx.fillRect(ox + dc * size, oy + dr * size, size - 1, size - 1);
    }
}

// A short banner announces each phase, so the switch is never a surprise.
let banner = { text: '', t: 0 };

function showBanner(text) {
    banner = { text, t: 1.4 };
    announce(text);
}

function drawBanner() {
    if (banner.t <= 0) return;
    const fade = Math.min(1, banner.t / 0.6);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(6, 14, 22, 0.72)';
    ctx.fillRect(0, CANVAS_H / 2 - 26, CANVAS_W, 52);
    ctx.fillStyle = '#f0c04a';
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.text, CANVAS_W / 2, CANVAS_H / 2, CANVAS_W - 30);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

function draw() {
    // The board is drawn in its own units and scaled to the canvas's real pixels.
    ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);
    drawValley();
    drawLand();
    if (state === 'running' && phase === 'place') drawTerritoryTint();
    drawRubble();
    drawStructures();
    drawShips();
    drawShots();
    drawBlasts();
    drawCursor();
    drawNextPiece();
    drawBanner();
    updateHud();
}
