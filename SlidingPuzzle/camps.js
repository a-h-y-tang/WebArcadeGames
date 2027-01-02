// Pitch the Camp: the tents, and twelve of the camps listed in Numbers 33. The verses
// are from the King James Version.

// Tents 1 to 12 are the tribes, in the order they marched (Numbers 10:14-27).
// 13 to 16 are the families who camped close about the tabernacle (Numbers 3).
const TENTS = [
    'Judah', 'Issachar', 'Zebulun', 'Reuben', 'Simeon', 'Gad',
    'Ephraim', 'Manasseh', 'Benjamin', 'Dan', 'Asher', 'Naphtali',
    'Aaron', 'Gershon', 'Kohath', 'Merari',
];

/**
 * A plan shows where every tent belongs, a row at a time. A number is a tent's
 * place, `.` is left empty, `T` is the tabernacle and `#` is rock; neither of the
 * last two ever moves. `mix` is how many slides stir the camp up before play.
 */
const plan = (...rows) => rows.map((row) => row.trim().split(/\s+/));

const FULL = 300; // enough to leave nothing of the plan

const CAMPS = [
    {
        name: 'Sinai',
        verse: 'As they encamp, so shall they set forward, every man in his place by their standards.',
        ref: 'Numbers 2:17',
        mix: 5,
        plan: plan('1 2 3 4', '5 T 6 7', '8 . . .'),
    },
    {
        name: 'Kibroth-hattaavah',
        verse: 'And they removed from the desert of Sinai, and pitched at Kibrothhattaavah.',
        ref: 'Numbers 33:16',
        mix: 12,
        plan: plan('T 1 2', '3 4 5', '6 . .'),
    },
    {
        name: 'Hazeroth',
        verse: 'And the people journeyed from Kibrothhattaavah unto Hazeroth; and abode at Hazeroth.',
        ref: 'Numbers 11:35',
        mix: FULL,
        plan: plan('1 2 3 4', '5 6 7 8', 'T 9 . .'),
    },
    {
        name: 'Rithmah',
        verse: 'And they departed from Hazeroth, and pitched in Rithmah.',
        ref: 'Numbers 33:18',
        mix: FULL,
        plan: plan('1 2 3 4 5', '6 7 T 8 9', '10 . . . .'),
    },
    {
        name: 'Libnah',
        verse: 'As long as the cloud abode upon the tabernacle they rested in their tents.',
        ref: 'Numbers 9:18',
        mix: FULL,
        plan: plan('1 2 3 4', '5 6 7 8', '9 10 11 .', 'T T . .'),
    },
    {
        name: 'Kadesh',
        verse: 'Then came the children of Israel, even the whole congregation, into the desert of Zin in the first month: and the people abode in Kadesh.',
        ref: 'Numbers 20:1',
        mix: FULL,
        plan: plan('T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 14 .'),
    },
    {
        name: 'Mount Hor',
        verse: 'And the children of Israel, even the whole congregation, journeyed from Kadesh, and came unto mount Hor.',
        ref: 'Numbers 20:22',
        mix: FULL,
        plan: plan('# T T #', '1 2 3 4', '5 6 7 8', '9 10 11 12', '13 14 . .'),
    },
    {
        name: 'Zalmonah',
        verse: 'And they departed from mount Hor, and pitched in Zalmonah.',
        ref: 'Numbers 33:41',
        mix: FULL,
        plan: plan('1 2 3 4 5 #', '6 7 8 9 10 11', 'T 12 13 14 . .'),
    },
    {
        name: 'Punon',
        verse: 'At the commandment of the LORD they rested in the tents, and at the commandment of the LORD they journeyed.',
        ref: 'Numbers 9:23',
        mix: FULL,
        plan: plan('# 1 2 3 #', '4 5 6 7 8', '9 . T . 10', '11 12 . 13 14', '# 15 16 . #'),
    },
    {
        name: 'Oboth',
        verse: 'And the children of Israel set forward, and pitched in Oboth.',
        ref: 'Numbers 21:10',
        mix: FULL,
        plan: plan('T T 1 2', '3 4 5 6', '7 8 9 10', '11 12 13 14', '15 16 . .'),
    },
    {
        name: 'Dibon-gad',
        verse: 'These forty years the LORD thy God hath been with thee; thou hast lacked nothing.',
        ref: 'Deuteronomy 2:7',
        mix: FULL,
        plan: plan('1 2 3 4 5', '6 7 8 9 10', '11 12 13 14 15', '16 . T . .'),
    },
    {
        // The camp of Numbers 2 and 3, with north at the top: Judah's three to the
        // east, Reuben's south, Ephraim's west, Dan's north, and the priests and
        // Levites between them and the tabernacle.
        name: 'the plains of Moab',
        verse: 'How goodly are thy tents, O Jacob, and thy tabernacles, O Israel!',
        ref: 'Numbers 24:5',
        mix: FULL,
        plan: plan('# 10 11 12 #', '7 . 16 . 1', '8 14 T 13 2', '9 . 15 . 3', '# 4 5 6 #'),
    },
];
