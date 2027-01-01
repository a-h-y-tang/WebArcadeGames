// Count the Cost: the twelve storeys of the tower, from the ground up.
// `courses` is how many blocks finish the storey; `speed` is how fast its first
// block slides, in units a second. Verses are from the King James Version.

const STOREYS = [
    { name: 'The Foundation', courses: 4, speed: 110, verse: 'Digged deep, and laid the foundation on a rock.', ref: 'Luke 6:48' },
    { name: 'The Door', courses: 4, speed: 130, verse: 'I had rather be a doorkeeper in the house of my God.', ref: 'Psalm 84:10' },
    { name: 'The Storeroom', courses: 5, speed: 150, verse: 'So shall thy barns be filled with plenty.', ref: 'Proverbs 3:10' },
    { name: 'The Winding Stair', courses: 5, speed: 170, verse: 'They went up with winding stairs into the middle chamber.', ref: '1 Kings 6:8' },
    { name: 'The Little Chamber', courses: 5, speed: 190, verse: 'Let us make a little chamber, I pray thee, on the wall.', ref: '2 Kings 4:10' },
    { name: 'The Open Window', courses: 6, speed: 210, verse: 'His windows being open in his chamber toward Jerusalem.', ref: 'Daniel 6:10' },
    { name: 'The Candlestick', courses: 6, speed: 230, verse: 'It giveth light unto all that are in the house.', ref: 'Matthew 5:15' },
    { name: 'The Upper Room', courses: 6, speed: 250, verse: 'A large upper room furnished and prepared.', ref: 'Mark 14:15' },
    { name: 'The Shelter', courses: 6, speed: 270, verse: 'Thou hast been a shelter for me, and a strong tower from the enemy.', ref: 'Psalm 61:3' },
    { name: 'The Watchmen’s Post', courses: 7, speed: 295, verse: 'I have set watchmen upon thy walls, O Jerusalem.', ref: 'Isaiah 62:6' },
    { name: 'The Battlement', courses: 7, speed: 320, verse: 'Thou shalt make a battlement for thy roof.', ref: 'Deuteronomy 22:8' },
    { name: 'The Watchtower', courses: 8, speed: 340, verse: 'I will stand upon my watch, and set me upon the tower.', ref: 'Habakkuk 2:1' },
];

const COURSES = STOREYS.reduce((n, s) => n + s.courses, 0);

/** How many courses lie below a storey (from 0). */
const coursesBelow = (stage) => STOREYS.slice(0, stage).reduce((n, s) => n + s.courses, 0);
