// Chariot of Fire: the twelve cities, from first to last.
//
// A plan lists what stands in a city, in the order it is met. The first number is how
// far each thing is past the one before, and the second where it is across the city, 0
// to 200. An enemy chariot has its height too, 0 to 90. A wall has its gate instead: from
// where to where across, and from where to where in height. The idol is always last.
// Nothing is random, so a city is the same every time.

const jar = (gap, x) => ({ kind: 'jar', gap, x });
const altar = (gap, x) => ({ kind: 'altar', gap, x });
const rider = (gap, x, alt) => ({ kind: 'rider', gap, x, alt });
const wall = (gap, openX, openAlt) => ({ kind: 'wall', gap, openX, openAlt });
const idol = (gap, x) => ({ kind: 'idol', gap, x });

// sky: top and bottom.  land: hills, country.  street: far and near.  house: top, front, side.
const DAWN = { sky: ['#4a3f7a', '#f0a878'], land: ['#6d5470', '#77604c'], street: ['#a48560', '#bd9c70'], house: ['#a88a68', '#8f7356', '#6f5842'] };
const NOON = { sky: ['#3f86c0', '#cfe3e6'], land: ['#8b9a86', '#98905f'], street: ['#bda577', '#d2ba89'], house: ['#c4ac83', '#a89069', '#86714f'] };
const DUSK = { sky: ['#39265c', '#c9687a'], land: ['#553d62', '#5d4650'], street: ['#846656', '#9d7a63'], house: ['#866859', '#6f5549', '#554038'] };
const NIGHT = { sky: ['#0c1030', '#3b3a6c'], land: ['#262850', '#2f3148'], street: ['#555066', '#676079'], house: ['#565269', '#454157', '#343145'], stars: true };

