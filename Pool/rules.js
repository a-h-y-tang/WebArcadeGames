// 8-Ball Pool: the rules. Never touches the page.

/** The state of a game beyond the balls: each side's group, whose turn it is, and whether the break is done. */
const newMatch = (turn = 0) => ({ groups: [null, null], turn, broken: false });

const leftOf = (world, group) => world.balls.filter((b) => b.kind === group && !b.potted).length;

/** Which kind of ball a side must hit first, or null while the table is open (then any but the 8). */
function mustHit({ groups }, world, side) {
    const group = groups[side];
    return group && !leftOf(world, group) ? 'eight' : group;
}

const isLegal = (target, kind) => (target ? kind === target : kind !== 'eight' && kind !== 'cue');

/**
 * Judges a shot once the balls are at rest:
 * { foul, winner, groups, again, respot }. `foul` is '', 'cue', 'none' or 'wrong',
 * and `respot` says that the 8 goes back on the table.
 */
function judge(match, world, shot) {
    const { turn, broken } = match;
    const kinds = shot.potted.map(kindOf);
    let { groups } = match;
    const group = groups[turn];
    // What was due is judged by the table as it was before the shot.
    const due = group && !leftOf(world, group) && !kinds.includes(group) ? 'eight' : group;

    let foul = '';
    if (shot.potted.includes(0)) foul = 'cue';
    else if (shot.first === null) foul = 'none';
    else if (!isLegal(due, kindOf(shot.first))) foul = 'wrong';

    const eight = shot.potted.includes(8);
    if (eight && broken) {
        const won = !foul && group && !leftOf(world, group);
        return { foul, winner: won ? turn : 1 - turn, groups, again: false, respot: false };
    }
    const first = kinds.find((k) => k === 'solid' || k === 'stripe');
    if (!group && !foul && first) {
        const other = first === 'solid' ? 'stripe' : 'solid';
        groups = turn === 0 ? [first, other] : [other, first];
    }
    const again = !foul && Boolean(groups[turn]) && kinds.includes(groups[turn]);
    return { foul, winner: null, groups, again, respot: eight };
}

/** Makes the table and the match ready for the next shot, after one that did not end the game. */
function settleTable(world, match, { foul, groups, again, respot }) {
    if (foul === 'cue') world.spot(0, HEAD);
    if (respot) world.spot(8, APEX);
    Object.assign(match, { groups, broken: true, turn: again ? match.turn : 1 - match.turn });
}
