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
 * Plays a ground as a person might: four times a second it thinks of what it could do next
 * and what would come of it in the next three quarters of a second, and does the best.
 */
function play(n) {
    const LOOK = 250;
    const DEEP = 3;
    const ACTS = [...Object.keys(DIRS), 'puff', 'wait'];
    const save = () => ({
        grid, player, moles, rocks,
        rest: [state, score, lives, clock, moleIn, queued, moveIn, pumpIn, gust, caught, won, best, reached, owed],
    });
    const load = (s) => {
        grid = s.grid.map((row) => [...row]);
        player = { ...s.player };
        moles = s.moles.map((m) => ({ ...m }));
        rocks = s.rocks.map((k) => ({ ...k }));
        [state, score, lives, clock, moleIn, queued, moveIn, pumpIn, gust, caught, won, best, reached, owed] = s.rest;
    };
    const act = (a) => {
        heading = null;
        pumping = a === 'puff';
        if (pumping) pump();
        else if (a !== 'wait') press(a);
        step(LOOK);
    };
    const worth = () => {
        if (state !== 'running') return won || state === 'cleared' ? 1e6 : -1e6;
        const nearest = Math.min(...moles.map((m) => Math.abs(m.r - player.r) + Math.abs(m.c - player.c)));
        const puffs = moles.reduce((sum, m) => sum + m.puff, 0);
        return lives * 10000 - moles.length * 500 + puffs * 60 - Math.abs(nearest - 3) * 8;
    };
    /** The best that can come of the next `deep` acts, and the first of them. */
    const think = (deep) => {
        if (!deep || state !== 'running' || caught) return { value: worth() };
        const now = save();
        let found = { value: -Infinity };
        for (const a of ACTS) {
            load(now);
            act(a);
            const value = think(deep - 1).value - (DEEP - deep); // sooner is better
            if (value > found.value) found = { value, a };
        }
        load(now);
        return found;
    };

    updateHud = showScreen = hideOverlay = () => {}; // nothing thought of is to be shown
    startGame(n);
    let ms = 0;
    for (; state === 'running' && ms < 120000; ms += LOOK) act(think(DEEP).a || 'wait');
    return { done: won || state === 'cleared', lives, seconds: ms / 1000 };
}

for (let n = 1; n <= 12; n++) {
    test(`ground ${n} can be cleared with a life to spare`, async ({ page }) => {
        test.setTimeout(40000);
        const r = await page.evaluate(`(${play})(${n})`);
        expect(r.done, JSON.stringify(r)).toBe(true);
        expect(r.lives, JSON.stringify(r)).toBeGreaterThanOrEqual(2);
    });
}