const CITIES = [
    {
        name: 'Shechem', ref: 'Genesis 35:4', verse: 'And they gave unto Jacob all the strange gods which were in their hand.', ...DAWN,
        plan: [
            jar(380, 60), jar(120, 140), altar(200, 100), jar(180, 40), wall(220, [55, 150], [0, 52]),
            rider(190, 100, 55), altar(200, 50), altar(70, 150), jar(200, 100),
            wall(240, [30, 125], [44, 90]), jar(200, 170), rider(170, 60, 25), idol(320, 100),
        ],
    },
    {
        name: 'Ophrah', ref: 'Judges 6:25', verse: 'Throw down the altar of Baal that thy father hath.', ...NOON,
        plan: [
            jar(360, 130), altar(150, 60), jar(160, 60), wall(220, [20, 110], [0, 52]), altar(170, 150),
            rider(190, 60, 50), jar(170, 100), wall(240, [80, 175], [42, 90]), rider(180, 120, 70),
            altar(160, 50), jar(80, 130), jar(150, 40), idol(300, 90),
        ],
    },
    {
        name: 'Gaza', ref: 'Judges 16:23', verse: 'Then the lords of the Philistines gathered them together for to offer a great sacrifice unto Dagon their god.', ...DUSK,
        plan: [
            altar(350, 130), jar(110, 70), rider(180, 70, 30), wall(200, [90, 180], [40, 90]),
            jar(190, 150), altar(80, 110), altar(140, 40), wall(230, [40, 130], [0, 50]),
            rider(150, 90, 65), jar(150, 40), jar(70, 100), rider(190, 150, 45), idol(300, 110),
        ],
    },
    {
        name: 'Ashdod', ref: '1 Samuel 5:3', verse: 'Behold, Dagon was fallen upon his face to the earth before the ark of the LORD.', ...NIGHT,
        plan: [
            altar(360, 70), jar(90, 130), rider(190, 150, 65), wall(160, [100, 180], [0, 50]),
            jar(170, 150), jar(60, 110), altar(180, 40), altar(60, 90), wall(190, [20, 100], [40, 90]),
            rider(150, 60, 70), rider(140, 140, 20), jar(190, 30), jar(90, 70),
            wall(200, [70, 150], [0, 48]), idol(300, 110),
        ],
    },
    {
        name: 'Mizpeh', ref: '1 Samuel 7:4', verse: 'Then the children of Israel did put away Baalim and Ashtaroth, and served the LORD only.', ...DAWN,
        plan: [
            jar(350, 40), altar(130, 110), wall(200, [30, 115], [44, 90]), rider(150, 80, 70),
            altar(150, 150), jar(70, 110), wall(210, [95, 180], [0, 48]), jar(150, 130),
            rider(130, 130, 25), altar(140, 70), altar(70, 30), wall(210, [50, 135], [40, 90]),
            jar(170, 60), jar(80, 120), idol(300, 100),
        ],
    },
    {
        name: 'Dan', ref: '1 Kings 12:29', verse: 'And he set the one in Beth-el, and the other put he in Dan.', ...NOON,
        plan: [
            rider(360, 100, 45), altar(150, 40), altar(60, 160), jar(150, 100),
            wall(210, [60, 140], [42, 90]), jar(170, 60), rider(120, 60, 20), rider(130, 140, 70),
            wall(200, [115, 195], [0, 48]), altar(150, 150), jar(80, 110), altar(140, 50),
            rider(150, 60, 75), jar(140, 150), idol(310, 80),
        ],
    },
    {
        name: 'Samaria', ref: '2 Kings 10:27', verse: 'And they brake down the image of Baal, and brake down the house of Baal.', ...DUSK,
        plan: [
            jar(340, 100), altar(150, 60), altar(50, 140), wall(170, [15, 95], [46, 90]),
            rider(150, 120, 60), jar(120, 170), jar(70, 130), wall(170, [110, 190], [0, 46]),
            altar(140, 160), altar(60, 120), rider(160, 40, 35), rider(130, 160, 75),
            wall(170, [60, 145], [38, 88]), jar(150, 90), jar(80, 50), idol(300, 90),
        ],
    },
    {
        name: 'Beth-el', ref: '2 Kings 23:15', verse: 'Both that altar and the high place he brake down.', ...NIGHT,
        plan: [
            altar(340, 60), altar(60, 140), jar(140, 100), wall(200, [110, 190], [0, 46]),
            rider(150, 150, 30), jar(130, 60), wall(210, [15, 95], [42, 90]), rider(140, 50, 75),
            altar(130, 90), altar(60, 30), jar(140, 150), wall(210, [105, 185], [38, 88]), jar(160, 130),
            jar(70, 80), idol(300, 110),
        ],
    },
    {
        name: 'Beth-shemesh', ref: 'Jeremiah 43:13', verse: 'He shall break also the images of Beth-shemesh, that is in the land of Egypt.', ...DAWN,
        plan: [
            jar(330, 150), rider(130, 150, 55), altar(130, 90), wall(200, [70, 150], [0, 46]),
            altar(140, 170), jar(60, 130), rider(140, 60, 65), wall(190, [10, 90], [40, 88]),
            jar(150, 50), altar(70, 90), wall(210, [105, 185], [0, 46]), rider(140, 140, 35),
            rider(120, 70, 75), altar(150, 40), jar(70, 90), idol(300, 100),
        ],
    },
    {
        name: 'Noph', ref: 'Ezekiel 30:13', verse: 'I will also destroy the idols, and I will cause their images to cease out of Noph.', ...NOON,
        plan: [
            altar(320, 100), rider(120, 100, 45), wall(150, [20, 90], [0, 44]), jar(130, 40),
            altar(60, 80), wall(150, [120, 195], [42, 90]), rider(140, 170, 70), rider(120, 30, 15),
            jar(160, 180), jar(70, 140), wall(160, [55, 130], [0, 42]), altar(140, 30), altar(60, 70),
            altar(60, 110), rider(170, 90, 80), wall(160, [95, 175], [36, 86]), idol(290, 100),
        ],
    },
    {
        name: 'Nineveh', ref: 'Nahum 1:14', verse: 'Out of the house of thy gods will I cut off the graven image and the molten image.', ...DUSK,
        plan: [
            altar(330, 40), altar(50, 90), jar(70, 140), rider(150, 140, 60),
            wall(190, [110, 185], [0, 44]), rider(140, 110, 20), jar(130, 60),
            wall(210, [20, 95], [44, 90]), altar(140, 60), altar(50, 120), rider(150, 100, 70),
            jar(120, 170), wall(200, [90, 165], [36, 84]), jar(150, 110), rider(130, 50, 40),
            altar(120, 70), jar(70, 130), idol(300, 100),
        ],
    },
    {
        name: 'Babylon', ref: 'Isaiah 21:9', verse: 'Babylon is fallen, is fallen; and all the graven images of her gods he hath broken unto the ground.', ...NIGHT,
        plan: [
            rider(330, 60, 65), altar(120, 140), jar(60, 100), wall(200, [65, 140], [0, 44]),
            altar(140, 40), jar(70, 80), rider(130, 130, 75), wall(210, [115, 190], [42, 88]),
            rider(130, 160, 25), altar(130, 100), altar(50, 150), jar(70, 50),
            wall(220, [10, 85], [0, 44]), jar(140, 50), rider(120, 100, 80), altar(130, 120),
            altar(50, 60), wall(220, [75, 150], [40, 86]), jar(150, 90), idol(300, 100),
        ],
    },
];
