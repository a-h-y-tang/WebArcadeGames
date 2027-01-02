// Abundance of Rain: the twelve places on the way from Carmel to Jezreel.
//
//   points         how long the road through it is, in points. The last has no end
//   ground, road   colours
//   river          the Kishon runs along the right of the road
//   sides          what stands beside the road: see SCENERY in draw.js

const SCORE_UNIT = 12; // units of road for a point

const PLACES = [
    {
        name: 'The Top of Carmel', ref: '1 Kings 18:42', points: 300,
        verse: 'And Elijah went up to the top of Carmel',
        ground: '#a9a468', road: '#e5d3a6', sides: ['rock', 'bush', 'rock', 'tree'],
    },
    {
        name: 'The Wood of Carmel', ref: 'Micah 7:14', points: 335,
        verse: 'the flock of thine heritage, which dwell solitarily in the wood, in the midst of Carmel',
        ground: '#6f8f4b', road: '#dcc899', sides: ['tree', 'tree', 'sheep', 'tree'],
    },
    {
        name: 'Jokneam', ref: 'Joshua 21:34', points: 370,
        verse: 'out of the tribe of Zebulun, Jokneam with her suburbs',
        ground: '#98a05a', road: '#e6d5ac', sides: ['house', 'olive', 'house', 'well'],
    },
    {
        name: 'The River Kishon', ref: 'Judges 5:21', points: 405,
        verse: 'that ancient river, the river Kishon',
        ground: '#7f9d52', road: '#e0cd9f', river: true, sides: ['reeds', 'bush', 'rock', 'reeds'],
    },
    {
        name: 'Sarid', ref: 'Joshua 19:12', points: 440,
        verse: 'And turned from Sarid eastward toward the sunrising',
        ground: '#a8a35a', road: '#ead8ad', sides: ['olive', 'house', 'field', 'olive'],
    },
    {
        name: 'Megiddo', ref: '1 Kings 9:15', points: 475,
        verse: 'for to build the house of the LORD, and his own house, and Millo, and the wall of Jerusalem, and Hazor, and Megiddo, and Gezer.',
        ground: '#b3a36a', road: '#e9dcbd', sides: ['tower', 'house', 'tower', 'palm'],
    },
    {
        name: 'Taanach', ref: '1 Kings 4:12', points: 510,
        verse: 'to him pertained Taanach and Megiddo, and all Beth-shean',
        ground: '#a59a5c', road: '#e2cfa2', sides: ['field', 'house', 'field', 'palm'],
    },
    {
        name: 'The Pleasant Land', ref: 'Genesis 49:15', points: 545,
        verse: 'And he saw that rest was good, and the land that it was pleasant',
        ground: '#7da24f', road: '#e3d0a0', sides: ['field', 'flowers', 'sheep', 'field'],
    },
    {
        name: 'Chesulloth', ref: 'Joshua 19:18', points: 580,
        verse: 'And their border was toward Jezreel, and Chesulloth, and Shunem',
        ground: '#8b9a52', road: '#dfcb9b', sides: ['vine', 'house', 'vine', 'rock'],
    },
    {
        name: 'Shunem', ref: '2 Kings 4:8', points: 615,
        verse: 'as oft as he passed by, he turned in thither to eat bread.',
        ground: '#96a057', road: '#e4d1a3', sides: ['house', 'field', 'olive', 'well'],
    },
    {
        name: 'The Fountain', ref: '1 Samuel 29:1', points: 650,
        verse: 'and the Israelites pitched by a fountain which is in Jezreel.',
        ground: '#749a52', road: '#dcc897', sides: ['pool', 'palm', 'tent', 'flowers'],
    },
    {
        name: 'Jezreel', ref: '1 Kings 18:46', points: Infinity,
        verse: 'And the hand of the LORD was on Elijah; and he girded up his loins, and ran before Ahab to the entrance of Jezreel.',
        ground: '#98955a', road: '#e6d6b0', sides: ['tower', 'house', 'vine', 'house'],
    },
];

// `dist` is the same length in units of road, and `at` where the place begins.
PLACES.reduce((at, p) => {
    p.at = at;
    p.dist = p.points * SCORE_UNIT;
    return at + p.dist;
}, 0);

/** The number, from 1, of the place this far along the road from Carmel. */
const placeAt = (road) => PLACES.findLastIndex((p) => road >= p.at) + 1 || 1;
