// A scripted walkthrough for every hillside: one rule per job handed out, in
// order. A rule fires once, for the first walking sheep facing `dir` (right
// unless stated) whose foot cell is (x, y).
module.exports = [
    [],
    [{ job: 'blocker', x: 44, y: 29 }],
    [{ job: 'digger', x: 50, y: 18 }],
    [{ job: 'basher', x: 26, y: 35 }, { job: 'basher', x: 50, y: 35 }],
    [{ job: 'builder', x: 36, y: 43 }],
    [6, 6, 6, 6, 6, 6].map((x) => ({ job: 'floater', x: x + 8, y: 15 })),
    [{ job: 'builder', x: 22, y: 39 }, { job: 'basher', x: 38, y: 39 }],
    [{ job: 'digger', x: 52, y: 29 }],
    [{ job: 'basher', x: 36, y: 39 }, { job: 'builder', x: 54, y: 39 }],
    [{ job: 'digger', x: 24, y: 19 }, { job: 'basher', x: 46, y: 35 }],
    [{ job: 'builder', x: 24, y: 49 }, { job: 'basher', x: 41, y: 41 }, { job: 'builder', x: 53, y: 41 }],
    [
        { job: 'digger', x: 28, y: 19 },
        { job: 'basher', x: 41, y: 35 },
        { job: 'builder', x: 57, y: 35 },
        { job: 'digger', x: 74, y: 35 },
    ],
];
