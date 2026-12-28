// Two Great Lights: the twelve skies, in order. Verses are from the King James
// Version.
//
//   map    '.' empty, 'S' sun, 'M' moon, '#' a cloud, which nothing can be
//          played on or turned across
//   skill  how the moon plays: see bestMove() in rules.js

const PLAIN_SIX = [
    '......',
    '......',
    '..MS..',
    '..SM..',
    '......',
    '......',
];

const PLAIN_EIGHT = [
    '........',
    '........',
    '........',
    '...MS...',
    '...SM...',
    '........',
    '........',
    '........',
];

const SKIES = [
    {
        name: 'Let There Be Light', ref: 'Genesis 1:3',
        verse: 'And God said, Let there be light: and there was light.',
        tip: 'Trap moons in a line between two of your suns to turn them.',
        map: PLAIN_SIX, skill: { nodes: 0, end: 0, slip: 1 },
    },
    {
        name: 'Two Great Lights', ref: 'Genesis 1:16',
        verse: 'The greater light to rule the day, and the lesser light to rule the night.',
        tip: 'A disc in a corner can never be turned back.',
        map: PLAIN_SIX, skill: { nodes: 0, end: 0, slip: 0.6 },
    },
    {
        name: 'The Bow in the Cloud', ref: 'Genesis 9:13',
        verse: 'I do set my bow in the cloud, and it shall be for a token of a covenant.',
        tip: 'Nothing is played on a cloud, or turned across one.',
        map: [
            '##....##',
            '#......#',
            '........',
            '...MS...',
            '...SM...',
            '........',
            '#......#',
            '##....##',
        ],
        skill: { nodes: 0, end: 0, slip: 0.4 },
    },
    {
        name: 'Tell the Stars', ref: 'Genesis 15:5',
        verse: 'Look now toward heaven, and tell the stars, if thou be able to number them.',
        tip: 'Keep away from the squares beside an empty corner.',
        map: PLAIN_EIGHT, skill: { nodes: 0, end: 0, slip: 0.25 },
    },
    {
        name: 'Sunrise at Penuel', ref: 'Genesis 32:31',
        verse: 'And as he passed over Penuel the sun rose upon him.',
        tip: 'A square closed in by clouds can be as safe as a corner.',
        map: [
            '........',
            '........',
            '..#..#..',
            '...MS...',
            '...SM...',
            '..#..#..',
            '........',
            '........',
        ],
        skill: { nodes: 0, end: 3, slip: 0.1 },
    },
    {
        name: 'Joseph’s Dream', ref: 'Genesis 37:9',
        verse: 'Behold, the sun and the moon and the eleven stars made obeisance to me.',
        tip: 'Turning only a few discs early on leaves you more places to play.',
        map: PLAIN_EIGHT, skill: { nodes: 40, end: 4, slip: 0.15 },
    },
    {
        name: 'The Pillar of Cloud', ref: 'Exodus 13:21',
        verse: 'By day in a pillar of a cloud, and by night in a pillar of fire, to give them light.',
        tip: 'The pillars cut the long lines short.',
        map: [
            '........',
            '.#....#.',
            '.#....#.',
            '...MS...',
            '...SM...',
            '.#....#.',
            '.#....#.',
            '........',
        ],
        skill: { nodes: 80, end: 4, slip: 0.1 },
    },
    {
        name: 'Gibeon and Ajalon', ref: 'Joshua 10:12',
        verse: 'Sun, stand thou still upon Gibeon; and thou, Moon, in the valley of Ajalon.',
        tip: 'There are two beginnings here, and they soon meet.',
        map: [
            '........',
            '.MS.....',
            '.SM.....',
            '........',
            '........',
            '.....MS.',
            '.....SM.',
            '........',
        ],
        skill: { nodes: 120, end: 5, slip: 0.1 },
    },
    {
        name: 'The Heavens Declare', ref: 'Psalm 19:1',
        verse: 'The heavens declare the glory of God; and the firmament sheweth his handywork.',
        tip: 'Clouds fill the corners, so every sheltered edge counts.',
        map: [
            '#......#',
            '........',
            '........',
            '...MS...',
            '...SM...',
            '........',
            '........',
            '#......#',
        ],
        skill: { nodes: 200, end: 5, slip: 0.08 },
    },
    {
        name: 'The Moon and the Stars', ref: 'Psalm 8:3',
        verse: 'The moon and the stars, which thou hast ordained.',
        tip: 'Try to leave the moon with nowhere good to go.',
        map: PLAIN_EIGHT, skill: { nodes: 350, end: 6, slip: 0.06 },
    },
    {
        name: 'Neither by Day nor Night', ref: 'Psalm 121:6',
        verse: 'The sun shall not smite thee by day, nor the moon by night.',
        tip: 'Clouds on the edges make eight more corners.',
        map: [
            '...#....',
            '........',
            '........',
            '...MS..#',
            '#..SM...',
            '........',
            '........',
            '....#...',
        ],
        skill: { nodes: 700, end: 7, slip: 0.04 },
    },
    {
        name: 'No Need of the Sun', ref: 'Revelation 21:23',
        verse: 'And the city had no need of the sun, neither of the moon, to shine in it: for the glory of God did lighten it.',
        tip: 'The last sky, and the moon’s best play.',
        map: PLAIN_EIGHT, skill: { nodes: 1500, end: 8, slip: 0 },
    },
];

/** The first sky on the classic board, counted from 1. */
const CLASSIC_SKY = SKIES.findIndex((sky) => sky.map === PLAIN_EIGHT) + 1;

/** Hints play as well as the last moon does. */
const HINT_SKILL = SKIES[SKIES.length - 1].skill;
