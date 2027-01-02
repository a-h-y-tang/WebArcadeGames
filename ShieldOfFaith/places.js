// Shield of Faith: the twelve places, in the order of the Bible. At each of them
// people trusted God to keep them. Verses are from the King James Version.
//
// `sky` runs from the top down to the hills. `far` names the skyline (see SKYLINES
// in draw.js). `stars` is how many there are to see.

const PLACES = [
    {
        name: 'Hebron', ref: 'Genesis 15:1',
        verse: 'Fear not, Abram: I am thy shield, and thy exceeding great reward.',
        sky: ['#070b24', '#3a3566'], far: 'hills', hill: '#2a2748', ground: '#4b3f35', stars: 90,
    },
    {
        name: 'Bethel', ref: 'Genesis 28:16',
        verse: 'Surely the LORD is in this place; and I knew it not.',
        sky: ['#0d1230', '#7a4a63'], far: 'hills', hill: '#40304f', ground: '#57463a', stars: 60,
    },
    {
        name: 'Goshen', ref: 'Exodus 10:23',
        verse: 'All the children of Israel had light in their dwellings.',
        sky: ['#020307', '#131a24'], far: 'pyramids', hill: '#1b222c', ground: '#3d3a2c', stars: 0,
    },
    {
        name: 'the plains of Moab', ref: 'Deuteronomy 33:29',
        verse: 'O people saved by the LORD, the shield of thy help.',
        sky: ['#1b1f4a', '#b3603f'], far: 'mountains', hill: '#5b3546', ground: '#6a4c35', stars: 25,
    },
    {
        name: 'the bank of Jordan', ref: 'Joshua 1:9',
        verse: 'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.',
        sky: ['#10284a', '#3f7d86'], far: 'water', hill: '#28505c', ground: '#3f5236', stars: 30,
    },
    {
        name: 'Mizpeh', ref: '1 Samuel 7:12',
        verse: 'Hitherto hath the LORD helped us.',
        sky: ['#1a2233', '#5a6a7c'], far: 'hills', hill: '#35424f', ground: '#4a4a3a', stars: 10,
    },
    {
        name: 'the wilderness of Ziph', ref: '1 Samuel 23:14',
        verse: 'And Saul sought him every day, but God delivered him not into his hand.',
        sky: ['#2a1838', '#c07a3c'], far: 'mountains', hill: '#6f4336', ground: '#7a5734', stars: 15,
    },
    {
        name: 'the wilderness of Tekoa', ref: '2 Chronicles 20:15',
        verse: 'Be not afraid nor dismayed by reason of this great multitude; for the battle is not your’s, but God’s.',
        sky: ['#06142b', '#2b5b7d'], far: 'dunes', hill: '#1f4159', ground: '#5d4b34', stars: 70,
    },
    {
        name: 'Dothan', ref: '2 Kings 6:16',
        verse: 'Fear not: for they that be with us are more than they that be with them.',
        sky: ['#160a26', '#8f3b3b'], far: 'mountains', hill: '#4b2433', ground: '#51402f', stars: 40,
    },
    {
        name: 'Jerusalem', ref: '2 Kings 19:32',
        verse: 'He shall not come into this city, nor shoot an arrow there, nor come before it with shield.',
        sky: ['#0a1030', '#4d4a8a'], far: 'walls', hill: '#34335f', ground: '#5e5140', stars: 80,
    },
    {
        name: 'the river of Ahava', ref: 'Ezra 8:31',
        verse: 'The hand of our God was upon us, and he delivered us from the hand of the enemy.',
        sky: ['#04181f', '#1f6a5c'], far: 'water', hill: '#174a47', ground: '#374a30', stars: 50,
    },
    {
        name: 'Ephesus', ref: 'Ephesians 6:13',
        verse: 'Take unto you the whole armour of God, that ye may be able to withstand in the evil day, and having done all, to stand.',
        sky: ['#0b0a1f', '#6a3a6e'], far: 'columns', hill: '#3c2752', ground: '#5c4630', stars: 65,
    },
];
