// =========================================================================
// Joyful Noise
//
// A falling-notes rhythm game on four instruments of praise — harp, lyre,
// timbrel and trumpet. The notes of a hymn fall down the four lanes; strike a
// lane as its note crosses the line and that instrument sounds the note, so a
// clean run plays the melody.
//
//     "Make a joyful noise unto the LORD, all ye lands." — Psalm 100:1
//
// One plain script, like the rest of the collection, so the melodies, the chart
// and the live state stay reachable from the Playwright suite as globals. Time
// runs through nowMs(), which the suite can pin with freezeClock() and move on
// with advanceClock(), so a press can be placed an exact number of
// milliseconds from a note without waiting in real time.
// =========================================================================

// ---------------------------------------------------------------- geometry
// Nothing here is a fixed size. fitStage() measures the window and resizes the
// canvas; layOutStage() turns the canvas size into every other size, so the
// board fits a phone held upright, a tablet and a desktop window alike. The
// board is sized in whole CSS pixels, so one canvas pixel is one CSS pixel and
// a tap lands exactly where it looks.
const LANE_COUNT = 4;
const REF_W = 460;              // the board these proportions were drawn for
const BOARD_RATIO = 620 / 460;  // height for a given width
const MIN_W = 280;
const MAX_W = 520;
const MIN_H = 430;
const MAX_H = 680;

let LANE_W = 100;               // width of one lane
let LANES_X = 30;               // left edge of the first lane
let SPAWN_Y = -24;              // where a note enters, just above the canvas
let STRIKE_Y = 500;             // the line the notes must be struck on
let PAD_H = 64;                 // the instrument pads below the line
let scale = 1;                  // board width against REF_W, for type and notes

// ------------------------------------------------------------ timing rules
const LEAD_IN_MS = 2000;        // a count before the first note falls due
const OUTRO_MS = 1200;          // let the last note ring before the end screen
const PERFECT_MS = 50;
const GREAT_MS = 100;
const GOOD_MS = 160;            // the widest window; beyond it the note is lost

const POINTS = { perfect: 100, great: 60, good: 30, miss: 0 };
const WEIGHTS = { perfect: 1, great: 0.85, good: 0.6, miss: 0 };

const LANES = [
    { name: 'Harp', key: 'D', colour: '#6fb4e8', glow: '#bfe2ff' },
    { name: 'Lyre', key: 'F', colour: '#79c98b', glow: '#c8f2d3' },
    { name: 'Timbrel', key: 'J', colour: '#e8b85c', glow: '#ffe3a8' },
    { name: 'Trumpet', key: 'K', colour: '#e08a74', glow: '#ffcbbd' },
];

const SPEEDS = [
    { name: 'Gentle', approach: 2200 },
    { name: 'Steady', approach: 1600 },
    { name: 'Lively', approach: 1100 },
];

