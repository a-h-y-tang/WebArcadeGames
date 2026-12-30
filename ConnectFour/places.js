// Four Anchors: the twelve places, following Paul's voyage in Acts 27 (King James
// Version). Each has a verse, a tip, how the game starts there (see makePosition)
// and how well Yellow plays (see bestMove).

const PLACES = [
    {
        name: 'Adramyttium', ref: 'Acts 27:2',
        verse: 'And entering into a ship of Adramyttium, we launched, meaning to sail by the coasts of Asia.',
        tip: 'Choose a column. Your anchor sinks to the lowest free place.',
        skill: { nodes: 8, slip: 0.6 },
    },
    {
        name: 'Sidon', ref: 'Acts 27:3',
        verse: 'And the next day we touched at Sidon.',
        tip: 'The middle column is part of the most lines.',
        skill: { nodes: 8, slip: 0.45 },
    },
    {
        name: 'Under Cyprus', ref: 'Acts 27:4',
        verse: 'And when we had launched from thence, we sailed under Cyprus, because the winds were contrary.',
        tip: 'A rock lies on the sea bed. It is nobody’s, and anchors rest on top of it.',
        rows: ['0003000'], skill: { nodes: 30, slip: 0.36 },
    },
    {
        name: 'Myra', ref: 'Acts 27:5',
        verse: 'And when we had sailed over the sea of Cilicia and Pamphylia, we came to Myra, a city of Lycia.',
        tip: 'Yellow casts first here.',
        turn: YELLOW, skill: { nodes: 60, slip: 0.3 },
    },
    {
        name: 'Over against Cnidus', ref: 'Acts 27:7',
        verse: 'And when we had sailed slowly many days, and scarce were come over against Cnidus, the wind not suffering us, we sailed under Crete, over against Salmone.',
        tip: 'Three in a row with both ends open cannot be stopped.',
        skill: { nodes: 120, slip: 0.24 },
    },
    {
        name: 'The Fair Havens', ref: 'Acts 27:8',
        verse: 'And, hardly passing it, came unto a place which is called The fair havens; nigh whereunto was the city of Lasea.',
        tip: 'Two rocks here. Look at which lines they spoil.',
        rows: ['0300030'], skill: { nodes: 200, slip: 0.2 },
    },
    {
        name: 'Euroclydon', ref: 'Acts 27:14',
        verse: 'But not long after there arose against it a tempestuous wind, called Euroclydon.',
        tip: 'Before you cast, see what your anchor lets Yellow reach on top of it.',
        turn: YELLOW, skill: { nodes: 300, slip: 0.16 },
    },
    {
        name: 'Clauda', ref: 'Acts 27:16',
        verse: 'And running under a certain island which is called Clauda, we had much work to come by the boat.',
        tip: 'Slanting lines are the easiest to miss.',
        rows: ['0030000', '0030000'], skill: { nodes: 500, slip: 0.12 },
    },
    {
        name: 'Good Cheer', ref: 'Acts 27:25',
        verse: 'Wherefore, sirs, be of good cheer: for I believe God, that it shall be even as it was told me.',
        tip: 'One anchor that threatens two lines at once wins the game.',
        skill: { nodes: 900, slip: 0.09 },
    },
    {
        name: 'Fifteen Fathoms', ref: 'Acts 27:28',
        verse: 'And sounded, and found it twenty fathoms: and when they had gone a little further, they sounded again, and found it fifteen fathoms.',
        tip: 'The sea grows shallow at the sides.',
        rows: ['3000003'], turn: YELLOW, skill: { nodes: 1500, slip: 0.06 },
    },
    {
        name: 'Wishing for the Day', ref: 'Acts 27:29',
        verse: 'Then fearing lest we should have fallen upon rocks, they cast four anchors out of the stern, and wished for the day.',
        tip: 'Rocks all about. Yellow seldom slips now.',
        rows: ['0030300'], skill: { nodes: 2500, slip: 0.03 },
    },
    {
        name: 'All Safe to Land', ref: 'Acts 27:44',
        verse: 'And so it came to pass, that they escaped all safe to land.',
        tip: 'The last place. Take the middle and look well ahead.',
        skill: { nodes: 4000, slip: 0 },
    },
];

/** How far the hints look ahead. */
const HINT_SKILL = { nodes: 12000, slip: 0 };
