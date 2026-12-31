/**
 * Climbs a tower the way a careful player would. Ten times a second he looks at
 * the barrels on the board, imagines a few short plans and takes the first step
 * of the best one. He cannot know which ladders a barrel will take, so he
 * reckons with both, nor when the next barrel comes.
 */
function climbTower(page, tower, seed) {
    return page.evaluate(([n, seedValue]) => {
        const DT = 1 / 60;
        const THINK = 6;        // steps between decisions
        const LOOK = 66;        // steps a plan looks ahead
        const PLANS = [];
        const moves = [{ d: 1 }, { d: -1 }, { d: 0 }, { d: 0, c: 1 }, { d: 0, c: -1 }, { d: 1, j: 1 }, { d: -1, j: 1 }, { d: 0, j: 1 }];
        for (const a of moves) for (const b of moves) for (const at of [6, 20]) PLANS.push([a, b, at]);

        const take = (o) => ({ ...o });
        const put = (o, from) => Object.assign(o, from);
        const use = (m) => { movePlayer(m.d); climb(m.c || 0); if (m.j) jump(); };

        /** How far there is still to go, in pixels of running and climbing. */
        function toGo() {
            const from = (floor, x) => {
                if (floor === TOP_FLOOR) return Math.abs(x - GOAL.x);
                return Math.min(...ladders.filter((l) => l.floor === floor)
                    .map((l) => Math.abs(x - l.x) + 150 + from(floor + 1, l.x)));
            };
            if (player.climbing) {
                const l = player.ladder;
                return from(l.floor + 1, l.x) + ((player.y - platforms[l.floor + 1].y) * 150) / 90;
            }
            const floor = platforms.findIndex((p) => player.y > p.y - 60);
            return from(floor, player.x);
        }

        function imagine([a, b, at]) {
            use(a);
            for (let i = 0; i < LOOK; i++) {
                if (i === at) use(b);
                updatePlayer(DT);
                updateBarrels(DT);
                if (barrels.some(hitsPlayer)) return -1e6 + i * 100 - toGo();
                if (atGoal()) return 1e6 - i;
            }
            return -toGo();
        }

        startGame(n - 1);
        setSeed(seedValue);
        let steps = 0;
        let plan = PLANS[0];
        while (state === 'running' && steps < 60 * 180) {
            if (steps % THINK === 0) {
                const me = take(player);
                const real = barrels.map(take);
                const luck = seed;
                // Each barrel twice: one that takes every ladder, one that takes none.
                const seen = real.flatMap((b) => [{ ...b, wantsLadder: true }, { ...b, wantsLadder: false }]);
                let bestValue = -Infinity;
                for (const p of PLANS) {
                    put(player, me);
                    barrels.length = 0;
                    barrels.push(...seen.map(take));
                    const value = imagine(p);
                    if (value > bestValue) { bestValue = value; plan = p; }
                }
                put(player, me);
                barrels.length = 0;
                barrels.push(...real);
                seed = luck;
                use(plan[0]);
            }
            step(DT);
            steps++;
        }
        movePlayer(0);
        climb(0);
        return { done: state === 'cleared' || state === 'won', lives, bonus: Math.round(bonus), seconds: Math.round(steps / 60) };
    }, [tower, seed]);
}

module.exports = { climbTower };
