// Shared by the desktop and phone tests. Everything in PLAYER runs in the page.
const PLAYER = () => {
    window.bed = (label) => EASE.find((b) => b.label === label);

    /** Lands an arrow in the middle of a bed, without aiming. */
    window.hit = (...labels) => labels.forEach((label) => {
        const c = label === 'Miss' ? { x: 0, y: 0 } : bedCentre(bed(label));
        throwDart(c.x, c.y);
    });

    /** Shoots at a bed as a player does: waits for the line, presses, twice. */
    window.aimAt = (label) => {
        const c = bedCentre(bed(label));
        const { size } = rules();
        const wind = currentWind();
        const wait = (now, want) => {
            for (let i = 0; i < 20000 && (resting > 0 || Math.abs(now() - want) > 1); i++) step(1);
            press();
        };
        wait(() => aimX, CX + (c.x - CX) * size - wind.x);
        wait(() => aimY, CY + (c.y - CY) * size - wind.y);
    };

    /** Follows the game's own advice until the field is over. */
    window.playField = (shoot = hit) => {
        for (let i = 0; i < 100 && state === 'running'; i++) shoot(adviceFor(rules().stones)[remaining].bed.label);
    };
    window.emptyQuiver = () => {
        for (let i = 0; i < 100 && state === 'running'; i++) hit('Miss');
    };
    window.setCount = (n) => { remaining = n; turnStart = n; };
};

module.exports = { PLAYER };
