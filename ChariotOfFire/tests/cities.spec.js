// The twelve cities, and going from one to the next.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { SETTLE, open, start, advance, finish, rideCity } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test('there are twelve, each with its own name, verse and streets', async ({ page }) => {
    const cities = await page.evaluate(() => CITIES);
    expect(cities.length).toBe(12);
    for (const key of ['name', 'ref', 'verse', 'plan']) {
        expect(new Set(cities.map((c) => JSON.stringify(c[key]))).size, key).toBe(12);
    }
});

test('each has every kind of thing, in order, inside the city, with the idol last', async ({ page }) => {
    const cities = await page.evaluate(() => CITIES.map((_, i) => buildCity(i + 1)));
    cities.forEach((city, i) => {
        const where = `city ${i + 1}`;
        for (const kind of ['jar', 'altar', 'rider', 'wall']) expect(city.some((o) => o.kind === kind), `${where} ${kind}`).toBe(true);
        expect(city.filter((o) => o.kind === 'idol'), where).toHaveLength(1);
        expect(city.at(-1).kind, where).toBe('idol');
        city.forEach((o, k) => {
            expect(o.z, where).toBeGreaterThan(k ? city[k - 1].z : 0);
            if (o.kind !== 'wall') {
                expect(o.x - o.half, where).toBeGreaterThanOrEqual(0);
                expect(o.x + o.half, where).toBeLessThanOrEqual(200);
            }
        });
    });
});

test('every gate has room for the chariot, and can be reached from the one before', async ({ page }) => {
    const bad = await page.evaluate(() => CITIES.flatMap((_, i) => {
        let last = { z: 0, openX: [90, 110], openAlt: [35, 55] };
        return buildCity(i + 1).filter((o) => o.kind === 'wall').filter((o) => {
            const room = o.openX[1] - o.openX[0] >= 40 && o.openAlt[1] - o.openAlt[0] >= 40
                && o.openX[0] >= 0 && o.openX[1] <= CITY_W && o.openAlt[0] >= 0 && o.openAlt[1] <= MAX_ALT;
            const mid = ([a, b]) => (a + b) / 2;
            const need = Math.max(Math.abs(mid(o.openX) - mid(last.openX)) / STEER_SPEED, Math.abs(mid(o.openAlt) - mid(last.openAlt)) / CLIMB_SPEED);
            const have = (o.z - last.z) / scrollSpeedFor(i + 1);
            last = o;
            return !room || need * 1.5 > have;
        }).map((o) => [i + 1, o.z]);
    }));
    expect(bad).toEqual([]);
});

test('the first city cannot be crossed on the oil you start with', async ({ page }) => {
    const seconds = await page.evaluate(() => CITIES.map((_, i) => buildCity(i + 1).at(-1).z / scrollSpeedFor(i + 1)));
    expect(seconds[0]).toBeGreaterThan(await page.evaluate(() => OIL_MAX / OIL_RATE));
    for (const s of seconds) expect(s).toBeGreaterThan(12);
});

for (let n = 1; n <= 12; n++) {
    test(`a careful player can cross city ${n} with three chariots`, async ({ page }) => {
        for (const slow of [12, 24, 36]) { // a tenth to three tenths of a second late
            const r = await page.evaluate(rideCity, { n, slow });
            expect(r.crossed, JSON.stringify(r)).toBe(true);
            expect(r.lost, JSON.stringify(r)).toBeLessThanOrEqual(2);
        }
    });

    test(`city ${n} is lost by someone who does nothing, and hard on one who hides up high`, async ({ page }) => {
        expect((await page.evaluate(rideCity, { n, idle: true })).lost).toBeGreaterThanOrEqual(3);
        expect((await page.evaluate(rideCity, { n, high: true })).lost).toBeGreaterThanOrEqual(1);
    });
}

test('crossing one pays 1000 and ten for each measure of oil, and opens the next', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { score = 50; oil = 50.9; objects.length = 0; toppled = true; });
    await advance(page, 1);
    expect(await page.evaluate(() => [state, score, reached])).toEqual(['cleared', 1550, 2]);
    await expect(page.locator('#overlay-title')).toHaveText('The idol is fallen!');
    await expect(page.locator('#overlay-goal')).toContainText('500');
});

test('riding past the idol crosses the city too, but the card does not call it fallen', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { objects.length = 0; });
    await advance(page, 1);
    await expect(page.locator('#overlay-title')).toHaveText('You are through the city!');
});

test('the next starts with a full measure, and a chariot more after every fourth', async ({ page }) => {
    await start(page, [], 3);
    await page.evaluate(() => { lives = 2; oil = 20; finishCity(); });
    await page.waitForTimeout(SETTLE);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level, lives, oil, score, toppled])).toEqual(['playing', 4, 2, 100, 1200, false]);
    await page.evaluate(() => finishCity());
    expect(await page.evaluate(() => lives)).toBe(3);
    await expect(page.locator('#overlay-goal')).toContainText('chariot more');
});

test('the twelfth finishes the game, and Play Again goes back to the first', async ({ page }) => {
    await start(page, [], 12);
    await page.evaluate(() => { toppled = true; finishCity(); });
    expect(await page.evaluate(() => [state, won, reached])).toEqual(['over', true, 1]);
    await expect(page.locator('#overlay-title')).toHaveText('Every idol is fallen!');
    await expect(page.locator('#overlay-sub')).toContainText('Isaiah 21:9');
    await expect(page.locator('#name-form')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => [state, level, score, won])).toEqual(['playing', 1, 0, false]);
});

test('cities reached can be chosen, by button or arrow key, and are remembered', async ({ page }) => {
    await expect(page.locator('#picker')).toBeHidden();
    await open(page, { 'chariot-reached': '3' });
    await expect(page.locator('#pick-name')).toContainText('3.');
    await page.locator('#btn-prev').click();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft'); // no further than the first
    await expect(page.locator('#pick-name')).toContainText('1.');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
});

test('an earlier city does not take back later ones, and the menu offers the next', async ({ page }) => {
    await open(page, { 'chariot-reached': '7' });
    await start(page, [], 2);
    await page.evaluate(() => finishCity());
    await page.waitForTimeout(SETTLE);
    await page.locator('#btn-home').click();
    expect(await page.evaluate(() => [reached, loadReached(), pick])).toEqual([7, 7, 3]);
});

test('after a game over the same city is tried again, from nothing', async ({ page }) => {
    await start(page, [], 5);
    await finish(page, 0);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 5, 0, 3]);
});

test('the game browser and the README list the game', () => {
    const root = path.resolve(__dirname, '../..');
    const games = JSON.parse(fs.readFileSync(path.join(root, 'game-browser/src/assets/games.json'), 'utf8'));
    const entry = games.find((g) => g.id === 'chariot-of-fire');
    expect(entry).toMatchObject({ name: 'Chariot of Fire', dir: 'ChariotOfFire', path: 'games/ChariotOfFire/index.html' });
    expect(entry.description).toContain('twelve');
    expect(fs.existsSync(path.join(root, entry.thumbnail.replace('games/', '')))).toBe(true);
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toContain('| Chariot of Fire | [ChariotOfFire/](ChariotOfFire/) |');
});
