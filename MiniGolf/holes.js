// Mini Golf: the twelve holes. A green is 500 by 500. Walls, sand and water
// are { x, y, w, h } from their top left corner, rocks { x, y, r } from their middle.

const HOLES = [
    {
        name: 'Green Pastures', ref: 'Psalm 23:2', par: 2,
        verse: 'He maketh me to lie down in green pastures.',
        tee: { x: 250, y: 430 }, cup: { x: 250, y: 80 },
    },
    {
        name: 'The Hedge', ref: 'Job 1:10', par: 3,
        verse: 'Hast not thou made an hedge about him, and about his house, and about all that he hath on every side?',
        tee: { x: 90, y: 430 }, cup: { x: 410, y: 90 },
        walls: [{ x: 150, y: 210, w: 200, h: 24 }],
    },
    {
        name: 'Unto the Hills', ref: 'Psalm 121:1', par: 3,
        verse: 'I will lift up mine eyes unto the hills, from whence cometh my help.',
        tee: { x: 80, y: 440 }, cup: { x: 420, y: 70 },
        walls: [{ x: 120, y: 320, w: 190, h: 22 }, { x: 200, y: 160, w: 190, h: 22 }],
    },
    {
        name: 'The Strait Gate', ref: 'Matthew 7:13', par: 3,
        verse: 'Enter ye in at the strait gate.',
        tee: { x: 110, y: 430 }, cup: { x: 390, y: 80 },
        walls: [{ x: 0, y: 240, w: 222, h: 22 }, { x: 278, y: 240, w: 222, h: 22 }],
    },
    {
        name: 'The Higher Rock', ref: 'Psalm 61:2', par: 3,
        verse: 'Lead me to the rock that is higher than I.',
        tee: { x: 250, y: 440 }, cup: { x: 250, y: 70 },
        rocks: [{ x: 250, y: 250, r: 36 }, { x: 150, y: 180, r: 24 }, { x: 350, y: 320, r: 24 }, { x: 345, y: 140, r: 22 }, { x: 155, y: 330, r: 20 }],
    },
    {
        name: 'Sand of the Sea', ref: 'Genesis 22:17', par: 3,
        verse: 'I will multiply thy seed as the stars of the heaven, and as the sand which is upon the sea shore.',
        tee: { x: 120, y: 430 }, cup: { x: 120, y: 80 },
        walls: [{ x: 340, y: 130, w: 20, h: 110 }],
        sand: [{ x: 0, y: 190, w: 340, h: 120 }],
    },
    {
        name: 'Still Waters', ref: 'Psalm 23:2', par: 3,
        verse: 'He leadeth me beside the still waters.',
        tee: { x: 250, y: 440 }, cup: { x: 250, y: 70 },
        water: [{ x: 140, y: 180, w: 220, h: 150 }],
    },
    {
        name: 'The Fold', ref: 'John 10:16', par: 4,
        verse: 'There shall be one fold, and one shepherd.',
        tee: { x: 250, y: 440 }, cup: { x: 250, y: 200 },
        walls: [{ x: 180, y: 140, w: 18, h: 130 }, { x: 302, y: 140, w: 18, h: 130 }, { x: 180, y: 252, w: 140, h: 18 }],
    },
    {
        name: 'Through the Waters', ref: 'Isaiah 43:2', par: 4,
        verse: 'When thou passest through the waters, I will be with thee.',
        tee: { x: 90, y: 440 }, cup: { x: 410, y: 70 },
        water: [{ x: 0, y: 290, w: 190, h: 70 }, { x: 270, y: 290, w: 230, h: 70 }, { x: 170, y: 140, w: 330, h: 60 }],
    },
    {
        name: 'The Crooked Way', ref: 'Isaiah 40:4', par: 5,
        verse: 'And the crooked shall be made straight, and the rough places plain.',
        tee: { x: 80, y: 430 }, cup: { x: 80, y: 60 },
        walls: [{ x: 0, y: 330, w: 290, h: 20 }, { x: 210, y: 220, w: 290, h: 20 }, { x: 0, y: 110, w: 290, h: 20 }],
    },
    {
        name: 'Feet upon a Rock', ref: 'Psalm 40:2', par: 3,
        verse: 'And set my feet upon a rock, and established my goings.',
        tee: { x: 60, y: 440 }, cup: { x: 440, y: 80 },
        rocks: [{ x: 130, y: 350, r: 30 }, { x: 240, y: 260, r: 34 }, { x: 350, y: 170, r: 30 }, { x: 110, y: 220, r: 26 }, { x: 370, y: 300, r: 26 }, { x: 240, y: 400, r: 24 }, { x: 450, y: 190, r: 24 }, { x: 290, y: 60, r: 24 }],
        sand: [{ x: 0, y: 0, w: 220, h: 130 }, { x: 290, y: 380, w: 210, h: 120 }],
    },
    {
        name: 'The Finished Course', ref: '2 Timothy 4:7', par: 4,
        verse: 'I have finished my course, I have kept the faith.',
        tee: { x: 60, y: 440 }, cup: { x: 440, y: 440 },
        walls: [{ x: 120, y: 200, w: 20, h: 300 }, { x: 360, y: 330, w: 20, h: 170 }],
        rocks: [{ x: 250, y: 70, r: 26 }],
        sand: [{ x: 360, y: 130, w: 140, h: 90 }],
        water: [{ x: 200, y: 190, w: 110, h: 180 }],
    },
].map((hole) => ({ walls: [], rocks: [], sand: [], water: [], ...hole }));

const COURSE_PAR = HOLES.reduce((sum, hole) => sum + hole.par, 0);
