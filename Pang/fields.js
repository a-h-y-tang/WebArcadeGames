// Thorns and Thistles: the twelve fields. Plain data; game.js gives it life.
//
// thistles  tier 0 (smallest) to 3 (largest), where it begins and how fast it drifts
// walls     stone stops the cord, brushwood is cut down by it; both turn thistles back
// light     seconds of daylight, which only count for points
// look      the sky, for draw.js

const stone = (x, y, w, h = 20) => ({ kind: 'stone', x, y, w, h });
const brush = (x, y, w, h = 18) => ({ kind: 'brush', x, y, w, h });
const thistle = (tier, x, y, vx) => ({ tier, x, y, vx });

const FIELDS = [
    {
        name: 'Gerar', ref: 'Genesis 26:12', look: 'day', light: 30,
        verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold: and the LORD blessed him.',
        thistles: [thistle(2, 200, 150, 90)],
        walls: [],
    },
    {
        name: 'Hebron', ref: 'Genesis 37:7', look: 'morning', light: 45,
        verse: 'For, behold, we were binding sheaves in the field, and, lo, my sheaf arose, and also stood upright.',
        thistles: [thistle(2, 160, 150, 90), thistle(2, 480, 150, -90)],
        walls: [],
    },
    {
        name: 'The Floor of Atad', ref: 'Genesis 50:10', look: 'evening', light: 50,
        verse: 'And they came to the threshingfloor of Atad, which is beyond Jordan.',
        thistles: [thistle(3, 320, 120, 80)],
        walls: [],
    },
    {
        name: 'The Plains of Jericho', ref: 'Joshua 5:12', look: 'day', light: 50,
        verse: 'They did eat of the fruit of the land of Canaan that year.',
        thistles: [thistle(2, 120, 120, 90), thistle(2, 520, 120, -90)],
        walls: [stone(250, 250, 140)],
    },
    {
        name: 'Ophrah', ref: 'Judges 6:37', look: 'morning', light: 45,
        verse: 'Behold, I will put a fleece of wool in the floor.',
        thistles: [0, 1, 2, 3].map((i) => thistle(1, 100 + i * 145, 110 + (i % 2) * 50, i % 2 ? -80 : 80)),
        walls: [],
    },
    {
        name: 'The Field of Boaz', ref: 'Ruth 2:4', look: 'day', light: 50,
        verse: 'And, behold, Boaz came from Bethlehem, and said unto the reapers, The LORD be with you.',
        thistles: [thistle(3, 320, 110, 85)],
        walls: [brush(80, 230, 160), brush(400, 230, 160)],
    },
    {
        name: 'Bethshemesh', ref: '1 Samuel 6:13', look: 'morning', light: 55,
        verse: 'They lifted up their eyes, and saw the ark, and rejoiced to see it.',
        thistles: [thistle(2, 160, 110, 95), thistle(1, 330, 90, -95), thistle(2, 480, 110, -95)],
        walls: [stone(270, 250, 100)],
    },
    {
        name: 'Keilah', ref: '1 Samuel 23:1', look: 'evening', light: 65,
        verse: 'Behold, the Philistines fight against Keilah, and they rob the threshingfloors.',
        thistles: [thistle(2, 100, 100, 95), thistle(2, 320, 100, -95), thistle(2, 540, 100, -95)],
        walls: [stone(130, 270, 110), stone(400, 270, 110)],
    },
    {
        name: 'Pasdammim', ref: '1 Chronicles 11:14', look: 'dusk', light: 70,
        verse: 'And they set themselves in the midst of that parcel, and delivered it.',
        thistles: [thistle(3, 120, 110, 95), thistle(2, 520, 110, -95)],
        walls: [stone(270, 210, 100), brush(170, 210, 100), brush(370, 210, 100)],
    },
    {
        name: 'Abelmeholah', ref: '1 Kings 19:19', look: 'day', light: 50,
        verse: 'Elisha the son of Shaphat, who was plowing with twelve yoke of oxen before him, and he with the twelfth.',
        thistles: [45, 115, 185, 255, 385, 455, 525, 595].map((x, i) => thistle(0, x, 90 + (i % 4) * 40, i < 4 ? -60 : 60)),
        walls: [brush(60, 270, 140), brush(440, 270, 140)],
    },
    {
        name: 'Shunem', ref: '2 Kings 4:18', look: 'evening', light: 70,
        verse: 'And when the child was grown, it fell on a day, that he went out to his father to the reapers.',
        thistles: [thistle(3, 320, 90, 100), thistle(1, 90, 100, 100), thistle(1, 550, 100, -100)],
        walls: [brush(0, 240, 130), stone(260, 300, 120), brush(510, 240, 130)],
    },
    {
        name: 'The Threshingfloor of Ornan', ref: '2 Chronicles 3:1', look: 'dusk', light: 100,
        verse: 'Then Solomon began to build the house of the LORD at Jerusalem … in the threshingfloor of Ornan the Jebusite.',
        thistles: [thistle(3, 150, 110, 96), thistle(3, 490, 110, -96)],
        walls: [stone(110, 270, 110), brush(265, 210, 110), stone(420, 270, 110)],
    },
];
