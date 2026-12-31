// Dew of Hermon: the twelve places, from north to south.
//   goal    how many drops to gather there
//   fall    seconds for the pair to fall one row
//   ground  dry ground at the start: bottom-aligned rows, # for each patch
//   sky     colours of the picture behind the board: top, bottom, hills
// The verses are from the King James Version, some of them in part.

const PLACES = [
    {
        name: 'Mount Hermon', goal: 24, fall: 0.65, ground: [], sky: ['#0b1533', '#2b3f73', '#17244a'],
        verse: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!', ref: 'Psalm 133:1',
    },
    {
        name: 'Dan', goal: 28, fall: 0.6, ground: [], sky: ['#0a1a2e', '#24506a', '#123044'],
        verse: 'And they called the name of the city Dan, after the name of Dan their father.', ref: 'Judges 18:29',
    },
    {
        name: 'Hazor', goal: 32, fall: 0.55, ground: [], sky: ['#1a1433', '#54407a', '#2b2150'],
        verse: 'For Hazor beforetime was the head of all those kingdoms.', ref: 'Joshua 11:10',
    },
    {
        name: 'The Lake of Gennesaret', goal: 34, fall: 0.51, ground: ['#....#'], sky: ['#071c2e', '#1d5a78', '#0c3349'],
        verse: 'As the people pressed upon him to hear the word of God, he stood by the lake of Gennesaret.', ref: 'Luke 5:1',
    },
    {
        name: 'Mount Tabor', goal: 36, fall: 0.47, ground: ['##..##'], sky: ['#0b1d24', '#2c5f5c', '#143838'],
        verse: 'Tabor and Hermon shall rejoice in thy name.', ref: 'Psalm 89:12',
    },
    {
        name: 'Ophrah', goal: 38, fall: 0.43, ground: ['#....#', '#....#'], sky: ['#1d1730', '#6a4a6b', '#35264a'],
        verse: 'He rose up early on the morrow, and thrust the fleece together, and wringed the dew out of the fleece, a bowl full of water.', ref: 'Judges 6:38',
    },
    {
        name: 'Jezreel', goal: 40, fall: 0.4, ground: ['##.###'], sky: ['#0f1c1c', '#4a6a3c', '#243c26'],
        verse: 'And the earth shall hear the corn, and the wine, and the oil; and they shall hear Jezreel.', ref: 'Hosea 2:22',
    },
    {
        name: 'Mount Gilboa', goal: 40, fall: 0.37, ground: ['#....#', '##..##', '######'], sky: ['#211614', '#7a4c34', '#40271d'],
        verse: 'Ye mountains of Gilboa, let there be no dew, neither let there be rain, upon you.', ref: '2 Samuel 1:21',
    },
    {
        name: 'Shechem', goal: 42, fall: 0.34, ground: ['.#..#.', '##..##'], sky: ['#101a2c', '#3f5f55', '#1d3836'],
        verse: 'Blessed of the LORD be his land, for the precious things of heaven, for the dew.', ref: 'Deuteronomy 33:13',
    },
    {
        name: 'Shiloh', goal: 44, fall: 0.31, ground: ['##....', '##....', '######'], sky: ['#1b1430', '#6b4560', '#34233f'],
        verse: 'And the LORD appeared again in Shiloh.', ref: '1 Samuel 3:21',
    },
    {
        name: 'Beth-el', goal: 46, fall: 0.28, ground: ['#...##', '#...##', '##.###'], sky: ['#090e2a', '#3a3f86', '#1b1f52'],
        verse: 'This is none other but the house of God, and this is the gate of heaven.', ref: 'Genesis 28:17',
    },
    {
        name: 'Mount Zion', goal: 48, fall: 0.25, ground: ['##..##', '##..##', '######'], sky: ['#23173a', '#b0705a', '#5a3550'],
        verse: 'For there the LORD commanded the blessing, even life for evermore.', ref: 'Psalm 133:3',
    },
];
