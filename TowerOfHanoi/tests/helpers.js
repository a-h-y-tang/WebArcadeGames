// Shared by the Stone upon Stone tests.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('TowerOfHanoi');

/** Opens the game and collects page errors in page.errors. */
async function open(page) {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(URL);
}

/** Puts values in localStorage before the page loads (once, so reloads keep what the game saved). */
async function seed(page, values) {
    await page.goto(URL);
    await page.evaluate((v) => {
        for (const [k, x] of Object.entries(v)) localStorage.setItem(k, typeof x === 'string' ? x : JSON.stringify(x));
    }, values);
    await page.reload();
}

const startJourney = (page) => page.locator('#btn-start').click();

async function startPractice(page, stones) {
    await page.locator('#btn-practice').click();
    if (stones) await page.locator(`#stones-${stones}`).click();
}

/** Carries stones the shortest way until the building is done. */
const solveIt = (page) => page.evaluate(() => {
    while (state === 'playing') moveStone(...bestMove());
});

/** Clicks the middle of a place on the board. */
async function clickPlace(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => pegs.length);
    await page.mouse.click(box.x + (box.width * (i + 0.5)) / n, box.y + box.height / 2);
}

const get = (page, src) => page.evaluate(src);

module.exports = { URL, open, seed, startJourney, startPractice, solveIt, clickPlace, get };
