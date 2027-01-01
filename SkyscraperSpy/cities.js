// Down in a Basket: the twelve cities, as data.
//
// shafts: [x, top floor, bottom floor]. Each has one basket, and it waits at the
//         bottom, except the first, which waits at the top of the tower.
// doors:  one row per floor from the top, one letter per door slot:
//         'S' a room with a scroll, 'G' a guardroom, '.' plain wall.
// guards: the most guards about at once; one comes out every spawnInterval
//         seconds, walks at speed px/s and throws every throwInterval seconds.
// runners, shields: the share of guards of those kinds. The rest are watchmen.

const CITIES = [
    {
        name: 'Damascus', ref: 'Acts 9:25',
        verse: 'Then the disciples took him by night, and let him down by the wall in a basket.',
        shafts: [[150, 0, 7], [360, 4, 11], [570, 8, 15]],
        doors: [
            '....', '..G.', '.S..', 'G...', '...G', '..S.', '.G..', 'G..S',
            '...G', '.G..', '....', 'G...', '...G', '.G..', '..G.', '....',
        ],
        guards: 3, spawnInterval: 3, speed: 56, throwInterval: 2.1, runners: 0, shields: 0,
    },
    {
        name: 'Jerusalem', ref: 'Acts 9:28',
        verse: 'And he was with them coming in and going out at Jerusalem.',
        shafts: [[570, 0, 7], [360, 5, 12], [150, 9, 15]],
        doors: [
            '....', '....', '.G..', 'G.S.', '..G.', '....', 'G...', 'S..G',
            '....', '..G.', '..G.', '.G.S', '....', 'G...', '..G.', '....',
        ],
        guards: 3, spawnInterval: 2.8, speed: 59, throwInterval: 2.0, runners: 0, shields: 0,
    },
    {
        name: 'Tarsus', ref: 'Acts 9:30',
        verse: 'They brought him down to Caesarea, and sent him forth to Tarsus.',
        shafts: [[360, 0, 5], [150, 3, 9], [570, 7, 12], [360, 11, 15]],
        doors: [
            '....', '....', 'SG..', '..G.', '...G', 'G...', '...G', '..GS',
            'G...', '.S.G', '....', '..G.', '....', 'G..S', '....', '....',
        ],
        guards: 3, spawnInterval: 2.7, speed: 61, throwInterval: 1.95, runners: 0.15, shields: 0,
    },
    {
        name: 'Antioch', ref: 'Acts 11:26',
        verse: 'And the disciples were called Christians first in Antioch.',
        shafts: [[150, 0, 10], [570, 1, 5], [360, 5, 9], [570, 8, 15]],
        doors: [
            '....', '....', '.G..', '..SG', '..G.', '...G', 'SG..', '....',
            '...G', '.GS.', '....', 'G...', '.G..', 'SG..', '..G.', '....',
        ],
        guards: 3, spawnInterval: 2.6, speed: 63, throwInterval: 1.9, runners: 0.15, shields: 0,
    },
    {
        name: 'Lystra', ref: 'Acts 14:22',
        verse: 'We must through much tribulation enter into the kingdom of God.',
        shafts: [[108, 0, 4], [184, 3, 8], [360, 7, 11], [536, 10, 15]],
        doors: [
            '....', '..G.', 'SG..', '.G..', '.G..', '.G.S', '....', 'G...',
            'S..G', 'G...', '...S', '..G.', '...G', '.SG.', '....', '....',
        ],
        guards: 4, spawnInterval: 2.6, speed: 65, throwInterval: 1.85, runners: 0.2, shields: 0,
    },
    {
        name: 'Philippi', ref: 'Acts 16:31',
        verse: 'Believe on the Lord Jesus Christ, and thou shalt be saved, and thy house.',
        shafts: [[570, 0, 6], [150, 4, 7], [360, 6, 10], [570, 9, 13], [150, 12, 15]],
        doors: [
            '....', 'G...', '.GS.', '..G.', 'S..G', 'G...', '...G', '.GS.',
            'G...', '..G.', 'S.G.', '....', '...S', '..G.', 'G...', '....',
        ],
        guards: 4, spawnInterval: 2.5, speed: 67, throwInterval: 1.8, runners: 0.2, shields: 0.15,
    },
    {
        name: 'Thessalonica', ref: '1 Thessalonians 5:16-17',
        verse: 'Rejoice evermore. Pray without ceasing.',
        shafts: [[360, 0, 15], [150, 5, 10], [570, 3, 8]],
        doors: [
            '....', '.G..', '.S..', '..G.', '.G.S', 'G...', 'SG..', 'G...',
            '.G..', '.GS.', '....', 'S..G', 'G...', '..G.', '.GS.', '....',
        ],
        guards: 4, spawnInterval: 2.4, speed: 69, throwInterval: 1.75, runners: 0.2, shields: 0.15,
    },
    {
        name: 'Berea', ref: 'Acts 17:11',
        verse: 'They received the word with all readiness of mind, and searched the scriptures daily.',
        shafts: [[150, 0, 5], [570, 4, 9], [150, 8, 12], [570, 11, 15]],
        doors: [
            '....', '....', 'G..S', 'SG..', 'G...', '..G.', '..G.', '.GS.',
            '.G..', 'SG..', '.G.S', '...G', '...G', '...G', 'S...', '....',
        ],
        guards: 4, spawnInterval: 2.3, speed: 71, throwInterval: 1.7, runners: 0.25, shields: 0.2,
    },
    {
        name: 'Corinth', ref: 'Acts 18:9',
        verse: 'Be not afraid, but speak, and hold not thy peace.',
        shafts: [[360, 0, 3], [108, 2, 7], [584, 2, 7], [360, 6, 10], [108, 9, 13], [584, 9, 13], [360, 12, 15]],
        doors: [
            '....', '..G.', '.S.G', '..G.', 'G..S', '....', 'GS..', '.G..',
            '.G..', 'G.S.', '..G.', 'S..G', '..G.', '..G.', '..SG', '....',
        ],
        guards: 4, spawnInterval: 2.2, speed: 73, throwInterval: 1.65, runners: 0.25, shields: 0.2,
    },
    {
        name: 'Ephesus', ref: 'Acts 19:20',
        verse: 'So mightily grew the word of God and prevailed.',
        shafts: [[584, 0, 8], [290, 3, 9], [490, 6, 11], [108, 8, 14], [384, 11, 15]],
        doors: [
            '....', 'G...', '..SG', 'G...', '.SG.', '.G..', '.GS.', '..G.',
            '.S..', '.GS.', '..G.', 'S..G', 'G...', '..SG', '..G.', '....',
        ],
        guards: 5, spawnInterval: 2.2, speed: 75, throwInterval: 1.6, runners: 0.25, shields: 0.25,
    },
    {
        name: 'Caesarea', ref: 'Acts 26:22',
        verse: 'Having therefore obtained help of God, I continue unto this day.',
        shafts: [[150, 0, 4], [360, 3, 6], [570, 5, 8], [360, 7, 10], [150, 9, 12], [570, 11, 15]],
        doors: [
            '....', '..G.', 'GS..', '..G.', '..GS', 'G...', 'SG..', '..G.',
            '..GS', 'S.G.', '...G', '...G', '..SG', '.G..', '.S.G', '....',
        ],
        guards: 5, spawnInterval: 2.1, speed: 77, throwInterval: 1.5, runners: 0.3, shields: 0.25,
    },
    {
        name: 'Rome', ref: 'Acts 28:31',
        verse: 'Preaching the kingdom of God … with all confidence, no man forbidding him.',
        shafts: [[584, 0, 4], [384, 3, 7], [182, 6, 9], [584, 8, 12], [290, 9, 13], [490, 12, 15]],
        doors: [
            '....', '.G..', '..GS', 'SG..', 'G...', '.G.S', '.S.G', '..G.',
            '.GS.', '...G', '.G..', '.SG.', '..GS', 'S.G.', '.G..', '....',
        ],
        guards: 5, spawnInterval: 2.0, speed: 80, throwInterval: 1.4, runners: 0.3, shields: 0.3,
    },
];
