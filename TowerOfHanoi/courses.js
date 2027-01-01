// Stone upon Stone: the twelve courses, following the rebuilding of the temple
// from the decree of Cyrus to the headstone.
//
// stones  how many, numbered from 1 (smallest)
// places  3 or 4; the last is always the Temple
// road    which places are joined, see ROADS in rules.js
// start   optional: the place of each stone, smallest first. Without it every
//         stone starts in the Quarry.

const COURSES = [
    { name: 'The Decree of Cyrus', ref: 'Ezra 1:3', stones: 3, places: 3, road: 'open',
        verse: 'Let him go up to Jerusalem, which is in Judah, and build the house of the LORD God of Israel.' },
    { name: 'The Altar First', ref: 'Ezra 3:3', stones: 4, places: 3, road: 'open', start: [1, 0, 2, 0],
        verse: 'And they set the altar upon his bases.' },
    { name: 'Cedar from Lebanon', ref: 'Ezra 3:7', stones: 4, places: 3, road: 'open',
        verse: 'To bring cedar trees from Lebanon to the sea of Joppa.' },
    { name: 'The Foundation Laid', ref: 'Ezra 3:10', stones: 5, places: 4, road: 'open',
        verse: 'The builders laid the foundation of the temple of the LORD.' },
    { name: 'A Great Shout', ref: 'Ezra 3:11', stones: 5, places: 3, road: 'open', start: [2, 2, 1, 1, 0],
        verse: 'All the people shouted with a great shout, when they praised the LORD.' },
    { name: 'The Work Hindered', ref: 'Ezra 4:4', stones: 3, places: 3, road: 'next',
        verse: 'The people of the land weakened the hands of the people of Judah, and troubled them in building.' },
    { name: 'Build the House', ref: 'Haggai 1:8', stones: 5, places: 3, road: 'open',
        verse: 'Go up to the mountain, and bring wood, and build the house.' },
    { name: 'Be Strong and Work', ref: 'Haggai 2:4', stones: 6, places: 4, road: 'open',
        verse: 'Be strong, all ye people of the land, saith the LORD, and work: for I am with you.' },
    { name: 'Stone upon Stone', ref: 'Haggai 2:15', stones: 3, places: 3, road: 'round',
        verse: 'From before a stone was laid upon a stone in the temple of the LORD.' },
    { name: 'Great Stones', ref: 'Ezra 5:8', stones: 6, places: 3, road: 'open', start: [1, 2, 1, 2, 1, 0],
        verse: 'The house of the great God, which is builded with great stones, and timber is laid in the walls.' },
    { name: 'The Day of Small Things', ref: 'Zechariah 4:10', stones: 5, places: 4, road: 'next',
        verse: 'For who hath despised the day of small things?' },
    { name: 'The Headstone', ref: 'Zechariah 4:7', stones: 8, places: 4, road: 'open',
        verse: 'He shall bring forth the headstone thereof with shoutings, crying, Grace, grace unto it.' },
];

const PLACE_NAMES = { 3: ['Quarry', 'Yard', 'Temple'], 4: ['Quarry', 'Yard', 'Court', 'Temple'] };
