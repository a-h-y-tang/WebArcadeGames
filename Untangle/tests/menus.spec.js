const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, move, solve } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const five = [3000, 2800, 2600, 2400, 2200].map((score, i) => ({ name: `P${i}`, score, net: i + 1 }));
const LATE = 1050; // the time the last screen takes to answer

test.describe('the menu', () => {
    test('says what the game is, and starts the first net', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Untangle');
        await expect(title(page)).toHaveText('Untangle');
        await expect(page.locator('#overlay-detail')).toContainText('no two lines cross');
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#number')).toHaveText('1/12');
        await expect(page.locator('#net-name')).toHaveText('Mending Nets');
    });

    test('any net can be picked, and the first not yet untangled is offered', async ({ page }) => {
        await open(page, { 'untangle-nets': [{ score: 500, moves: 3 }, { score: 600, moves: 1 }] });
        await expect(page.locator('#pick-name')).toHaveText('3. Threefold Cord');
        await expect(page.locator('#pick-best')).toHaveText('not yet untangled');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('best 600, fewest moves 1');
        await page.locator('#btn-prev').click();
        await page.locator('#btn-prev').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('1. Mending Nets');
        for (let n = 0; n < 12; n++) await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('12. Not Broken');
        await page.locator('#btn-start').click();
        await expect(page.locator('#number')).toHaveText('12/12');
    });

    test('the fewest moves of the older game still count, each for its own net', async ({ page }) => {
        await open(page, { 'untangle.best.0': '4', 'untangle.best.1': '9', 'untangle.best.3': 'x' });
        await expect(page.locator('#pick-name')).toHaveText('2. Scarlet Thread');
        const nets = await page.evaluate(() => loadNets());
        expect(nets.map((n) => n && n.moves)).toEqual([4, null, null, 9, ...Array(8).fill(null)]);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('fewest moves 4');
    });

    test('each net keeps its own game', async ({ page }) => {
        await open(page);
        await start(page, 3);
        await move(page, 0, 300, 20);
        await page.keyboard.press('n');
        await expect(page.locator('#number')).toHaveText('4/12');
        await move(page, 0, 300, 20);
        await move(page, 1, 20, 300);
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await expect(page.locator('#pick-best')).toHaveText('2 moves made');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('1 move made');
        await page.locator('#btn-start').click();
        await expect(page.locator('#moves')).toHaveText('1');
    });
});

test.describe('the end of a net', () => {
    test('the next net follows', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await expect(title(page)).toHaveText('Untangled!');
        await expect(page.locator('#overlay-sub')).toContainText('Matthew');
        await expect(page.locator('#board')).toHaveClass(/clear/);
        await expect(page.locator('#btn-start')).toHaveText('Next: Scarlet Thread');
        await page.waitForTimeout(LATE);
        await page.locator('#btn-start').click();
        await expect(page.locator('#number')).toHaveText('2/12');
    });

    test('the same net can be done again', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.waitForTimeout(LATE);
        await page.locator('#btn-again').click();
        await expect(page.locator('#number')).toHaveText('1/12');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('a click or key meant for the net does not press the buttons that come up', async ({ page }) => {
        await open(page, { 'untangle-scores': five });
        await start(page);
        await solve(page);
        await page.keyboard.press('Enter');
        await page.keyboard.press('n');
        await page.mouse.click(200, 200);
        await expect(title(page)).toHaveText('Untangled!');
        await page.waitForTimeout(LATE);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('Enter held down on the last move does not sign the score', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Enter');
        await solve(page);
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.keyboard.up('Enter');
    });

    test('a net done is done: undo, restart and hint leave it alone', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => { undo(); restart(); giveHint(); moveDot(0, 20, 20); });
        await expect(title(page)).toHaveText('Untangled!');
        await expect(page.locator('#crossings')).toHaveText('0');
        expect(await saved(page, 'untangle-scores')).toHaveLength(1);
    });

    test('after the last net comes the first', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await solve(page);
        await expect(page.locator('#btn-start')).toHaveText('Next: Mending Nets');
    });

    test('a worse game does not spoil the record of a net', async ({ page }) => {
        await open(page, { 'untangle-nets': [{ score: 900, moves: 1 }] });
        await start(page);
        await solve(page);
        expect((await saved(page, 'untangle-nets'))[0]).toEqual({ score: 900, moves: 1 });
    });
});

