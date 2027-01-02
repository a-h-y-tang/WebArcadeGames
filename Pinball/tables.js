// Pinball: the twelve tables, which follow Psalm 148 from the heavens down to
// the children. Each is the same machine with its own bumpers, rails and lamps;
// the lamps make a picture of what is called on to praise.
//
// bumpers: [x, y, radius, points]   lamps: [x, y]
// rails:   [x1, y1, x2, y2]         lines: runs of lamps joined up in the picture

const TABLES = [
    {
        name: 'The Heights', hue: 228,
        verse: 'Praise ye the LORD from the heavens: praise him in the heights.', ref: 'Psalm 148:1',
        bumpers: [[110, 150, 26, 100], [248, 150, 26, 100], [179, 270, 22, 50]],
        lamps: [[60, 232], [120, 205], [179, 95], [238, 205], [298, 232]],
        lines: [[0, 1, 2, 3, 4]],
    },
    {
        name: 'The Sun', hue: 32,
        verse: 'Praise ye him, sun and moon.', ref: 'Psalm 148:3',
        bumpers: [[179, 190, 32, 100], [66, 330, 18, 50], [292, 330, 18, 50]],
        lamps: [[179, 100], [256, 145], [256, 235], [179, 280], [102, 235], [102, 145]],
        lines: [[0, 1, 2, 3, 4, 5, 0]],
    },
    {
        name: 'The Moon', hue: 210,
        verse: 'The moon and the stars to rule by night: for his mercy endureth for ever.', ref: 'Psalm 136:9',
        bumpers: [[215, 200, 24, 100], [285, 270, 18, 50], [290, 120, 20, 50]],
        lamps: [[200, 85], [134, 110], [98, 168], [98, 236], [134, 294], [200, 318]],
        lines: [[0, 1, 2, 3, 4, 5]],
    },
    {
        name: 'Stars of Light', hue: 255,
        verse: 'Praise him, all ye stars of light.', ref: 'Psalm 148:3',
        bumpers: [[179, 195, 22, 100], [110, 105, 18, 50], [248, 105, 18, 50], [66, 262, 16, 50], [292, 262, 16, 50]],
        lamps: [[179, 75], [292, 165], [244, 310], [114, 310], [66, 165]],
        lines: [[0, 2, 4, 1, 3, 0]],
    },
    {
        name: 'Waters Above', hue: 198,
        verse: 'Praise him, ye heavens of heavens, and ye waters that be above the heavens.', ref: 'Psalm 148:4',
        bumpers: [[120, 110, 22, 100], [238, 110, 22, 100], [179, 300, 22, 50]],
        rails: [[70, 285, 100, 303], [288, 285, 258, 303]],
        lamps: [[59, 195], [99, 165], [139, 195], [179, 165], [219, 195], [259, 165], [299, 195]],
        lines: [[0, 1, 2, 3, 4, 5, 6]],
    },
    {
        name: 'All Deeps', hue: 190,
        verse: 'Praise the LORD from the earth, ye dragons, and all deeps.', ref: 'Psalm 148:7',
        bumpers: [[179, 130, 26, 100], [70, 160, 20, 50], [288, 160, 20, 50], [179, 345, 18, 100]],
        lamps: [[290, 225], [240, 205], [185, 215], [135, 250], [85, 290], [55, 250], [60, 335]],
        lines: [[0, 1, 2, 3, 4, 5], [4, 6]],
    },
    {
        name: 'Snow and Vapours', hue: 205,
        verse: 'Fire, and hail; snow, and vapours; stormy wind fulfilling his word.', ref: 'Psalm 148:8',
        bumpers: [[179, 200, 20, 100], [75, 105, 18, 50], [283, 105, 18, 50], [66, 300, 18, 50], [292, 300, 18, 50]],
        lamps: [[179, 100], [266, 150], [266, 250], [179, 300], [92, 250], [92, 150], [179, 375]],
        lines: [[0, 3, 6], [1, 4], [2, 5]],
    },
    {
        name: 'All Hills', hue: 135,
        verse: 'Mountains, and all hills.', ref: 'Psalm 148:9',
        bumpers: [[179, 110, 24, 100], [110, 262, 20, 50], [248, 262, 20, 50]],
        rails: [[86, 345, 110, 331], [272, 345, 248, 331]],
        lamps: [[56, 255], [82, 200], [108, 145], [142, 200], [179, 245], [216, 200], [250, 145], [276, 200], [302, 255]],
        lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8]],
    },
    {
        name: 'All Cedars', hue: 150,
        verse: 'Fruitful trees, and all cedars.', ref: 'Psalm 148:9',
        bumpers: [[75, 120, 22, 100], [283, 120, 22, 100], [179, 205, 20, 50], [70, 310, 18, 50], [288, 310, 18, 50]],
        lamps: [[179, 70], [135, 145], [223, 145], [115, 220], [243, 220], [110, 295], [248, 295], [179, 295], [179, 365]],
        lines: [[0, 1, 3, 5, 7, 6, 4, 2, 0], [7, 8]],
    },
    {
        name: 'Beasts and All Cattle', hue: 28,
        verse: 'Beasts, and all cattle; creeping things, and flying fowl.', ref: 'Psalm 148:10',
        bumpers: [[130, 120, 22, 100], [228, 90, 20, 100], [290, 215, 20, 50], [170, 245, 20, 50]],
        lamps: [[45, 185], [80, 210], [120, 190], [175, 185], [235, 190], [235, 290], [200, 325], [115, 290], [75, 300]],
        lines: [[0, 1, 2, 3, 4, 5], [4, 6], [2, 7], [1, 8]],
    },
    {
        name: 'Flying Fowl', hue: 218,
        verse: 'The fowls of the heaven, which sing among the branches.', ref: 'Psalm 104:12',
        bumpers: [[179, 175, 24, 100], [80, 110, 18, 50], [278, 110, 18, 50], [115, 335, 16, 50], [243, 335, 16, 50]],
        rails: [[42, 300, 66, 318], [316, 300, 292, 318]],
        lamps: [[50, 165], [85, 205], [125, 245], [179, 285], [233, 245], [273, 205], [308, 165], [179, 80], [179, 380]],
        lines: [[0, 1, 2, 3, 4, 5, 6]],
    },
    {
        name: 'Kings and Children', hue: 300,
        verse: 'Both young men, and maidens; old men, and children: let them praise the name of the LORD.', ref: 'Psalm 148:12-13',
        bumpers: [[125, 90, 18, 100], [233, 90, 18, 100], [179, 205, 24, 100], [60, 340, 16, 50], [298, 340, 16, 50]],
        lamps: [[70, 290], [55, 170], [115, 225], [179, 135], [243, 225], [303, 170], [288, 290], [215, 300], [143, 300], [179, 370]],
        lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 0]],
    },
];
