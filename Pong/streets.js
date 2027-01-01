// Streets of the City: the twelve streets, and the friend waiting in each. Verses
// are from the King James Version.
//
// `serve` and `top` are the slowest and fastest the ball goes and `quick` the
// fastest your friend can move, all in court pixels a second. `slip` is how far out,
// at most, your friend's guess at the ball can be, and `bat` how long both bats are.
// `things` lists what stands in the way as [kind, x, y, radius], with [sway, seconds]
// after it for what walks up and down. Each is set again on the far side, turned
// half round, so that neither end is the better one.

const STREETS = [
    {
        name: 'The Bakers’ Street', friend: 'Joel',
        verse: 'They should give him daily a piece of bread out of the bakers’ street.',
        ref: 'Jeremiah 37:21',
        note: 'A clear street, and a friend who is new to the game.',
        serve: 280, top: 540, quick: 180, slip: 80, bat: 100, ground: '#b99563',
        things: [],
    },
    {
        name: 'The Fish Gate', friend: 'Dinah',
        verse: 'But the fish gate did the sons of Hassenaah build, who also laid the beams thereof.',
        ref: 'Nehemiah 3:3',
        note: 'The day’s catch is in baskets. The ball bounces off them.',
        serve: 290, top: 560, quick: 200, slip: 60, bat: 98, ground: '#8f9a94',
        things: [['basket', 270, 130, 24]],
    },
    {
        name: 'The Sheep Market', friend: 'Micah',
        verse: 'Now there is at Jerusalem by the sheep market a pool, which is called in the Hebrew tongue Bethesda.',
        ref: 'John 5:2',
        note: 'Sheep wander up and down. They do not mind the ball.',
        serve: 300, top: 580, quick: 212, slip: 54, bat: 96, ground: '#a39a6a',
        things: [['sheep', 230, 250, 22, [120, 9]]],
    },
    {
        name: 'The Water Gate', friend: 'Naomi',
        verse: 'And all the people gathered themselves together as one man into the street that was before the water gate.',
        ref: 'Nehemiah 8:1',
        note: 'Water jars stand in a row across the street.',
        serve: 310, top: 595, quick: 224, slip: 51, bat: 94, ground: '#a98a6b',
        things: [['jar', 350, 80, 18], ['jar', 350, 155, 18]],
    },
    {
        name: 'The Pool of Siloam', friend: 'Asa',
        verse: 'He went his way therefore, and washed, and came seeing.',
        ref: 'John 9:7',
        note: 'Two pools with stone rims, one near each corner.',
        serve: 320, top: 610, quick: 236, slip: 48, bat: 92, ground: '#a8a08a',
        things: [['pool', 235, 360, 44]],
    },
    {
        name: 'The Broad Wall', friend: 'Judith',
        verse: 'They fortified Jerusalem unto the broad wall.',
        ref: 'Nehemiah 3:8',
        note: 'Nothing in the way, and a quicker friend.',
        serve: 335, top: 625, quick: 244, slip: 62, bat: 88, ground: '#b3a17c',
        things: [],
    },
    {
        name: 'The King’s Garden', friend: 'Reuben',
        verse: 'The wall of the pool of Siloah by the king’s garden, and unto the stairs that go down from the city of David.',
        ref: 'Nehemiah 3:15',
        note: 'Four palm trees. Find the gaps between them.',
        serve: 340, top: 640, quick: 258, slip: 45, bat: 87, ground: '#8b9a5f',
        things: [['palm', 240, 100, 20], ['palm', 270, 330, 20]],
    },
    {
        name: 'The East Street', friend: 'Hannah',
        verse: 'And he brought in the priests and the Levites, and gathered them together into the east street.',
        ref: '2 Chronicles 29:4',
        note: 'Wells by the walls, and a sheep on either side.',
        serve: 350, top: 655, quick: 274, slip: 39, bat: 85, ground: '#b08a6a',
        things: [['well', 300, 80, 28], ['sheep', 200, 250, 20, [90, 7]]],
    },
    {
        name: 'The Fuller’s Field', friend: 'Ezra',
        verse: 'At the end of the conduit of the upper pool in the highway of the fuller’s field.',
        ref: 'Isaiah 7:3',
        note: 'Cloth is washed white here. Keep out of the tubs.',
        serve: 360, top: 670, quick: 286, slip: 36, bat: 83, ground: '#93a072',
        things: [['pool', 350, 95, 26], ['pool', 225, 180, 26]],
    },
    {
        name: 'The Corner Gate', friend: 'Lydia',
        verse: 'Uzziah built towers in Jerusalem at the corner gate, and at the valley gate.',
        ref: '2 Chronicles 26:9',
        note: 'Two broad towers. A ball off the side of one can go anywhere.',
        serve: 370, top: 685, quick: 300, slip: 28, bat: 80, ground: '#a89272',
        things: [['tower', 260, 185, 46]],
    },
    {
        name: 'The Gate of Ephraim', friend: 'Caleb',
        verse: 'So the people went forth, and brought them, and made themselves booths.',
        ref: 'Nehemiah 8:16',
        note: 'Leafy booths for the feast, with sheep between them.',
        serve: 380, top: 700, quick: 310, slip: 30, bat: 77, ground: '#a8936a',
        things: [['booth', 350, 85, 32], ['sheep', 220, 250, 20, [130, 6]]],
    },
    {
        name: 'Zion', friend: 'Miriam',
        verse: 'Walk about Zion, and go round about her: tell the towers thereof.',
        ref: 'Psalm 48:12',
        note: 'Four towers, and the best player in the city.',
        serve: 390, top: 720, quick: 318, slip: 40, bat: 74, ground: '#bfa677',
        things: [['tower', 230, 110, 26], ['tower', 285, 360, 26]],
    },
];