test.describe('high scores', () => {
    test('a top five score takes a name, and is on the menu after', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await expect(page.locator('#name-input')).toBeFocused();
        const score = await page.evaluate(() => score());
        await page.keyboard.type('Ruth nu12');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveText([`1Ruth nu12${score}1`]);
        await page.waitForTimeout(LATE);
        await page.locator('#btn-home').click();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(title(page)).toHaveText('High Scores');
        await expect(rows(page)).toHaveText([`1Ruth nu12${score}1`]);
        await page.locator('#btn-home').click();
        await expect(title(page)).toHaveText('Untangle');
    });

    test('a name typed but not saved is kept when the player goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.locator('#name-input').fill('Lydia');
        await page.waitForTimeout(LATE);
        await page.locator('#btn-start').click();
        expect((await saved(page, 'untangle-scores'))[0].name).toBe('Lydia');
    });

    test('a score is kept if the page is closed before it is signed', async ({ page }) => {
        await open(page, { 'untangle-name': 'Boaz' });
        await start(page);
        await solve(page);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        expect((await saved(page, 'untangle-scores'))[0].name).toBe('Boaz');
    });

    test('only five are kept, and a lower score is not asked for a name', async ({ page }) => {
        await open(page, { 'untangle-scores': five });
        await start(page);
        await solve(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        expect(await page.evaluate(() => [addScore('Tie', 2200, 1), addScore('Eve', 2700, 1)])).toEqual([-1, 2]);
        expect((await saved(page, 'untangle-scores')).map((s) => s.score)).toEqual([3000, 2800, 2700, 2600, 2400]);
    });

    test('a name is shown as it is written', async ({ page }) => {
        await open(page, { 'untangle-scores': [{ name: '<b>x</b>', score: 9, net: 2 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1<b>x</b>92']);
    });

    test('no scores yet', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toHaveText('No scores yet. Yours could be the first!');
    });
});

test.describe('saving', () => {
    test('a game goes on after the page is closed', async ({ page }) => {
        await open(page);
        await start(page, 5);
        await move(page, 0, 300, 20);
        await move(page, 2, 20, 300);
        await page.keyboard.press('h');
        const now = () => page.evaluate(() => JSON.stringify([dots, advice, { ...game, time: 0 }]));
        const before = await now();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await expect(page.locator('#pick-name')).toHaveText('5. Bands of Love');
        await page.locator('#btn-start').click();
        expect(await now()).toBe(before);
    });

    const good = { moves: [[0, 300, 20]], hints: 0, hinted: false, time: 5000, before: null };
    for (const [what, value] of Object.entries({
        'not JSON': '{', 'a number': 5, 'no such dot': [{ ...good, moves: [[6, 300, 20]] }], 'a place off the board': [{ ...good, moves: [[0, 300, 900]] }],
        'a place that is not a number': [{ ...good, moves: [[0, null, 20]] }], 'moves that are not a list': [{ ...good, moves: 'x' }], 'a move that is not a list': [{ ...good, moves: [7] }],
        'hints that are not a count': [{ ...good, hints: -1 }], 'no time': [{ ...good, time: null }], 'a restart that is not a list': [{ ...good, before: 7 }],
    })) {
        test(`a damaged save is passed over: ${what}`, async ({ page }) => {
            await open(page, { 'untangle-games': value, 'untangle-scores': value, 'untangle-nets': value, 'untangle.best.0': '-3' });
            await expect(page.locator('#btn-start')).toHaveText('Start');
            await page.locator('#btn-start').click();
            await expect(page.locator('#moves')).toHaveText('0');
        });
    }

    test('the same save undamaged is read', async ({ page }) => {
        await open(page, { 'untangle-games': [good] });
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('a save of a net already clear is passed over', async ({ page }) => {
        await open(page);
        const moves = await page.evaluate(() => buildNet(NETS[0]).answer.map(({ x, y }, i) => [i, x, y]));
        await page.evaluate((g) => localStorage.setItem('untangle-games', JSON.stringify([g])), { ...good, moves });
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start');
    });

    test('it plays when the browser refuses to store anything', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await open(page);
        await start(page);
        await solve(page);
        await expect(title(page)).toHaveText('Untangled!');
    });

    test('the same net moved on in another tab is followed', async ({ page, context }) => {
        await open(page);
        await start(page, 3);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => { resumeGame(3); moveDot(0, 300, 20); });
        await expect(title(page)).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('another net played in another tab is no matter', async ({ page, context }) => {
        await open(page);
        await start(page, 3);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => { resumeGame(4); moveDot(0, 300, 20); });
        await page.waitForTimeout(150);
        await expect(page.locator('#overlay')).toBeHidden();
        await move(page, 0, 300, 20);
        expect((await saved(page, 'untangle-games')).map((g) => g && g.moves.length).slice(0, 5)).toEqual([null, null, 1, 1, null]);
    });
});

for (const [width, height] of [[320, 568], [568, 320], [390, 664], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
    test(`everything is in view at ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        for (const n of [1, 11, 12]) {
            await start(page, n);
            const { out, size } = await page.evaluate(() => {
                const boxes = [...document.querySelectorAll('.hud, .stat, #board, .dot circle, #net-name, #status, .tools button')].map((el) => [el.id || el.className, el.getBoundingClientRect()]);
                const bad = boxes.filter(([, b]) => b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5).map(([name]) => String(name));
                if (document.documentElement.scrollWidth > innerWidth) bad.push('scrolls sideways');
                return { out: bad, size: document.querySelector('#board').getBoundingClientRect().width };
            });
            expect(out, `net ${n}`).toEqual([]);
            expect(size).toBeGreaterThan(Math.min(width, height) * 0.62);
        }
        await page.keyboard.press('Escape');
        const panel = await page.locator('.panel').boundingBox();
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    });
}
