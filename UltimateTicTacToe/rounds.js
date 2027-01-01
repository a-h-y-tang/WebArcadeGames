// Ultimate Tic-Tac-Toe: the twelve rounds. Each has a proverb on thinking ahead
// (King James Version), a tip, how the round starts (see makePosition) and how
// well O plays in it (see bestMove).

const ROUNDS = [
    {
        name: 'First Steps', ref: 'Proverbs 16:9',
        verse: 'A man’s heart deviseth his way: but the LORD directeth his steps.',
        tip: 'Play any cell. It sends O to the matching board.',
        skill: { nodes: 20, slip: 0.55 },
    },
    {
        name: 'Look Well', ref: 'Proverbs 14:15',
        verse: 'The simple believeth every word: but the prudent man looketh well to his going.',
        tip: 'Before you play, look at the board you are sending O to.',
        skill: { nodes: 20, slip: 0.4 },
    },
    {
        name: 'The Ant', ref: 'Proverbs 6:6',
        verse: 'Go to the ant, thou sluggard; consider her ways, and be wise.',
        tip: 'The striped board is closed. Send O there and it may play anywhere.',
        closed: [1], skill: { nodes: 40, slip: 0.35 },
    },
    {
        name: 'Ponder the Path', ref: 'Proverbs 4:26',
        verse: 'Ponder the path of thy feet, and let all thy ways be established.',
        tip: 'O starts this one.',
        first: O, skill: { nodes: 60, slip: 0.3 },
    },
    {
        name: 'A House Builded', ref: 'Proverbs 24:3',
        verse: 'Through wisdom is an house builded; and by understanding it is established.',
        tip: 'This one is already begun: look over the marks first.',
        marks: { 0: '000010000', 4: '100000002', 8: '000020000' }, skill: { nodes: 80, slip: 0.24 },
    },
    {
        name: 'Not in Haste', ref: 'Proverbs 21:5',
        verse: 'The thoughts of the diligent tend only to plenteousness; but of every one that is hasty only to want.',
        tip: 'The centre board is in four of the eight lines.',
        skill: { nodes: 120, slip: 0.18 },
    },
    {
        name: 'Foresee', ref: 'Proverbs 22:3',
        verse: 'A prudent man foreseeth the evil, and hideth himself: but the simple pass on, and are punished.',
        tip: 'With the bottom middle board closed, look to the other six lines.',
        closed: [7], skill: { nodes: 200, slip: 0.15 },
    },
    {
        name: 'Many Counsellors', ref: 'Proverbs 15:22',
        verse: 'Without counsel purposes are disappointed: but in the multitude of counsellors they are established.',
        tip: 'O starts. Two threats at once cannot both be stopped.',
        first: O, skill: { nodes: 250, slip: 0.12 },
    },
    {
        name: 'Iron Sharpeneth Iron', ref: 'Proverbs 27:17',
        verse: 'Iron sharpeneth iron; so a man sharpeneth the countenance of his friend.',
        tip: 'Already begun again, and O sees further now.',
        marks: { 0: '000010000', 2: '000020000', 4: '102000000' }, skill: { nodes: 400, slip: 0.1 },
    },
    {
        name: 'Slow to Anger', ref: 'Proverbs 16:32',
        verse: 'He that is slow to anger is better than the mighty; and he that ruleth his spirit than he that taketh a city.',
        tip: 'Giving up one board to win a better one is often wise.',
        skill: { nodes: 700, slip: 0.06 },
    },
    {
        name: 'Riseth Up Again', ref: 'Proverbs 24:16',
        verse: 'For a just man falleth seven times, and riseth up again.',
        tip: 'O starts, and the middle column is already contested.',
        marks: { 1: '000020000', 4: '010000020', 7: '000010000' }, first: O, skill: { nodes: 1200, slip: 0.04 },
    },
    {
        name: 'The LORD Giveth Wisdom', ref: 'Proverbs 2:6',
        verse: 'For the LORD giveth wisdom: out of his mouth cometh knowledge and understanding.',
        tip: 'The last round. O seldom makes a mistake now.',
        skill: { nodes: 2500, slip: 0 },
    },
];

/** How far the hints look ahead. */
const HINT_SKILL = { nodes: 4000, slip: 0 };
