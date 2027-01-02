// Good Tidings: the twelve valleys, as data.
//
// gates:   watchmen's gates to pass before the valley is done.
// speed:   units a second at an even pace.
// width:   the narrowest and the widest the valley gets.
// traffic: the chance of something on each row of the valley.
// riders, stones: their share of that. The rest are flocks.
// wells:   the most rows between one well and the next.
// look:    colours of the rock and the path, and what grows there.

const VALLEYS = [
    {
        name: 'Lebanon', ref: 'Hosea 14:6',
        verse: 'His branches shall spread, and his beauty shall be as the olive tree, and his smell as Lebanon.',
        gates: 4, speed: 130, width: [200, 320], traffic: 0.13, riders: 0.3, stones: 0, wells: 28,
        look: { rock: '#7d8a76', path: '#cdbf95', plant: 'cedar' },
    },
    {
        name: 'Mount Hermon', ref: 'Psalm 133:3',
        verse: 'As the dew of Hermon, and as the dew that descended upon the mountains of Zion.',
        gates: 4, speed: 135, width: [190, 310], traffic: 0.14, riders: 0.35, stones: 0, wells: 29,
        look: { rock: '#8d97a3', path: '#c9c8bd', plant: 'cedar' },
    },
    {
        name: 'Mount Tabor', ref: 'Psalm 89:12',
        verse: 'The north and the south thou hast created them: Tabor and Hermon shall rejoice in thy name.',
        gates: 4, speed: 140, width: [182, 300], traffic: 0.15, riders: 0.4, stones: 0.1, wells: 30,
        look: { rock: '#8a8f5c', path: '#d6c68c', plant: 'bush' },
    },
    {
        name: 'Sichem', ref: 'Genesis 12:6',
        verse: 'And Abram passed through the land unto the place of Sichem, unto the plain of Moreh.',
        gates: 5, speed: 145, width: [176, 295], traffic: 0.16, riders: 0.4, stones: 0.14, wells: 31,
        look: { rock: '#a08a66', path: '#dcc796', plant: 'bush' },
    },
    {
        name: 'Achor', ref: 'Hosea 2:15',
        verse: 'And I will give her her vineyards from thence, and the valley of Achor for a door of hope.',
        gates: 5, speed: 150, width: [170, 288], traffic: 0.165, riders: 0.42, stones: 0.16, wells: 32,
        look: { rock: '#b0764c', path: '#e5c48d', plant: 'vine' },
    },
    {
        name: 'Brook Cherith', ref: '1 Kings 17:5',
        verse: 'So he went and did according unto the word of the LORD: for he went and dwelt by the brook Cherith, that is before Jordan.',
        gates: 5, speed: 155, width: [165, 280], traffic: 0.17, riders: 0.44, stones: 0.18, wells: 33,
        look: { rock: '#9c6b50', path: '#d9b384', plant: 'bush' },
    },
    {
        name: 'Michmash', ref: '1 Samuel 14:4',
        verse: 'There was a sharp rock on the one side, and a sharp rock on the other side.',
        gates: 5, speed: 160, width: [160, 270], traffic: 0.175, riders: 0.44, stones: 0.22, wells: 33,
        look: { rock: '#a3948a', path: '#ddd0bb', plant: 'thorn' },
    },
    {
        name: 'Ajalon', ref: 'Joshua 10:12',
        verse: 'Sun, stand thou still upon Gibeon; and thou, Moon, in the valley of Ajalon.',
        gates: 6, speed: 165, width: [156, 262], traffic: 0.18, riders: 0.46, stones: 0.22, wells: 34,
        look: { rock: '#6f6487', path: '#c3b2b4', plant: 'cedar' },
    },
    {
        name: 'Elah', ref: '1 Samuel 17:2',
        verse: 'And Saul and the men of Israel were gathered together, and pitched by the valley of Elah.',
        gates: 6, speed: 170, width: [152, 255], traffic: 0.185, riders: 0.48, stones: 0.24, wells: 35,
        look: { rock: '#7c8c58', path: '#dbcb95', plant: 'bush' },
    },
    {
        name: 'Eshcol', ref: 'Numbers 13:24',
        verse: 'The place was called the brook Eshcol, because of the cluster of grapes which the children of Israel cut down from thence.',
        gates: 6, speed: 173, width: [150, 250], traffic: 0.187, riders: 0.48, stones: 0.24, wells: 35,
        look: { rock: '#94704a', path: '#e0c590', plant: 'vine' },
    },
    {
        name: 'Berachah', ref: '2 Chronicles 20:26',
        verse: 'And on the fourth day they assembled themselves in the valley of Berachah; for there they blessed the LORD.',
        gates: 6, speed: 176, width: [148, 246], traffic: 0.189, riders: 0.48, stones: 0.24, wells: 36,
        look: { rock: '#bb8355', path: '#ecd3a0', plant: 'thorn' },
    },
    {
        name: 'Zion', ref: 'Isaiah 40:9',
        verse: 'O Zion, that bringest good tidings, get thee up into the high mountain.',
        gates: 6, speed: 180, width: [146, 242], traffic: 0.19, riders: 0.48, stones: 0.25, wells: 36,
        look: { rock: '#c9a063', path: '#f3e1b4', plant: 'vine' },
    },
];
