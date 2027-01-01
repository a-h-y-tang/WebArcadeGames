// The twelve coasts: that each is sound, and that each can be cleared.
const { test, expect } = require('@playwright/test');
const { open, read, startFrozen } = require('./helpers');
const { installBot } = require('./bot');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with its own name, verse and shape', async ({ page }) => {
    const list = await read(page, () => COASTS);
    expect(list).toHaveLength(12);
    for (const key of ['name', 'verse', 'ref']) expect(new Set(list.map((c) => c[key])).size).toBe(12);
    expect(new Set(list.map((c) => JSON.stringify(c.land))).size).toBe(12);
    for (const c of list) expect(c.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
    const counts = list.map((c) => c.waves.length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
});

test('every coast is one sea, with its waves afloat and away from the start', async ({ page }) => {
    const faults = await read(page, () => {
        const out = [];
        COASTS.forEach((c, i) => {
            startGame(i + 1);
            const sea = grid.flat().filter((t) => t === TILE.SEA).length;
            if (sea < 500) out.push(`${c.name}: only ${sea} cells of sea`);
            if (grid[player.y][player.x] !== TILE.LAND) out.push(`${c.name}: starts in the water`);
            for (const w of waves) {
                if (grid[w.y][w.x] !== TILE.SEA) out.push(`${c.name}: wave ${w.x},${w.y} on land`);
                if (Math.hypot(w.x - player.x, w.y - player.y) < 6) out.push(`${c.name}: wave at the start`);
            }
            if (cutOff(waves.slice(0, 1)).length) out.push(`${c.name}: more than one sea`);
        });
        return out;
    });
    expect(faults).toEqual([]);
});

for (let n = 1; n <= 12; n++) {
    test(`coast ${n} can be cleared with three lives`, async ({ page }) => {
        await installBot(page);
        await startFrozen(page, n);
        const end = await read(page, () => playCoast({ foresight: 60, seed: 5 }));
        expect(end.state).toBe('cleared');
    });
}
