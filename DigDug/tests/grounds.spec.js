// The twelve grounds: that they are drawn right, get harder, and can all be cleared.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with a name, a map and a verse of its own', async ({ page }) => {
    const all = await page.evaluate(() => GROUNDS);
    expect(all).toHaveLength(12);
    for (const key of ['name', 'verse']) expect(new Set(all.map((g) => g[key])).size).toBe(12);
    expect(new Set(all.map((g) => g.map.join())).size).toBe(12);
    for (const g of all) expect(g.ref).toMatch(/^[A-Z][a-z]+ \d+:\d+$/);
});

test('every map fits the board and starts fairly', async ({ page }) => {
    const all = await page.evaluate(() => GROUNDS);
    all.forEach(({ name, map }) => {
        const at = (r, c) => (map[r - 1] || '')[c];
        expect(map, name).toHaveLength(14);
        expect(at(1, 6), `${name}: the shaft`).toBe('.');
        const seen = new Set(['1,6']);
        for (const cell of seen) { // everything open to the shaft
            const [r, c] = cell.split(',').map(Number);
            for (const [y, x] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) if ('.m'.includes(at(y, x) || '#')) seen.add(`${y},${x}`);
        }
        map.forEach((row, i) => {
            expect(row, name).toMatch(/^[#.mo]{13}$/);
            [...row].forEach((ch, c) => {
                const r = i + 1;
                if (ch === 'm') {
                    expect(r + Math.abs(c - 6), `${name}: a mole too near the start`).toBeGreaterThanOrEqual(5);
                    expect(seen.has(`${r},${c}`), `${name}: a mole with an open way`).toBe(false);
                }
                if (ch === 'o') expect('#o', `${name}: a rock at ${r},${c} hangs in the air`).toContain(at(r + 1, c) || '?');
            });
        });
    });
});

test('they only get harder', async ({ page }) => {
    const all = await page.evaluate(() => GROUNDS.map((g) => ({ moles: g.map.join('').split('m').length - 1, pace: g.pace, patience: g.patience })));
    expect(all[0].moles).toBe(2);
    expect(all[11].moles).toBe(8);
    for (let i = 1; i < all.length; i++) {
        expect(all[i].moles).toBeGreaterThanOrEqual(all[i - 1].moles);
        expect(all[i].pace).toBeLessThan(all[i - 1].pace);
        expect(all[i].patience).toBeLessThan(all[i - 1].patience);
    }
    expect(all[11].pace, 'a digger can always outrun a mole').toBeGreaterThan(await page.evaluate(() => PLAYER_STEP_MS * 1.5));
});

/**
 * Plays a ground with no more than a person has: it looks at the board every LOOK ms and
 * makes one move or puff. It keeps moles in front of it, and backs off from any it cannot face.
 */
function play(n, LOOK) {
    startGame(n);
    const dirs = Object.keys(DIRS);
    const far = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    const go = (d) => ({ r: player.r + DIRS[d].dr, c: player.c + DIRS[d].dc });
    const clear = ({ r, c }) => inBounds(r, c) && !hasRock(r, c) && !hasRock(r - 1, c);
    const gap = (p) => Math.min(...moles.map((m) => far(m, p)));
    /** How far off the first mole is along an open tunnel this way, or 0. */
    const sight = (d) => {
        for (let i = 1; i <= REACH; i++) {
            const r = player.r + DIRS[d].dr * i;
            const c = player.c + DIRS[d].dc * i;
            if (!isDug(r, c) || hasRock(r, c)) return 0;
            if (moles.some((m) => m.r === r && m.c === c)) return i;
        }
        return 0;
    };
    let t = 0;
    for (; state === 'running' && t < 240000; t += LOOK) {
        if (!caught) {
            const facing = dirs.find((d) => sight(d) > 1);
            const target = [...moles].sort((a, b) => far(a, player) - far(b, player))[0];
            const ways = dirs.filter((d) => clear(go(d)));
            if (sight(player.dir)) pump();
            else if (gap(player) <= 1) press(ways.sort((a, b) => gap(go(b)) - gap(go(a)))[0]);
            else if (facing) press(facing);
            else if (gap(player) > 3) press(ways.sort((a, b) => far(go(a), target) - far(go(b), target))[0]);
        }
        step(LOOK);
    }
    return { state, lives, seconds: t / 1000 };
}

for (let n = 1; n <= 12; n++) {
    test(`ground ${n} can be cleared with three lives, looking four times a second`, async ({ page }) => {
        const r = await page.evaluate(`(${play})(${n}, 250)`);
        expect(r, JSON.stringify(r)).toMatchObject({ state: n === 12 ? 'over' : 'cleared' });
        expect(r.lives, JSON.stringify(r)).toBeGreaterThan(0);
    });
}