// ----------------------------------------------------------------- hymns
// A melody is a list of steps: p is a note name (null for a rest) and b is a
// length in beats. Twelve public-domain tunes, transcribed into the melody
// format, and these are the twelve stages: they run in order of difficulty,
// slowest and plainest first, quickest and busiest last. `short` is the label
// the stage button carries.
const SONGS = [
    {
        name: 'Doxology',
        short: 'Doxology',
        credit: 'Old Hundredth, 1551 — "Praise God, from whom all blessings flow"',
        bpm: 84,
        melody: [
            { p: 'G4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'D4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 },
            { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'G4', b: 3 },
        ],
    },
    {
        name: 'Amazing Grace',
        short: 'Amazing Grace',
        credit: 'New Britain, 1835 — "Amazing grace, how sweet the sound"',
        bpm: 96,
        melody: [
            { p: 'D4', b: 1 },
            { p: 'G4', b: 2 }, { p: 'B4', b: 1 },
            { p: 'G4', b: 1.5 }, { p: 'B4', b: 0.5 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 3 },
            { p: 'D4', b: 1 },
            { p: 'G4', b: 2 }, { p: 'B4', b: 1 },
            { p: 'G4', b: 1.5 }, { p: 'B4', b: 0.5 }, { p: 'A4', b: 1 },
            { p: 'D5', b: 3 },
            { p: 'D5', b: 1 },
            { p: 'D5', b: 2 }, { p: 'B4', b: 1 },
            { p: 'D5', b: 1.5 }, { p: 'B4', b: 0.5 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 3 },
            { p: 'D4', b: 1 },
            { p: 'G4', b: 2 }, { p: 'B4', b: 1 },
            { p: 'G4', b: 1.5 }, { p: 'E4', b: 0.5 }, { p: 'D4', b: 1 },
            { p: 'G4', b: 3 },
        ],
    },
    {
        name: 'Be Thou My Vision',
        short: 'Be Thou My Vision',
        credit: 'Slane, Irish traditional — "Be thou my vision, O Lord of my heart"',
        bpm: 96,
        melody: [
            { p: 'D4', b: 1 }, { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 3 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'D4', b: 1 }, { p: 'E4', b: 2 },
            { p: 'F#4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 3 },
            { p: 'D4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 3 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 2 }, { p: 'D4', b: 4 },
        ],
    },
    {
        name: 'Holy, Holy, Holy',
        short: 'Holy, Holy, Holy',
        credit: 'Nicaea, 1861 — "Holy, holy, holy, Lord God Almighty"',
        bpm: 100,
        melody: [
            { p: 'D4', b: 1 }, { p: 'D4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'F#4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'E4', b: 1 }, { p: 'G4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'F#4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'D4', b: 2 },
            { p: 'D4', b: 1 }, { p: 'D4', b: 1 }, { p: 'A4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'D4', b: 4 },
        ],
    },
    {
        name: 'For the Beauty of the Earth',
        short: 'Beauty of the Earth',
        credit: 'Dix, 1838 — "For the beauty of the earth, for the glory of the skies"',
        bpm: 100,
        melody: [
            { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 1 },
            { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'F#4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 3 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 4 },
        ],
    },
    {
        name: 'Come Thou Fount',
        short: 'Come Thou Fount',
        credit: 'Nettleton, 1813 — "Come, thou Fount of every blessing"',
        bpm: 104,
        melody: [
            { p: 'D4', b: 1 }, { p: 'G4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1.5 }, { p: 'A4', b: 0.5 }, { p: 'B4', b: 1 }, { p: 'D5', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 2 },
            { p: 'D4', b: 1 }, { p: 'G4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1.5 }, { p: 'A4', b: 0.5 }, { p: 'B4', b: 1 }, { p: 'D5', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 },
            { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'G4', b: 3 },
            { p: 'D5', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 },
            { p: 'D5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 4 },
        ],
    },
    {
        name: 'What a Friend We Have in Jesus',
        short: 'What a Friend',
        credit: 'Converse, 1868 — "What a friend we have in Jesus"',
        bpm: 104,
        melody: [
            { p: 'G4', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 }, { p: 'D5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'E4', b: 1 }, { p: 'D4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 }, { p: 'D5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 3 },
            { p: 'B4', b: 1 }, { p: 'D5', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 1 },
            { p: 'D5', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'E4', b: 1 }, { p: 'D4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 }, { p: 'D5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 4 },
        ],
    },
    {
        name: 'Joyful, Joyful',
        short: 'Joyful, Joyful',
        credit: 'Hymn to Joy, Beethoven — "Joyful, joyful, we adore Thee"',
        bpm: 112,
        melody: [
            { p: 'E4', b: 1 }, { p: 'E4', b: 1 }, { p: 'F4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'F4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 1 },
            { p: 'C4', b: 1 }, { p: 'C4', b: 1 }, { p: 'D4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'E4', b: 1.5 }, { p: 'D4', b: 0.5 }, { p: 'D4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'E4', b: 1 }, { p: 'F4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'F4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 1 },
            { p: 'C4', b: 1 }, { p: 'C4', b: 1 }, { p: 'D4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'D4', b: 1.5 }, { p: 'C4', b: 0.5 }, { p: 'C4', b: 2 },
        ],
    },
    {
        name: 'O Worship the King',
        short: 'O Worship the King',
        credit: 'Lyons, 1815 — "O worship the King, all glorious above"',
        bpm: 112,
        melody: [
            { p: 'D4', b: 1 }, { p: 'G4', b: 2 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 1 },
            { p: 'A4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'D5', b: 2 }, { p: 'C5', b: 1 }, { p: 'B4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'A4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'D5', b: 2 }, { p: 'D5', b: 1 }, { p: 'D5', b: 2 },
            { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 },
            { p: 'C5', b: 2 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 2 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'D4', b: 1 }, { p: 'E4', b: 1 }, { p: 'F#4', b: 1 },
            { p: 'G4', b: 3 },
        ],
    },
    {
        name: 'Crown Him with Many Crowns',
        short: 'Crown Him',
        credit: 'Diademata, 1868 — "Crown him with many crowns, the Lamb upon his throne"',
        bpm: 116,
        melody: [
            { p: 'D4', b: 1 }, { p: 'A4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'D4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'F#4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C#5', b: 1 }, { p: 'D5', b: 1 },
            { p: 'C#5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'C#5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 3 },
            { p: 'F#4', b: 1 }, { p: 'A4', b: 1 }, { p: 'D5', b: 1 }, { p: 'C#5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 2 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 }, { p: 'E4', b: 1 },
            { p: 'F#4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'D5', b: 1 }, { p: 'C#5', b: 1 }, { p: 'B4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C#5', b: 1 }, { p: 'D5', b: 4 },
        ],
    },
    {
        name: 'All Creatures of Our God and King',
        short: 'All Creatures',
        credit: 'Lasst uns erfreuen, 1623 — "All creatures of our God and King"',
        bpm: 120,
        melody: [
            { p: 'G4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 1 }, { p: 'D5', b: 1 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'F#4', b: 1 },
            { p: 'G4', b: 2 },
            { p: 'B4', b: 1 }, { p: 'C5', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 2 },
            { p: 'D5', b: 1 }, { p: 'D5', b: 1 }, { p: 'B4', b: 1 }, { p: 'D5', b: 1 },
            { p: 'D5', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 },
            { p: 'A4', b: 1 }, { p: 'G4', b: 3 },
        ],
    },
    {
        name: 'Rejoice, the Lord Is King',
        short: 'Rejoice!',
        credit: "Darwall's 148th, 1770 — \"Rejoice, the Lord is King! Your Lord and King adore\"",
        bpm: 126,
        melody: [
            { p: 'C4', b: 1 }, { p: 'E4', b: 1 }, { p: 'G4', b: 1 }, { p: 'C5', b: 1 },
            { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'G4', b: 1 }, { p: 'A4', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 1 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 2 },
            { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'A4', b: 1 }, { p: 'G4', b: 1 },
            { p: 'F4', b: 1 }, { p: 'E4', b: 1 }, { p: 'D4', b: 2 },
            { p: 'E4', b: 1 }, { p: 'F4', b: 1 }, { p: 'G4', b: 1 }, { p: 'A4', b: 1 },
            { p: 'G4', b: 1 }, { p: 'F4', b: 1 }, { p: 'E4', b: 2 },
            { p: 'G4', b: 0.5 }, { p: 'A4', b: 0.5 }, { p: 'B4', b: 1 }, { p: 'C5', b: 0.5 },
            { p: 'B4', b: 0.5 }, { p: 'A4', b: 1 }, { p: 'G4', b: 2 },
            { p: 'C5', b: 0.5 }, { p: 'B4', b: 0.5 }, { p: 'A4', b: 1 }, { p: 'G4', b: 0.5 },
            { p: 'F4', b: 0.5 }, { p: 'E4', b: 1 }, { p: 'D4', b: 2 },
            { p: 'C4', b: 1 }, { p: 'E4', b: 1 }, { p: 'G4', b: 1 }, { p: 'C5', b: 1 },
            { p: 'D5', b: 1 }, { p: 'C5', b: 1 }, { p: 'B4', b: 1 }, { p: 'C5', b: 3 },
        ],
    },
];

// The bands are set against whole runs: every note caught cleanly is the top
// grade, every note caught a little late still earns "Well played", and only a
// hymn with notes left unstruck falls to the bottom.
const GRADES = [
    { at: 0.95, title: 'A joyful noise!', sub: 'Every note in its place — the whole hymn rang true.' },
    { at: 0.80, title: 'Well played', sub: 'A clear, steady hymn, near enough every note caught.' },
    { at: 0.55, title: 'Keep praising', sub: 'The tune came through. Try it once more for the rest.' },
    { at: 0, title: 'Give it another voice', sub: 'Listen for the beat and strike right on the line.' },
];

// ------------------------------------------------------------------- state
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let songIndex = 0;
let speedIndex = 1;
let chart = [];
let state = newState();
let startClock = 0;       // the clock reading of the hymn's lead-in start
let pausedTotal = 0;      // time spent paused, taken off the song clock
let pauseStart = 0;
let lastJudgement = null; // { text, lane, at } for the flash at the line
// Long ago, so no pad is lit before a finger has touched one.
const LONG_AGO = -1e9;
let padFlash = [LONG_AGO, LONG_AGO, LONG_AGO, LONG_AGO];
let held = [false, false, false, false];
// The best score reached on each stage this sitting. Kept in memory rather
// than in localStorage: a game opened straight off the disk cannot always
// reach storage, and a score board that sometimes vanishes is worse than one
// that plainly resets.
let bests = new Array(SONGS.length).fill(0);

function newState() {
    return {
        score: 0,
        combo: 0,
        bestCombo: 0,
        counts: { perfect: 0, great: 0, good: 0, miss: 0 },
        phase: 'ready',       // ready | playing | paused | finished
    };
}

// ------------------------------------------------------------- the clock
// Unfrozen this is just performance.now(). The suite pins it so that presses
// land an exact distance from a note.
let clockOverride = null;

function nowMs() {
    return clockOverride === null ? performance.now() : clockOverride;
}

function freezeClock(ms) {
    clockOverride = ms;
}

function thawClock() {
    clockOverride = null;
}

function advanceClock(delta) {
    if (clockOverride === null) clockOverride = performance.now();
    clockOverride += delta;
    tick();
}

function advanceClockTo(ms) {
    clockOverride = ms;
    tick();
}

// Milliseconds since the hymn's first beat; negative during the lead-in count.
function songTimeMs() {
    const clock = state.phase === 'paused' ? pauseStart : nowMs();
    return clock - startClock - pausedTotal - LEAD_IN_MS;
}

function approachMs() {
    return SPEEDS[speedIndex].approach;
}

// --------------------------------------------------------- pitch and chart
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 'F#4' -> MIDI number. Returns NaN for anything that is not a note name.
function pitchToMidi(pitch) {
    const match = /^([A-G])(#|b)?(-?\d)$/.exec(String(pitch));
    if (!match) return NaN;
    const [, letter, accidental, octave] = match;
    const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
    return (Number(octave) + 1) * 12 + SEMITONES[letter] + shift;
}

function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

// The melody's range is split into four buckets, lowest quarter on the harp and
// highest on the trumpet, so the tune's shape shows as movement across lanes.
function laneForPitch(pitch, pitches) {
    const sorted = [...new Set(pitches.map(pitchToMidi))].sort((a, b) => a - b);
    const index = sorted.indexOf(pitchToMidi(pitch));
    if (index < 0) return 0;
    return Math.min(LANE_COUNT - 1, Math.floor((index * LANE_COUNT) / sorted.length));
}

// A melody plus a tempo becomes a list of notes { time, lane, pitch, dur }.
function buildChart(song) {
    const beatMs = 60000 / song.bpm;
    const pitches = song.melody.filter((s) => s.p).map((s) => s.p);
    const notes = [];
    let beat = 0;
    for (const step of song.melody) {
        if (step.p) {
            notes.push({
                time: beat * beatMs,
                dur: step.b * beatMs,
                pitch: step.p,
                lane: laneForPitch(step.p, pitches),
                judgement: null,
                hitAt: 0,
            });
        }
        beat += step.b;
    }
    notes.sort((a, b) => a.time - b.time);
    return notes;
}

// The hymn's last note falls due here; OUTRO_MS after it the end screen comes.
function lastNoteMs() {
    return chart.length ? chart[chart.length - 1].time : 0;
}

// How far through the hymn we are, 0 to 1, for the bar along the top.
function songProgress() {
    const end = lastNoteMs();
    if (!end) return 0;
    return Math.max(0, Math.min(1, songTimeMs() / end));
}

// ----------------------------------------------------------------- scoring
function judgementFor(delta) {
    const gap = Math.abs(delta);
    if (gap <= PERFECT_MS) return 'perfect';
    if (gap <= GREAT_MS) return 'great';
    if (gap <= GOOD_MS) return 'good';
    return null;
}

// Weighted over the notes judged so far, so the figure means the same thing
// mid-hymn as it does at the end — where every note has been judged and the
// denominator is the whole chart.
function accuracy() {
    const entries = Object.entries(state.counts);
    const judged = entries.reduce((sum, [, n]) => sum + n, 0);
    if (!judged) return 1;                 // nothing played yet reads as clean
    const scored = entries.reduce((sum, [name, n]) => sum + WEIGHTS[name] * n, 0);
    return scored / judged;
}

function gradeFor(acc) {
    return GRADES.find((g) => acc >= g.at) || GRADES[GRADES.length - 1];
}

function record(note, judgement) {
    note.judgement = judgement;
    note.hitAt = songTimeMs();
    state.counts[judgement] += 1;
    state.score += POINTS[judgement];
    if (judgement === 'miss') {
        state.combo = 0;
    } else {
        state.combo += 1;
        state.bestCombo = Math.max(state.bestCombo, state.combo);
        padFlash[note.lane] = nowMs();
        playNote(note.pitch, judgement);
    }
    lastJudgement = { text: judgement, lane: note.lane, at: nowMs() };
    updateHud();
}

// The first unstruck note in the lane that is inside the widest window. Taking
// them in order matters where two notes fall close together: a press a little
// late belongs to the note it was aimed at, not the one behind it — which would
// leave the first standing to be missed.
function judgeFor(lane, time) {
    for (const note of chart) {
        if (note.lane !== lane || note.judgement) continue;
        if (Math.abs(note.time - time) <= GOOD_MS) return note;
    }
    return null;
}

function pressLane(lane) {
    if (state.phase !== 'playing') return false;
    padFlash[lane] = nowMs();
    held[lane] = true;
    const time = songTimeMs();
    const note = judgeFor(lane, time);
    if (!note) return false;                // an empty lane costs nothing
    record(note, judgementFor(note.time - time));
    return true;
}

function releaseLane(lane) {
    held[lane] = false;
}

// -------------------------------------------------------------- the hymn
function startSong(index) {
    if (index !== undefined) songIndex = index;
    chart = buildChart(SONGS[songIndex]);
    state = newState();
    state.phase = 'playing';
    startClock = nowMs();
    pausedTotal = 0;
    lastJudgement = null;
    padFlash = [LONG_AGO, LONG_AGO, LONG_AGO, LONG_AGO];
    held = [false, false, false, false];
    setStatus('Strike each note as it crosses the line.');
    document.getElementById('btn-play').textContent = 'Play';
    showSongLabels();
    updateHud();
    updateChrome();
    showOverlay(false);
    draw();
}

// The hymn's name on the HUD and the stage button that is lit. Both startSong
// and selectSong can change which stage is loaded, so both go through here.
function showSongLabels() {
    document.getElementById('song-name').textContent = SONGS[songIndex].name;
    document.querySelectorAll('.song-btn').forEach((btn, i) => {
        btn.classList.toggle('active', i === songIndex);
    });
}

function selectSong(index) {
    songIndex = Math.max(0, Math.min(SONGS.length - 1, index));
    chart = buildChart(SONGS[songIndex]);
    state = newState();
    showSongLabels();
    document.getElementById('overlay-title').textContent = SONGS[songIndex].name;
    document.getElementById('overlay-sub').textContent =
        SONGS[songIndex].credit + (bests[songIndex] ? ` · Best so far ${bests[songIndex]}.` : '');
    document.getElementById('btn-play').textContent = 'Play';
    setStatus('Press Play, or Space, to begin the hymn.');
    updateHud();
    updateChrome();
    showOverlay(true);
    draw();
}

function stepSong(delta) {
    selectSong(songIndex + delta);
}

function setSpeed(index) {
    speedIndex = Math.max(0, Math.min(SPEEDS.length - 1, index));
    document.querySelectorAll('.speed-btn').forEach((btn, i) => {
        btn.classList.toggle('active', i === speedIndex);
    });
    draw();
}

function togglePause() {
    if (state.phase === 'playing') {
        pauseStart = nowMs();
        state.phase = 'paused';
        document.getElementById('overlay-title').textContent = 'Paused';
        document.getElementById('overlay-sub').textContent = 'Take up the hymn again when you are ready.';
        document.getElementById('btn-play').textContent = 'Resume';
        showOverlay(true);
    } else if (state.phase === 'paused') {
        pausedTotal += nowMs() - pauseStart;
        state.phase = 'playing';
        document.getElementById('btn-play').textContent = 'Play';
        showOverlay(false);
    }
    updateChrome();
    draw();
}

function finish() {
    state.phase = 'finished';
    const acc = accuracy();
    const grade = gradeFor(acc);
    const beaten = state.score > bests[songIndex];
    bests[songIndex] = Math.max(bests[songIndex], state.score);
    document.getElementById('overlay-title').textContent = grade.title;
    document.getElementById('overlay-sub').textContent =
        `${grade.sub} Score ${state.score}, ${Math.round(acc * 100)}% of ${SONGS[songIndex].name}, ` +
        `longest combo ${state.bestCombo}.` +
        (beaten ? ' A new best for this stage!' : ` Your best here is ${bests[songIndex]}.`);
    document.getElementById('btn-play').textContent = 'Play again';
    setStatus(`${grade.title} — ${state.score} points.`);
    showOverlay(true);
    updateHud();
    updateChrome();
}

// A note left unstruck is lost once the clock passes its widest window.
function sweepMisses(time) {
    for (const note of chart) {
        if (!note.judgement && note.time + GOOD_MS < time) record(note, 'miss');
    }
}

function tick() {
    if (state.phase === 'playing') {
        const time = songTimeMs();
        sweepMisses(time);
        if (time > lastNoteMs() + OUTRO_MS) finish();
    }
    draw();
}

function frame() {
    tick();
    requestAnimationFrame(frame);
}

// ------------------------------------------------------- fitting the screen
// The board has no fixed size. fitStage() measures the window and resizes the
// canvas; layOutStage() turns that size into every other size on the board, so
// the four lanes always fill the width and the pads are always the bottom of
// the board, whatever screen it is on.

function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

/** Height of everything on the page that sits above the board. */
function spaceAboveBoard() {
    const wrapper = document.getElementById('canvas-wrapper');
    const container = document.getElementById('container');
    let total = px(getComputedStyle(document.body).paddingTop);
    for (const el of container.children) {
        if (el === wrapper) break;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        total += el.offsetHeight + px(cs.marginTop) + px(cs.marginBottom);
    }
    return total;
}

/** Every size on the board, derived from the canvas it has to fill. */
function layOutStage() {
    const w = canvas.width;
    const h = canvas.height;
    scale = w / REF_W;
    const margin = Math.round(w * 0.065);
    LANE_W = Math.floor((w - 2 * margin) / LANE_COUNT);
    LANES_X = Math.round((w - LANE_COUNT * LANE_W) / 2);
    // A thumb needs more pad than a mouse pointer does.
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    PAD_H = Math.max(touch ? 72 : 56, Math.min(96, Math.round(h * 0.115)));
    STRIKE_Y = h - PAD_H - Math.round(h * 0.035);
    SPAWN_Y = -Math.round(24 * scale);
}

/**
 * Width the board may take, measured from the column it sits in.
 *
 * Not from `window.innerWidth`: a phone browser widens the layout viewport to
 * let an overflowing page be scrolled sideways, so reading the window would
 * hand back a width the board itself had caused and the board would chase its
 * own overflow. The column is laid out against the screen, so it holds still.
 * The 2 is the wrapper's border, which sits outside the canvas.
 */
function availableWidth() {
    const container = document.getElementById('container');
    const inner = container ? container.clientWidth : 0;
    if (inner > 0) return inner - 2;
    const bodyStyle = getComputedStyle(document.body);
    return window.innerWidth - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - 2;
}

/**
 * Resizes the canvas to the largest board the window can hold.
 *
 * Width leads: the lanes have to be wide enough to aim at, so the board takes
 * as much width as the page allows between MIN_W and MAX_W, and its height
 * follows from the board's shape. The height is then held to what is left
 * below the heading and the HUD, so the strike line stays on screen — but
 * never squeezed below MIN_H, because a board too short to read the fall is
 * worse than a page that scrolls.
 */
function fitStage() {
    const w = Math.round(Math.max(MIN_W, Math.min(MAX_W, availableWidth())));
    const roomBelow = window.innerHeight - spaceAboveBoard() - 16;
    const h = Math.round(Math.max(MIN_H, Math.min(MAX_H, w * BOARD_RATIO, Math.max(MIN_H, roomBelow))));
    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
    }
    // The wrapper takes its size from the canvas, so one canvas pixel is one
    // CSS pixel and a tap lands exactly where it looks.
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    layOutStage();
    draw();
}

// ---------------------------------------------------------------- the view
function laneX(lane) {
    return LANES_X + lane * LANE_W;
}

function laneFromX(x) {
    const lane = Math.floor((x - LANES_X) / LANE_W);
    return lane >= 0 && lane < LANE_COUNT ? lane : -1;
}

function padCentre(lane) {
    return { x: laneX(lane) + LANE_W / 2, y: STRIKE_Y + PAD_H / 2 };
}

// A lane glows while a finger rests on it and for a moment after a strike.
function laneIsLit(lane) {
    return held[lane] || nowMs() - padFlash[lane] < 140;
}

/** A type size for this board: the reference size scaled to the width. */
function fs(size) {
    return Math.max(9, Math.round(size * scale));
}

// Where a note sits right now: on the strike line exactly when it falls due.
function noteY(note) {
    const remaining = note.time - songTimeMs();
    const travel = STRIKE_Y - SPAWN_Y;
    return STRIKE_Y - (remaining / approachMs()) * travel;
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function draw() {
    const w = canvas.width;
    const h = canvas.height;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#141b3a');
    sky.addColorStop(0.6, '#1d2650');
    sky.addColorStop(1, '#2a1f42');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // The lanes, lit a little brighter where a hand is resting.
    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const x = laneX(lane);
        const lit = laneIsLit(lane);
        ctx.fillStyle = lit ? 'rgba(255,255,255,0.10)' : lane % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, 0, LANE_W, STRIKE_Y + PAD_H);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, STRIKE_Y + PAD_H);
        ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(laneX(LANE_COUNT) + 0.5, 0);
    ctx.lineTo(laneX(LANE_COUNT) + 0.5, STRIKE_Y + PAD_H);
    ctx.stroke();

    drawBeatLines();
    drawBackdropText();  // the count and the combo sit behind the falling notes
    drawNotes();
    drawStrikeLine();
    drawPads();
    drawProgress();      // how much of the hymn is left, along the top
    drawFlashText();     // the judgement flash reads over everything
}

// A slim bar along the top, filling as the hymn runs, so a long stage shows
// how much of it is left.
function drawProgress() {
    const left = laneX(0);
    const width = LANE_W * LANE_COUNT;
    const barH = Math.max(3, Math.round(5 * scale));
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(left, 4, width, barH, barH / 2);
    ctx.fill();
    const done = state.phase === 'ready' ? 0 : songProgress();
    if (done > 0) {
        ctx.fillStyle = 'rgba(245,212,122,0.8)';
        roundRect(left, 4, Math.max(barH, width * done), barH, barH / 2);
        ctx.fill();
    }
    ctx.restore();
}

// Faint lines on every beat, brighter on the first beat of each bar, falling at
// the same rate as the notes. They fill the space between a hymn's longer notes
// and give the eye a pulse to play against.
function drawBeatLines() {
    if (!chart.length) return;
    const song = SONGS[songIndex];
    const beatMs = 60000 / song.bpm;
    const time = songTimeMs();
    const first = Math.floor((time - 200) / beatMs);
    const last = Math.ceil((time + approachMs()) / beatMs);
    const left = laneX(0);
    const width = LANE_W * LANE_COUNT;
    ctx.save();
    for (let beat = Math.max(0, first); beat <= last; beat++) {
        const y = noteY({ time: beat * beatMs });
        if (y < 0 || y > STRIKE_Y) continue;
        const bar = beat % 4 === 0;
        ctx.strokeStyle = bar ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
        ctx.lineWidth = bar ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(left, Math.round(y) + 0.5);
        ctx.lineTo(left + width, Math.round(y) + 0.5);
        ctx.stroke();
    }
    ctx.restore();
}

function drawNotes() {
    if (!chart.length) return;
    const travelTop = SPAWN_Y - 40;
    const inset = Math.round(LANE_W * 0.14);
    const height = Math.max(12, Math.round(20 * scale));
    for (const note of chart) {
        if (note.judgement && note.judgement !== 'miss') continue;
        const y = noteY(note);
        if (y < travelTop || y > STRIKE_Y + 30) continue;
        const lane = LANES[note.lane];
        const x = laneX(note.lane) + inset;
        const width = LANE_W - 2 * inset;
        ctx.save();
        if (note.judgement === 'miss') {
            ctx.globalAlpha = 0.25;
        }
        ctx.fillStyle = lane.colour;
        roundRect(x, y - height / 2, width, height, Math.round(height / 3));
        ctx.fill();
        ctx.strokeStyle = lane.glow;
        ctx.lineWidth = 2;
        ctx.stroke();
        // A soft bar across the middle, so the note reads as a struck string.
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + 6, y - 1.5, width - 12, Math.max(2, Math.round(3 * scale)));
        ctx.restore();
    }
}

function drawStrikeLine() {
    const left = laneX(0);
    const right = laneX(LANE_COUNT);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,245,200,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left, STRIKE_Y);
    ctx.lineTo(right, STRIKE_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,245,200,0.25)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(left, STRIKE_Y);
    ctx.lineTo(right, STRIKE_Y);
    ctx.stroke();
    ctx.restore();
}

function drawPads() {
    const gap = Math.max(4, Math.round(8 * scale));
    const top = STRIKE_Y + Math.round(PAD_H * 0.16);
    const height = PAD_H - Math.round(PAD_H * 0.28);
    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const info = LANES[lane];
        const x = laneX(lane) + gap;
        const width = LANE_W - 2 * gap;
        const lit = laneIsLit(lane);
        ctx.save();
        ctx.fillStyle = lit ? info.glow : 'rgba(255,255,255,0.09)';
        roundRect(x, top, width, height, Math.round(10 * scale));
        ctx.fill();
        ctx.strokeStyle = info.colour;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = lit ? '#1b2142' : info.colour;
        ctx.font = `bold ${fs(16)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillText(info.key, x + width / 2, top + height * 0.34);
        ctx.fillStyle = lit ? '#1b2142' : 'rgba(255,255,255,0.7)';
        ctx.font = `${fs(11)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillText(info.name, x + width / 2, top + height * 0.72);
        ctx.restore();
    }
}

// Behind the notes: the lead-in count and the combo watermark.
function drawBackdropText() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // The lead-in count, so the first note is never a surprise.
    if (state.phase === 'playing' || state.phase === 'paused') {
        const time = songTimeMs();
        if (time < 0) {
            const beats = Math.ceil(-time / (LEAD_IN_MS / 4));
            ctx.fillStyle = 'rgba(255,245,200,0.9)';
            ctx.font = `bold ${fs(64)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillText(String(Math.min(4, beats)), canvas.width / 2, STRIKE_Y * 0.4);
            ctx.fillStyle = 'rgba(255,255,255,0.6)';
            ctx.font = `${fs(15)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillText('Ready…', canvas.width / 2, STRIKE_Y * 0.4 + fs(50));
        }
        if (state.combo >= 3) {
            ctx.fillStyle = 'rgba(255,255,255,0.13)';
            ctx.font = `bold ${fs(86)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillText(`${state.combo}`, canvas.width / 2, STRIKE_Y * 0.6);
            ctx.font = `${fs(15)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillText('in a row', canvas.width / 2, STRIKE_Y * 0.6 + fs(48));
        }
    }

    ctx.restore();
}

// Over the notes: the judgement flash and the hymn's name.
function drawFlashText() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // The last judgement, fading just above the line.
    if (lastJudgement) {
        const age = nowMs() - lastJudgement.at;
        if (age < 620) {
            const labels = { perfect: 'Perfect', great: 'Great', good: 'Good', miss: 'Missed' };
            const colours = { perfect: '#fff3b0', great: '#b9f0c4', good: '#cfe3ff', miss: '#f0a79b' };
            ctx.globalAlpha = Math.max(0, 1 - age / 620);
            ctx.fillStyle = colours[lastJudgement.text];
            ctx.font = `bold ${fs(22)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillText(labels[lastJudgement.text], padCentre(lastJudgement.lane).x, STRIKE_Y - fs(56) - age / 24);
            ctx.globalAlpha = 1;
        }
    }

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `${fs(12)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(
        `${songIndex + 1}. ${SONGS[songIndex].name}`,
        canvas.width / 2,
        canvas.height - fs(9)
    );
    ctx.restore();
}

// ------------------------------------------------------------------ chrome
function updateHud() {
    document.getElementById('score').textContent = String(state.score);
    document.getElementById('combo').textContent = String(state.combo);
    document.getElementById('accuracy').textContent = `${Math.round(accuracy() * 100)}%`;
    document.getElementById('stage').textContent = `${songIndex + 1} / ${SONGS.length}`;
}

// The twelve stage buttons, built from the hymn list so the numbering, the
// labels and the best scores can never drift apart from it.
function buildSongButtons() {
    const row = document.getElementById('songs');
    row.textContent = '';
    SONGS.forEach((song, i) => {
        const btn = document.createElement('button');
        btn.className = 'song-btn';
        btn.dataset.song = String(i);
        btn.innerHTML = `<span class="num">${i + 1}</span><span class="song-name">${song.short}</span>`;
        btn.addEventListener('click', () => selectSong(i));
        row.appendChild(btn);
    });
}

/** The page controls that depend on what the game is doing. */
function updateChrome() {
    const pause = document.getElementById('btn-pause');
    const running = state.phase === 'playing' || state.phase === 'paused';
    pause.disabled = !running;
    pause.textContent = state.phase === 'paused' ? 'Resume' : 'Pause';
    document.getElementById('btn-restart').disabled = state.phase === 'ready';
    document.querySelectorAll('.song-btn').forEach((btn, i) => {
        btn.title = bests[i]
            ? `Stage ${i + 1} · ${SONGS[i].name} — best so far ${bests[i]}`
            : `Stage ${i + 1} · ${SONGS[i].name} — not played yet`;
        btn.classList.toggle('played', bests[i] > 0);
    });
}

function setStatus(text) {
    document.getElementById('status').textContent = text;
}

function showOverlay(visible) {
    document.getElementById('overlay').classList.toggle('hidden', !visible);
}

// -------------------------------------------------------------------- sound
// A triangle voice per hit, pitched at that note of the melody, so a clean run
// plays the hymn. Everything is guarded: where audio is unavailable (a headless
// test run) the game plays on in silence.
let audioCtx = null;

function ensureAudio() {
    if (audioCtx) return audioCtx;
    try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
    } catch (err) {
        audioCtx = null;
    }
    return audioCtx;
}

function playNote(pitch, judgement) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
        if (ac.state === 'suspended') ac.resume();
        const midi = pitchToMidi(pitch);
        if (!(midi > 0)) return;
        const now = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = judgement === 'perfect' ? 'triangle' : 'sine';
        osc.frequency.value = midiToFreq(midi);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(judgement === 'good' ? 0.12 : 0.2, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(gain).connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.6);
    } catch (err) {
        /* silence is fine */
    }
}

// ------------------------------------------------------------------- input
const KEY_LANES = {
    d: 0, f: 1, j: 2, k: 3,
    arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3,
};

function playOrReplay() {
    ensureAudio();
    if (state.phase === 'paused') {
        togglePause();
        return;
    }
    document.getElementById('btn-play').textContent = 'Play';
    startSong();
}

document.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();

    if (key in KEY_LANES) {
        event.preventDefault();
        ensureAudio();
        pressLane(KEY_LANES[key]);
        draw();
        return;
    }

    if (key === ' ' || key === 'enter' || key === 'spacebar') {
        event.preventDefault();
        if (state.phase !== 'playing') playOrReplay();
        return;
    }

    if (key === 'p' || key === 'escape') {
        event.preventDefault();
        togglePause();
        return;
    }

    if (key === 'r') {
        ensureAudio();
        startSong();
        return;
    }

    // 1–9 take the first nine stages and 0 the tenth; the brackets (or the
    // comma and full stop beside them) step through all twelve.
    if (/^[0-9]$/.test(key)) {
        const stage = key === '0' ? 10 : Number(key);
        if (stage <= SONGS.length) selectSong(stage - 1);
        return;
    }

    if (key === '[' || key === ',') {
        stepSong(-1);
        return;
    }

    if (key === ']' || key === '.') {
        stepSong(1);
    }
});

document.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key in KEY_LANES) releaseLane(KEY_LANES[key]);
});

function canvasLane(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    return laneFromX(x);
}

// Which lane each finger (or the mouse) put itself down in, so the lane it
// started in is the lane it lets go of — a finger that slides across the pads,
// or lifts off the board altogether, never leaves a lane held down.
const pointerLanes = new Map();

canvas.addEventListener('pointerdown', (event) => {
    ensureAudio();
    // Anywhere on the board starts a hymn that is waiting or finished, so a
    // finger never has to find a small button first.
    if (state.phase === 'ready' || state.phase === 'finished') {
        playOrReplay();
        return;
    }
    const lane = canvasLane(event);
    if (lane < 0) return;
    pointerLanes.set(event.pointerId, lane);
    pressLane(lane);
    draw();
});

function liftPointer(event) {
    const lane = pointerLanes.get(event.pointerId);
    if (lane === undefined) return;
    pointerLanes.delete(event.pointerId);
    releaseLane(lane);
    draw();
}

canvas.addEventListener('pointerup', liftPointer);
canvas.addEventListener('pointercancel', liftPointer);
// A mouse let go of away from the board sends its pointerup to the document.
document.addEventListener('pointerup', liftPointer);
document.addEventListener('pointercancel', liftPointer);

document.getElementById('btn-play').addEventListener('click', playOrReplay);

// The title and end screens sit over the board, so a tap anywhere on one of
// them starts the hymn: a finger never has to find the button.
document.getElementById('overlay').addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;   // the button speaks for itself
    ensureAudio();
    playOrReplay();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', () => {
    ensureAudio();
    startSong();
});
document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => setSpeed(Number(btn.dataset.speed)));
});

// ------------------------------------------------------------------- start
buildSongButtons();
fitStage();
selectSong(0);
setSpeed(1);
window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', () => setTimeout(fitStage, 250));
requestAnimationFrame(frame);
