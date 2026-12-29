// Abram's Watch: the field, the birds and the twelve hours.

const WIDTH = 480;
const HEIGHT = 600;

// What a bird is worth when driven off (double in a swoop), and how many
// pebbles it takes.
const KINDS = {
    raven: { letter: 'r', w: 30, h: 20, points: 10, hits: 1 },
    kite: { letter: 'k', w: 34, h: 20, points: 20, hits: 1 },
    falcon: { letter: 'f', w: 28, h: 20, points: 30, hits: 1 },
    vulture: { letter: 'v', w: 42, h: 26, points: 50, hits: 2 },
};

/*
 * Each hour:
 *   flock      rows of birds by letter, '.' for a gap, up to 8 across
 *   second     the flock that comes when the first is gone
 *   swoopGap   ms between swoops        group  birds in each swoop
 *   twigGap    ms between twigs         speed  how fast swoops are flown
 *   sway       px the flock drifts to each side
 *   wheel      the flock also widens and circles
 *   wind       how hard the wind blows, in px per ms; it turns about
 * Verses are from the King James Version, some shortened.
 */
const HOURS = [
    {
        name: 'Sunrise', tip: 'Keep the birds from the offering',
        flock: ['..rrrr..', '.rrrrrr.', 'rrrrrrrr'],
        second: ['.rr..rr.', 'rrr..rrr'],
        swoopGap: 2700, group: 1, twigGap: 2300, speed: 0.75, sway: 18,
        ref: 'Genesis 12:1', verse: 'Get thee out of thy country… unto a land that I will shew thee.',
    },
    {
        name: 'Long Shadows', tip: 'Kites sweep wide',
        flock: ['.kk..kk.', 'rrrrrrrr', '.rrrrrr.'],
        second: ['..kkkk..', 'rr.rr.rr'],
        swoopGap: 2300, group: 1, twigGap: 1900, speed: 0.8, sway: 20,
        ref: 'Genesis 12:2', verse: 'I will bless thee, and make thy name great; and thou shalt be a blessing.',
    },
    {
        name: 'The Morning Breeze', tip: 'The flock drifts farther',
        flock: ['k.k..k.k', 'kkrrrrkk', 'r.rrrr.r', '..rrrr..'],
        second: ['kk....kk', '.rrkkrr.', 'r......r'],
        swoopGap: 2200, group: 1, twigGap: 1800, speed: 0.85, sway: 38,
        ref: 'Genesis 12:7', verse: 'Unto thy seed will I give this land: and there builded he an altar unto the LORD.',
    },
    {
        name: 'Falcons Overhead', tip: 'A falcon hangs still, then drops at you',
        flock: ['..ffff..', '.kkkkkk.', 'rrrrrrrr'],
        second: ['.f.ff.f.', 'kk.rr.kk'],
        swoopGap: 1900, group: 1, twigGap: 1600, speed: 0.9, sway: 22,
        ref: 'Genesis 13:8', verse: 'Let there be no strife, I pray thee, between me and thee… for we be brethren.',
    },
    {
        name: 'Two by Two', tip: 'They come in pairs',
        flock: ['ff....ff', 'kk.rr.kk', 'rr.kk.rr', 'rr....rr'],
        second: ['.kk..kk.', 'ff.rr.ff', '..rrrr..'],
        swoopGap: 2800, group: 2, twigGap: 1600, speed: 0.9, sway: 26,
        ref: 'Genesis 13:17', verse: 'Arise, walk through the land in the length of it and in the breadth of it; for I will give it unto thee.',
    },
    {
        name: 'The Heat of the Day', tip: 'A vulture takes two pebbles',
        flock: ['.v.vv.v.', 'kkrkkrkk', '.rrrrrr.'],
        second: ['..vvvv..', 'k.rkkr.k'],
        swoopGap: 1700, group: 1, twigGap: 1350, speed: 0.95, sway: 22,
        ref: 'Genesis 13:18', verse: 'Abram… came and dwelt in the plain of Mamre, which is in Hebron, and built there an altar unto the LORD.',
    },
    {
        name: 'The Hot Wind', tip: 'The wind carries your pebbles',
        flock: ['.ff..ff.', 'k.kkkk.k', 'rrr..rrr', 'r.r..r.r'],
        second: ['f..ff..f', '.kk..kk.', 'r.rrrr.r'],
        swoopGap: 1950, group: 1, twigGap: 1550, speed: 0.95, sway: 24, wind: 0.07,
        ref: 'Genesis 14:20', verse: 'Blessed be the most high God, which hath delivered thine enemies into thy hand.',
    },
    {
        name: 'The Wheeling Flock', tip: 'The flock turns in the air',
        flock: ['...vv...', '.ffkkff.', 'kkrrrrkk', '..rrrr..'],
        second: ['.f.vv.f.', 'kk.ff.kk', '.rr..rr.'],
        swoopGap: 1750, group: 1, twigGap: 1400, speed: 1, sway: 30, wheel: true,
        ref: 'Genesis 15:1', verse: 'Fear not, Abram: I am thy shield, and thy exceeding great reward.',
    },
    {
        name: 'Three Together', tip: 'They come in threes',
        flock: ['.v....v.', 'fff..fff', 'kkk..kkk', 'rrr..rrr'],
        second: ['fff..kkk', '.v.rr.v.', 'kkk..fff'],
        swoopGap: 3200, group: 3, twigGap: 1500, speed: 0.95, sway: 24,
        ref: 'Genesis 15:5', verse: 'Look now toward heaven, and tell the stars, if thou be able to number them… So shall thy seed be.',
    },
    {
        name: 'The Long Afternoon', tip: 'The largest flock of the day',
        flock: ['..v..v..', 'kfkffkfk', 'rkrkkrkr', 'rrrrrrrr', '..rrrr..'],
        second: ['v..ff..v', '.kkkkkk.', 'f.rrrr.f'],
        swoopGap: 1800, group: 1, twigGap: 1450, speed: 1, sway: 26,
        ref: 'Genesis 15:6', verse: 'And he believed in the LORD; and he counted it to him for righteousness.',
    },
    {
        name: 'The Evening Wind', tip: 'A stronger wind, and falcons in pairs',
        flock: ['f.f..f.f', 'ffk..kff', 'kkkkkkkk', '.rr..rr.'],
        second: ['..ffff..', 'kk.ff.kk', '.rrkkrr.'],
        swoopGap: 2800, group: 2, twigGap: 1550, speed: 1, sway: 30, wind: 0.11,
        ref: 'Genesis 15:11', verse: 'And when the fowls came down… Abram drove them away.',
    },
    {
        name: 'The Sun Goes Down', tip: 'Every bird comes. Hold on till dark',
        flock: ['.vv..vv.', 'ffkffkff', 'kkrkkrkk', '.rrrrrr.'],
        second: ['v..vv..v', '.ffffff.', 'kkk..kkk'],
        swoopGap: 2800, group: 2, twigGap: 1500, speed: 1, sway: 28, wheel: true, wind: 0.05,
        ref: 'Genesis 15:17-18', verse: 'When the sun went down, and it was dark, behold a smoking furnace, and a burning lamp that passed between those pieces. In the same day the LORD made a covenant with Abram.',
    },
];
