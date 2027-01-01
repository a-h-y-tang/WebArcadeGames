// Chooses the seed of each level's course, for SEEDS in levels.js. Run it again after any change to
// how courses are laid or how the runner moves:  node GeoDash/tests/find-seeds.js
// For each level it keeps the first course that can be finished, with every coin and from every
// checkpoint, at the slowest hands that any of the seeds tried allows.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

const PACES = [18, 15, 12, 10, 8]; // ticks between choices, the gentlest first
const SEEDS_TRIED = 10;

function choose(level, faultIn) {
    for (const pace of PACES) {
        for (let n = 0; n < SEEDS_TRIED; n++) {
            const seed = (level.index + 1) * 100 + n;
            if (!faultIn(level, { seed, pace })) return { seed, pace };
        }
    }
    throw new Error(`no course found for level ${level.index + 1}`);
}

if (isMainThread) {
    const count = Math.max(1, Math.min(4, os.cpus().length));
    const seeds = [], paces = {};
    let working = count;
    for (let first = 0; first < count; first++) {
        const worker = new Worker(__filename, { workerData: { first, count } });
        worker.on('message', ({ index, seed, pace }) => { seeds[index] = seed; (paces[pace] ??= []).push(index + 1); });
        worker.on('error', (e) => { throw e; });
        worker.on('exit', () => {
            if (--working) return;
            console.log(`const SEEDS = [\n${Array.from({ length: Math.ceil(seeds.length / 15) }, (_, i) => `    ${seeds.slice(i * 15, i * 15 + 15).join(', ')},`).join('\n')}\n];`);
            console.log('Levels by ticks between choices:', JSON.stringify(paces));
        });
    }
} else {
    const { LEVELS, faultIn } = require('./solver');
    for (let i = workerData.first; i < LEVELS.length; i += workerData.count) parentPort.postMessage({ index: i, ...choose(LEVELS[i], faultIn) });
}
