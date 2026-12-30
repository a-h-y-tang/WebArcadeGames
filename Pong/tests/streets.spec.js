// The twelve streets: sound, fair, harder as they go, and each one winnable.
const { test, expect } = require('@playwright/test');
const { open, playMatch } = require('./helpers');

test('there are twelve, each with a name, a friend, a verse and its place in the Bible', async ({ page }) => {
    await open(page);
    const streets = await page.evaluate(() => STREETS);
    expect(streets).toHaveLength(12);
    for (const key of ['name', 'friend', 'ref']) expect(new Set(streets.map((s) => s[key])).size, key).toBe(12);
    for (const s of streets) {
        expect(s.verse.length).toBeGreaterThan(20);
        expect(s.note.length).toBeGreaterThan(10);
        expect(s.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
    }
});

test('the ball and your friend get quicker and the bats never longer, but the bat can always be beaten', async ({ page }) => {
    await open(page);
    const { streets, steepest } = await page.evaluate(() => ({ streets: STREETS, steepest: Math.sin(MAX_ANGLE) }));
    streets.forEach((s, i) => {
        const last = streets[i - 1];
        if (last) {
            expect(s.serve).toBeGreaterThanOrEqual(last.serve);
            expect(s.top).toBeGreaterThanOrEqual(last.top);
            expect(s.quick).toBeGreaterThanOrEqual(last.quick);
            expect(s.bat).toBeLessThanOrEqual(last.bat);
        }
        expect(s.top * steepest, s.name).toBeGreaterThan(s.quick);
    });
});

test('what stands in a street is the same for both sides, clear of the bats, the serve and the walls', async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => {
        const wrong = [];
        STREETS.forEach((s, i) => {
            startGame(i + 1);
            for (let ms = 0; ms < 12000; ms += 100) {
                elapsed = ms;
                const things = thingsNow();
                for (const t of things) {
                    if (!things.some((o) => Math.abs(o.x + t.x - WIDTH) < 0.01 && Math.abs(o.y + t.y - HEIGHT) < 0.01 && o.r === t.r)) wrong.push([s.name, 'uneven', ms]);
                    if (t.x - t.r < 130 || t.x + t.r > WIDTH - 130) wrong.push([s.name, 'near a bat']);
                    if (Math.hypot(t.x - WIDTH / 2, t.y - HEIGHT / 2) < t.r + 30) wrong.push([s.name, 'on the serve', ms]);
                    if (t.y - t.r < 2 * BALL_R + 6 || t.y + t.r > HEIGHT - 2 * BALL_R - 6) wrong.push([s.name, 'against a wall', ms]);
                }
            }
        });
        return wrong;
    });
    expect(bad).toEqual([]);
});

for (let n = 1; n <= 12; n++) {
    test(`street ${n} can be won by an ordinary player, and lost`, async ({ page }) => {
        await open(page);
        const games = [];
        for (let seed = 1; seed <= 20; seed++) games.push(await page.evaluate(playMatch, { n, seed }));
        const wins = games.filter((g) => g.won).length;
        const longest = Math.max(...games.map((g) => g.seconds));
        console.log(`street ${n}: won ${wins}/20, mean ${Math.round(games.reduce((a, g) => a + g.seconds, 0) / 20)} s, longest ${Math.round(longest)} s, mean score ${Math.round(games.reduce((a, g) => a + g.score, 0) / 20)}`);
        expect(wins).toBeGreaterThanOrEqual(4);
        expect(longest).toBeLessThan(600);
    });
}
