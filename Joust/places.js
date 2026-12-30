// As Birds Flying: the twelve places. Verses are from the King James Version.
//
// ledges  [x, y, width, swing]: a ledge with a swing moves that far each way.
//         The first has the nest, and is where the swallow starts.
// flock   how many of each bird come; air is how many may be in the sky at once.
// every   ms between one bird and the next.
// bold    how often a bird makes for the swallow instead of going its own way (0 to 1).
// pace    how fast the birds fly, against 1.
// snatch  ms an egg may lie before another raven takes it.
// flood   how high the water rises (smaller is higher), where it does.

const PLACES = [
    {
        name: 'The Temple Eaves', ref: 'Psalm 84:3', light: 'dawn',
        verse: 'Yea, the sparrow hath found an house, and the swallow a nest for herself, where she may lay her young.',
        note: 'Four ravens, two at a time. Stay above them.',
        ledges: [[270, 330, 160], [20, 410, 190], [490, 410, 190], [55, 235, 160], [485, 235, 160], [290, 140, 120]],
        flock: { raven: 4 }, air: 2, every: 3400, bold: 0.25, pace: 0.7, snatch: 10000,
    },
    {
        name: 'The Mount of Olives', ref: 'Psalm 125:2', light: 'day',
        verse: 'As the mountains are round about Jerusalem, so the LORD is round about his people from henceforth even for ever.',
        note: 'Five ravens, over the olive terraces.',
        ledges: [[250, 350, 200], [20, 410, 120], [560, 410, 120], [40, 290, 150], [510, 290, 150], [120, 170, 130], [450, 170, 130]],
        flock: { raven: 5 }, air: 2, every: 3340, bold: 0.265, pace: 0.72, snatch: 9500,
    },
    {
        name: 'The Sheep Gate', ref: 'Psalm 122:2', light: 'day',
        verse: 'Our feet shall stand within thy gates, O Jerusalem.',
        note: 'A kite comes here. It likes to fly just above you, so climb.',
        ledges: [[280, 390, 140], [60, 390, 140], [500, 390, 140], [60, 250, 140], [500, 250, 140], [250, 170, 200]],
        flock: { raven: 4, kite: 1 }, air: 2, every: 3280, bold: 0.28, pace: 0.74, snatch: 9000,
    },
    {
        name: 'Bethesda', ref: 'John 5:2', light: 'gold',
        verse: 'Now there is at Jerusalem by the sheep market a pool, which is called in the Hebrew tongue Bethesda, having five porches.',
        note: 'Five porches, and open water between them: catch the eggs before they fall in.',
        ledges: [[270, 240, 160], [30, 360, 150], [520, 360, 150], [30, 150, 150], [520, 150, 150]],
        flock: { raven: 4, kite: 2 }, air: 2, every: 3220, bold: 0.295, pace: 0.75, snatch: 8500,
    },
    {
        name: 'The Fish Gate', ref: 'Luke 12:6', light: 'dawn',
        verse: 'Are not five sparrows sold for two farthings, and not one of them is forgotten before God?',
        note: 'The first hawk. It is quick, and it never rests for long.',
        ledges: [[265, 310, 170], [60, 400, 110], [530, 400, 110], [150, 210, 110], [440, 210, 110], [310, 110, 80]],
        flock: { raven: 4, kite: 1, hawk: 1 }, air: 2, every: 3160, bold: 0.31, pace: 0.77, snatch: 8000,
    },
    {
        name: 'The Brook Kidron', ref: '2 Samuel 15:23', light: 'storm',
        verse: 'The king also himself passed over the brook Kidron, and all the people passed over, toward the way of the wilderness.',
        note: 'Rain in the hills: the brook is rising.',
        ledges: [[290, 280, 120], [30, 380, 180], [490, 380, 180], [140, 170, 120], [440, 170, 120]],
        flock: { raven: 4, kite: 2, hawk: 1 }, air: 2, every: 3100, bold: 0.325, pace: 0.79, snatch: 8000, flood: 440,
    },
    {
        name: 'Gihon Spring', ref: 'Psalm 46:4', light: 'day',
        verse: 'There is a river, the streams whereof shall make glad the city of God.',
        note: 'The spring wells up high, and the ledges are narrow.',
        ledges: [[280, 370, 140], [90, 290, 120], [490, 290, 120], [240, 190, 90], [370, 190, 90]],
        flock: { raven: 4, kite: 2, hawk: 1 }, air: 3, every: 3040, bold: 0.34, pace: 0.81, snatch: 7500, flood: 430,
    },
    {
        name: 'The Pool of Siloam', ref: 'John 9:7', light: 'gold',
        verse: 'Go, wash in the pool of Siloam, (which is by interpretation, Sent.) He went his way therefore, and washed, and came seeing.',
        note: 'Two rafts drift on the pool.',
        ledges: [[285, 270, 130], [80, 400, 120, 60], [500, 400, 120, -60], [60, 180, 110], [530, 180, 110]],
        flock: { raven: 4, kite: 3, hawk: 1 }, air: 3, every: 2980, bold: 0.355, pace: 0.83, snatch: 7000,
    },
    {
        name: 'The Broad Wall', ref: 'Isaiah 62:6', light: 'dusk',
        verse: 'I have set watchmen upon thy walls, O Jerusalem, which shall never hold their peace day nor night.',
        note: 'Few ledges, and a builder’s beam swinging on its rope.',
        ledges: [[240, 360, 220], [40, 230, 110], [550, 230, 110], [295, 150, 110, 120]],
        flock: { raven: 4, kite: 3, hawk: 1 }, air: 3, every: 2920, bold: 0.37, pace: 0.84, snatch: 6500,
    },
    {
        name: 'The Towers of Zion', ref: 'Psalm 48:12', light: 'gold',
        verse: 'Walk about Zion, and go round about her: tell the towers thereof.',
        note: 'Eight towers with small tops. An egg can easily miss them.',
        ledges: [[310, 330, 80], [60, 400, 80], [560, 400, 80], [60, 270, 80], [560, 270, 80], [185, 200, 80], [435, 200, 80], [310, 120, 80]],
        flock: { raven: 4, kite: 1, hawk: 2 }, air: 3, every: 2860, bold: 0.385, pace: 0.86, snatch: 6000,
    },
    {
        name: 'Solomon’s Porch', ref: 'John 10:23', light: 'storm',
        verse: 'And Jesus walked in the temple in Solomon’s porch.',
        note: 'Winter, and a hungry flock, with two hawks.',
        ledges: [[270, 380, 160], [40, 380, 120], [540, 380, 120], [40, 220, 120, 40], [540, 220, 120, 40], [290, 200, 120]],
        flock: { raven: 4, kite: 2, hawk: 2 }, air: 3, every: 2800, bold: 0.4, pace: 0.88, snatch: 5500,
    },
    {
        name: 'The Pinnacle', ref: 'Isaiah 31:5', light: 'dusk',
        verse: 'As birds flying, so will the LORD of hosts defend Jerusalem; defending also he will deliver it; and passing over he will preserve it.',
        note: 'The last place. The beams swing, and the valley is in flood.',
        ledges: [[300, 300, 100], [100, 400, 90, 70], [510, 400, 90, 70], [70, 200, 90], [540, 200, 90], [305, 110, 90, 140]],
        flock: { raven: 4, kite: 2, hawk: 2 }, air: 3, every: 2740, bold: 0.415, pace: 0.9, snatch: 5000, flood: 445,
    },
];
