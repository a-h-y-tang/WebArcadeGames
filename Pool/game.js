// 8-Ball Pool: the game being played, and the journey it belongs to. What this
// file needs from the page is in ui.js: render(), say(), showScreen(),
// hideOverlay() and pick, the room chosen on the menu.

const POINTS = { win: 100, room: 20, left: 15, ball: 10, foul: -5 };
const CHARGE_RATE = 1.1;   // power gained in a second
const LEAST_CHARGE = 0.12; // less is a stray click, not a shot
const START_POWER = 0.5;
const POWER_STEP = 0.05;
const AIM_STEP = 0.004;    // radians for one press
const TURN_SLOW = 0.06;    // radians a second when a key is first held...
const TURN_GAIN = 0.9;     // ...and how much faster each second after
const TURN_FAST = 1.6;

// Waits in seconds: the computer looks, then turns its cue, then plays; and the
// table can be seen for a while before the result covers it.
const PACE = { look: 0.5, turn: 0.9, result: 1.5 };

let journey = null;    // { room, score, tries, fouls, table, ended }, or null
let duo = false;       // two people are playing each other, outside the journey
let paused = true;     // a menu covers the table
let result = null;     // how the last game ended, for the result screen

const game = {
    world: null,       // the World being played on
    match: null,       // see newMatch()
    state: 'idle',     // 'idle' | 'aiming' | 'rolling' | 'over'
    aim: 0,
    power: START_POWER,
    charging: false,
    setTo: START_POWER, // the power before the charge began, in case it is dropped
    turning: 0,        // -1 or 1 while a turn key is held
    turnedFor: 0,      // and for how long
    plan: null,        // the computer's shot: { angle, power, from, waited }
    winner: null,
    foul: false,       // whether the last shot was one
    note: null,        // what to tell about it: { key, side }
    wait: 0,           // seconds until the result is shown
    spare: 0,          // time not yet played, less than a TICK
};

/** The number of the room on show: once a game is over the journey has moved on, but the table is still the old one. */
const roomNumber = () => (result || journey || { room: pick }).room;
const roomNow = () => (duo ? DUO : ROOMS[roomNumber() - 1]);
const isYours = (side) => duo || side === 0;
const sideName = (side) => (duo ? `Player ${side + 1}` : side === 0 ? 'You' : roomNow().rival);

/** Whether a person is to shoot now. */
const yourTurn = () => game.state === 'aiming' && !paused && isYours(game.match.turn);

// ---------------------------------------------------------------------------
// Aiming
// ---------------------------------------------------------------------------

function setAim(angle) {
    if (yourTurn()) game.aim = angle;
}

function setPower(power) {
    if (yourTurn()) game.power = clamp(Math.round(power * 1000) / 1000, 0.05, 1);
}

/** Starts turning the cue: -1 left, 1 right, 0 to stop. */
function turnCue(way) {
    if (way === game.turning) return;
    game.turning = yourTurn() ? way : 0;
    game.turnedFor = 0;
    setAim(game.aim + game.turning * AIM_STEP);
}

function beginCharge() {
    if (!yourTurn() || game.charging) return;
    Object.assign(game, { charging: true, setTo: game.power, power: 0, note: null });
}

function dropCharge() {
    if (!game.charging) return;
    Object.assign(game, { charging: false, power: game.setTo });
    render();
}

function releaseCharge() {
    if (!game.charging) return;
    if (game.power < LEAST_CHARGE) {
        game.note = { key: 'hold' };
        dropCharge();
    } else {
        shootNow();
    }
}

/** You shoot as the cue now stands. */
function shootNow() {
    if (yourTurn()) shoot(game.aim, game.power);
}

// ---------------------------------------------------------------------------
// Shots
// ---------------------------------------------------------------------------

/** Plays a shot for whoever's turn it is. Returns whether it could be. */
function shoot(angle, power) {
    if (game.state !== 'aiming' || paused || !(power > 0)) return false;
    Object.assign(game, { aim: angle, power, charging: false, turning: 0, plan: null, note: null });
    // Saved as it was struck, so closing the page does not take the shot back.
    keepTable({ angle, power });
    startRolling({ angle, power });
    return true;
}

function startRolling({ angle, power }) {
    game.world.strike(angle, power);
    Object.assign(game, { state: 'rolling', aim: angle, spare: 0 });
    render();
}

/** The balls are at rest. */
function endShot() {
    const { world, match } = game;
    const side = match.turn;
    const wasOpen = !match.groups[0];
    const verdict = judge(match, world, world.shot);
    game.foul = Boolean(verdict.foul);
    if (verdict.winner !== null) {
        finish(verdict.winner);
        return;
    }
    if (!duo && side === 0 && game.foul) journey.fouls++;
    settleTable(world, match, verdict);
    const key = verdict.foul || (verdict.respot ? 'respot' : verdict.again ? (wasOpen ? 'groups' : 'again') : 'missed');
    game.note = { key, side };
    nextTurn();
    say(messageText());
}

/** Whoever's turn it is gets ready to shoot. */
function nextTurn() {
    const { world, match } = game;
    Object.assign(game, { state: 'aiming', power: START_POWER, charging: false, turning: 0, plan: null });
    game.aim = aimAtSomething(world, match);
    keepTable(null);
    render();
}

