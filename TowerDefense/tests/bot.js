// Scripted players, run inside the page. They play a whole place by the rules.
const BOT = `
    // How much of the road a tower on this cell would cover.
    function coverage(col, row) {
        const c = cellCenter(col, row);
        const range = 2.6 * CELL;
        let hits = 0;
        for (let d = 0; d <= pathLength; d += 8) {
            const p = pointAt(d);
            if (Math.hypot(p.x - c.x, p.y - c.y) <= range) hits++;
        }
        return hits;
    }
    function rankedSpots() {
        const out = [];
        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                if (!isBuildable(c, r)) continue;
                const cov = coverage(c, r);
                if (cov > 0) out.push({ col: c, row: r, cov });
            }
        }
        return out.sort((a, b) => b.cov - a.cov);
    }

    // Ten towers quickly on the best-covered cells, then upgrades, then more towers.
    function careful(spots) {
        for (let guard = 0; guard < 400; guard++) {
            const best = towers.filter((t) => t.level < MAX_LEVEL)
                .sort((a, b) => coverage(b.col, b.row) - coverage(a.col, a.row))[0];
            const next = spots.find((s) => isBuildable(s.col, s.row));
            const type = towers.length % 4 === 1 ? 'cannon' : towers.length % 7 === 3 ? 'frost' : 'arrow';
            if (next && towers.length < 10 && gold >= TOWER_TYPES[type].cost) {
                placeTower(next.col, next.row, type);
            } else if (best && gold >= TOWER_TYPES[best.type].cost * 2) {
                upgradeTower(best.col, best.row);
            } else if (next && gold >= TOWER_TYPES[type].cost && towers.length < 45) {
                placeTower(next.col, next.row, type);
            } else {
                break;
            }
        }
    }

    // Six cheap towers in scan order, never upgraded.
    function careless() {
        for (let row = 0; row < GRID_ROWS; row++) {
            for (let col = 0; col < GRID_COLS; col++) {
                if (towers.length >= 6) return;
                if (isBuildable(col, row) && gold >= TOWER_TYPES.arrow.cost) placeTower(col, row, 'arrow');
            }
        }
    }

    // Plays place n to its end; spender(spots) is called before each wave.
    function playPlace(n, spender) {
        startGame(n);
        const spots = rankedSpots();
        for (let guard = 0; state === 'running' && guard < 200000; guard++) {
            if (!waveActive) {
                spender(spots);
                startWave();
            }
            step(0.02);
        }
        return { state, wave, lives, score, towers: towers.length };
    }
`;

module.exports = { BOT };
