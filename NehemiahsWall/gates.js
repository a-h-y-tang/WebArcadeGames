// Nehemiah's Wall: the twelve gates. Ten are repaired in Nehemiah 3; the last
// two are passed by the singers when the wall is dedicated (Nehemiah 12:39).
//
// Distances are in cells on the 28 x 22 board.
//   edge    where the high ground begins, give or take one column
//   towers  [col, row] of the top-left corner of each 3 x 3 tower
//   ring    [left, top, right, bottom] of the wall standing at the start, which
//           must go round exactly one tower
//   heaps, pools  [col, row, width, height] of ground that cannot be built on
// tests/gates.spec.js checks every map against these rules, and plays it.
const GATES = [
    {
        name: 'Sheep Gate', ref: 'Nehemiah 3:1', note: 'Eliashib the high priest and his fellow priests built it.',
        edge: 8, towers: [[13, 1], [13, 9], [13, 17]], ring: [10, 6, 18, 14],
    },
    {
        name: 'Fish Gate', ref: 'Nehemiah 3:3', note: 'The sons of Hassenaah laid its beams and set its doors.',
        edge: 8, towers: [[13, 5], [21, 3], [20, 15]], ring: [11, 2, 19, 10],
        pools: [[13, 14, 5, 3]],
    },
    {
        name: 'Old Gate', ref: 'Nehemiah 3:6', note: 'Joiada and Meshullam repaired it.',
        edge: 7, towers: [[12, 12], [13, 3], [21, 11]], ring: [10, 9, 18, 17],
        heaps: [[18, 4, 2, 2], [20, 17, 3, 2], [23, 5, 2, 2]],
    },
    {
        name: 'Valley Gate', ref: 'Nehemiah 3:13', note: 'Hanun and the people of Zanoah repaired it.',
        edge: 10, towers: [[15, 9], [20, 2], [20, 17]], ring: [13, 7, 21, 14],
        heaps: [[14, 3, 3, 1], [15, 17, 2, 2]],
    },
    {
        name: 'Refuse Gate', ref: 'Nehemiah 3:14', note: 'Malchijah the son of Rechab repaired it.',
        edge: 8, towers: [[12, 6], [20, 8], [13, 16]], ring: [10, 3, 17, 11],
        heaps: [[19, 3, 2, 2], [24, 13, 2, 3], [18, 14, 2, 2], [18, 18, 2, 1], [23, 4, 1, 2]],
    },
    {
        name: 'Fountain Gate', ref: 'Nehemiah 3:15', note: 'Shallun repaired it, with the wall of the Pool of Shelah.',
        edge: 8, towers: [[16, 10], [12, 2], [22, 17]], ring: [10, 7, 20, 15],
        pools: [[12, 10, 3, 3], [23, 9, 2, 4]],
    },
    {
        name: 'Water Gate', ref: 'Nehemiah 3:26', note: 'The temple servants of Ophel worked opposite it.',
        edge: 8, towers: [[15, 13], [13, 3], [22, 5]], ring: [12, 10, 20, 18],
        pools: [[17, 6, 3, 3], [22, 12, 3, 4]],
    },
    {
        name: 'Horse Gate', ref: 'Nehemiah 3:28', note: 'Above it the priests repaired, each in front of his own house.',
        edge: 7, towers: [[12, 9], [19, 9], [14, 2], [14, 16]], ring: [9, 6, 17, 14],
        heaps: [[21, 5, 2, 2], [22, 15, 2, 2]],
    },
    {
        name: 'East Gate', ref: 'Nehemiah 3:29', note: 'Shemaiah, its keeper, made repairs.',
        edge: 8, towers: [[17, 8], [10, 3], [10, 15]], ring: [14, 5, 22, 13],
        heaps: [[17, 16, 3, 2], [18, 2, 2, 1]],
    },
    {
        name: 'Muster Gate', ref: 'Nehemiah 3:31', note: 'Malchijah the goldsmith repaired as far as opposite it.',
        edge: 8, towers: [[17, 9], [12, 2], [12, 16], [20, 16]], ring: [10, 8, 22, 13],
        heaps: [[18, 3, 3, 2], [25, 9, 1, 3]],
    },
    {
        name: 'Ephraim Gate', ref: 'Nehemiah 12:39', note: 'The singers passed above it when the wall was dedicated.',
        edge: 8, towers: [[13, 15], [12, 3], [21, 7]], ring: [10, 12, 18, 20],
        heaps: [[16, 8, 2, 2], [22, 14, 2, 2], [18, 3, 1, 1]],
    },
    {
        name: 'Gate of the Guard', ref: 'Nehemiah 12:39', note: 'Here the singers stood still and gave thanks.',
        edge: 8, towers: [[15, 9], [11, 1], [21, 1], [12, 17], [22, 17]], ring: [12, 6, 20, 14],
        heaps: [[17, 17, 2, 2], [17, 2, 2, 2]], pools: [[23, 8, 3, 3]],
    },
];