/** The cue starts pointing at the nearest ball that may be hit. */
function aimAtSomething(world, match) {
    if (!match.broken) return 0;
    const cue = world.balls[0];
    const due = mustHit(match, world, match.turn);
    const far = (b) => Math.hypot(b.x - cue.x, b.y - cue.y);
    const [near] = world.live.filter((b) => isLegal(due, b.kind)).sort((a, b) => far(a) - far(b));
    return near ? Math.atan2(near.y - cue.y, near.x - cue.x) : 0;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/** Lets `dt` seconds go by. */
function advance(dt) {
    if (paused) return;
    if (game.state === 'rolling') roll(dt);
    else if (game.state === 'over') waitForResult(dt);
    else if (game.state === 'aiming') aimFor(dt);
}

function roll(dt) {
    game.spare += dt;
    while (game.spare >= TICK && game.world.moving) {
        game.world.tick();
        game.spare -= TICK;
    }
    if (!game.world.moving) endShot();
}

function aimFor(dt) {
    if (!isYours(game.match.turn)) {
        playRival(dt);
        return;
    }
    if (game.charging) game.power = Math.min(1, game.power + CHARGE_RATE * dt);
    if (game.turning) {
        game.turnedFor += dt;
        game.aim += game.turning * Math.min(TURN_FAST, TURN_SLOW + TURN_GAIN * game.turnedFor) * dt;
    }
}

/** The computer looks at the table, turns its cue and shoots. */
function playRival(dt) {
    if (!game.plan) {
        const { angle, power } = chooseShot(game.world, game.match, roomNow().skill);
        const swing = Math.atan2(Math.sin(angle - game.aim), Math.cos(angle - game.aim)); // the short way round
        game.plan = { angle, power, from: game.aim, swing, waited: 0 };
    }
    const { plan } = game;
    plan.waited += dt;
    const done = clamp((plan.waited - PACE.look) / PACE.turn, 0, 1);
    game.aim = plan.from + plan.swing * done * done * (3 - 2 * done);
    game.power = plan.power * done;
    if (done === 1) shoot(plan.angle, plan.power);
}

function waitForResult(dt) {
    game.wait -= dt;
    if (game.wait <= 0) showScreen('result');
}

// ---------------------------------------------------------------------------
// Games and the journey
// ---------------------------------------------------------------------------

/** Racks up, or takes up a saved table, in the room you are in. */
function startMatch(saved = null) {
    result = null;
    const world = new World(roomNow());
    let match;
    if (saved) {
        world.load(saved.balls);
        match = { groups: saved.groups, turn: saved.turn, broken: saved.broken };
    } else {
        world.rack();
        match = newMatch(duo ? 0 : (journey.room - 1) % 2); // you break in the odd rooms
    }
    Object.assign(game, { world, match, winner: null, foul: false, note: null });
    paused = false;
    hideOverlay();
    nextTurn();
    if (saved && saved.shot) shoot(saved.shot.angle, saved.shot.power);
}

function startDuo() {
    duo = true;
    startMatch(loadDuo());
}

function newJourney(room) {
    journey = { room, score: 0, tries: TRIES, fouls: 0, table: null };
    playRoom();
}

/** Opens the journey's room, taking up its table if it was left in the middle. */
function playRoom() {
    duo = false;
    startMatch(journey.table);
}

/** Saves the table before each shot, with the shot if one is under way. */
function keepTable(shot) {
    const { world, match } = game;
    const table = { balls: world.save(), ...match, shot };
    if (duo) {
        saveDuo(table);
    } else {
        journey.table = table;
        saveJourney(journey);
    }
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish(winner) {
    Object.assign(game, { state: 'over', winner, wait: PACE.result, note: null });
    if (duo) {
        result = { kind: 'duo', winner };
        saveDuo(null);
    } else {
        scoreGame(winner === 0);
    }
    render();
    say(messageText());
}

/** What a finished game does to the journey. */
function scoreGame(won) {
    const { room, fouls } = journey;
    const points = gamePoints(won, room, game.match.groups, game.world, fouls);
    journey.score += points;
    if (!won) journey.tries--;
    result = { kind: won ? 'won' : 'lost', room, points, score: journey.score, tries: journey.tries };

    const finished = won && room === ROOMS.length;
    if (finished || !journey.tries) {
        closeJourney(finished);
    } else {
        journey = { ...journey, room: won ? room + 1 : room, fouls: 0, table: null };
        reach(journey.room);
        saveJourney(journey);
    }
}

/** Points for a game: your balls down, and for a win the room and your rival's balls still up, less your fouls. */
function gamePoints(won, room, groups, world, fouls) {
    const down = groups[0] ? 7 - leftOf(world, groups[0]) : 0;
    const left = groups[1] ? leftOf(world, groups[1]) : 7;
    const prize = won ? POINTS.win + POINTS.room * room + POINTS.left * left : 0;
    return Math.max(0, prize + POINTS.ball * down + POINTS.foul * fouls);
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { room, score, tries } = journey;
    result = { ...result, ended: true, finished, room, score, tries };
    saveJourney({ room, score, tries, fouls: 0, table: null, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    duo = false;
    game.state = 'idle';
    result = { kind: 'left', room: journey.room };
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = addScore(name, result.score, result.room);
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.room);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
