// Bowling: the twelve lanes, one church social for each month of the year.
//
//   target  the score that opens the next lane
//   ball    half the width of the ball's path through the pins (see rules.js)
//   slope   how far the ball drifts on its way, in pin widths; + is to the right
//   turns   the slope changes side with every frame
//   sway    how far the hand wanders to either side of the aim
//   period  how long one sway takes, in ms
const LANES = [
    { name: 'New Year Social', target: 90, ball: 0.62, slope: 0, sway: 0, period: 0 },
    { name: 'Youth Night', target: 100, ball: 0.62, slope: 0, sway: 0.5, period: 3600 },
    { name: 'Spring Cleaning', target: 110, ball: 0.62, slope: 0.8, sway: 0, period: 0 },
    { name: 'Easter Monday', target: 115, ball: 0.58, slope: 0, sway: 0.9, period: 3400 },
    { name: 'Mothers’ Tea', target: 120, ball: 0.56, slope: -0.8, sway: 0.3, period: 3400 },
    { name: 'Sunday School Picnic', target: 125, ball: 0.54, slope: 0.7, sway: 0.6, period: 3200 },
    { name: 'Missions Evening', target: 130, ball: 0.52, slope: 0, sway: 1.2, period: 3000 },
    { name: 'Choir Outing', target: 135, ball: 0.5, slope: -0.8, sway: 0.6, period: 2900 },
    { name: 'Harvest Home', target: 140, ball: 0.5, slope: 0.7, turns: true, sway: 0.5, period: 2800 },
    { name: 'Bell Ringers’ Night', target: 140, ball: 0.48, slope: 0.5, sway: 1.2, period: 2600 },
    { name: 'Thanksgiving', target: 145, ball: 0.45, slope: -0.7, turns: true, sway: 0.8, period: 2500 },
    { name: 'Carols and Cocoa', target: 150, ball: 0.42, slope: 0.7, turns: true, sway: 1, period: 2400 },
];

const HANDICAP_STEP = 10;

/** The points a lane adds to a finished game, as leagues do to make a game fair. */
function handicap(n) {
    return (n - 1) * HANDICAP_STEP;
}
