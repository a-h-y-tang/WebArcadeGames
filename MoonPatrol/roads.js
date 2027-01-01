// Wagons to Goshen: the twelve roads. Up to Hebron with corn, then home with Jacob.
//
// speed     units/s at the start of the road and at its fastest
// gap       seconds between one hazard and the next, least and most
// hazards   how many of each
// pitWidth  units, least and most
// hover     seconds a kite waits overhead before it dives
// light     a key of LIGHTS in draw.js; land: a key of LANDS there

const ROADS = [
    {
        name: 'Out of Egypt', ref: 'Genesis 45:21', light: 'dawn', land: 'palms',
        verse: 'And the children of Israel did so: and Joseph gave them wagons, according to the commandment of Pharaoh, and gave them provision for the way.',
        note: 'Rocks and pits. Sling at the rocks; leap the pits.',
        speed: [240, 265], gap: [1.5, 2.1], hazards: { rock: 10, pit: 6 }, pitWidth: [42, 50], hover: 1.5,
    },
    {
        name: 'The Way to Shur', ref: 'Genesis 16:7', light: 'day', land: 'dunes',
        verse: 'And the angel of the LORD found her by a fountain of water in the wilderness, by the fountain in the way to Shur.',
        note: 'Kites are after the bread. Sling when one is overhead, before it dives.',
        speed: [250, 280], gap: [1.4, 2], hazards: { rock: 9, pit: 7, bird: 2 }, pitWidth: [45, 54], hover: 1.5,
    },
    {
        name: 'Beer-lahai-roi', ref: 'Genesis 16:14', light: 'noon', land: 'wells',
        verse: 'Wherefore the well was called Beerlahairoi; behold, it is between Kadesh and Bered.',
        note: 'More kites here.',
        speed: [260, 295], gap: [1.35, 1.9], hazards: { rock: 9, pit: 7, bird: 4 }, pitWidth: [49, 59], hover: 1.4,
    },
    {
        name: 'The River of Egypt', ref: 'Genesis 15:18', light: 'day', land: 'palms',
        verse: 'Unto thy seed have I given this land, from the river of Egypt unto the great river, the river Euphrates.',
        note: 'The floods have cut the road. Pits come thick here.',
        speed: [270, 310], gap: [1.3, 1.8], hazards: { rock: 6, pit: 13, bird: 3 }, pitWidth: [52, 63], hover: 1.4,
    },
    {
        name: 'The Valley of Gerar', ref: 'Genesis 26:17', light: 'gold', land: 'tents',
        verse: 'And Isaac departed thence, and pitched his tent in the valley of Gerar, and dwelt there.',
        note: 'Boulders take two stones, or one good leap.',
        speed: [285, 325], gap: [1.25, 1.75], hazards: { rock: 8, boulder: 5, pit: 7, bird: 3 }, pitWidth: [55, 68], hover: 1.3,
    },
    {
        name: 'Esek', ref: 'Genesis 26:20', light: 'storm', land: 'wells',
        verse: 'And he called the name of the well Esek; because they strove with him.',
        note: 'A stony place: rocks and boulders all the way.',
        speed: [300, 340], gap: [1.2, 1.7], hazards: { rock: 13, boulder: 6, pit: 4, bird: 3 }, pitWidth: [59, 74], hover: 1.3,
    },
    {
        name: 'Rehoboth', ref: 'Genesis 26:22', light: 'day', land: 'wells',
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.',
        note: 'Room to run, and wider pits.',
        speed: [315, 360], gap: [1.2, 1.6], hazards: { rock: 9, boulder: 3, pit: 11, bird: 4 }, pitWidth: [62, 79], hover: 1.2,
    },
    {
        name: 'The Vale of Hebron', ref: 'Genesis 45:27', light: 'gold', land: 'tents',
        verse: 'And when he saw the wagons which Joseph had sent to carry him, the spirit of Jacob their father revived.',
        note: 'Jacob is waiting at the end of this one.',
        speed: [330, 375], gap: [1.15, 1.55], hazards: { rock: 11, boulder: 5, pit: 9, bird: 5 }, pitWidth: [65, 84], hover: 1.2,
    },
    {
        name: 'Beersheba', ref: 'Genesis 46:1', light: 'dusk', land: 'wells',
        verse: 'And Israel took his journey with all that he had, and came to Beersheba, and offered sacrifices unto the God of his father Isaac.',
        note: 'Jacob is aboard, and the wagons turn for Egypt.',
        speed: [345, 390], gap: [1.1, 1.5], hazards: { rock: 11, boulder: 5, pit: 11, bird: 5 }, pitWidth: [69, 90], hover: 1.1,
    },
    {
        name: 'Visions of the Night', ref: 'Genesis 46:3', light: 'night', land: 'dunes',
        verse: 'I am God, the God of thy father: fear not to go down into Egypt; for I will there make of thee a great nation.',
        note: 'By moonlight. Fear not.',
        speed: [360, 410], gap: [1.1, 1.45], hazards: { rock: 11, boulder: 6, pit: 12, bird: 5 }, pitWidth: [72, 95], hover: 1.1,
    },
    {
        name: 'The Little Ones', ref: 'Genesis 46:5', light: 'dawn', land: 'dunes',
        verse: 'And the sons of Israel carried Jacob their father, and their little ones, and their wives, in the wagons which Pharaoh had sent to carry him.',
        note: 'Everyone is in the wagons now.',
        speed: [375, 435], gap: [1.05, 1.4], hazards: { rock: 12, boulder: 6, pit: 13, bird: 6 }, pitWidth: [77, 101], hover: 1,
    },
    {
        name: 'Goshen', ref: 'Genesis 46:29', light: 'gold', land: 'palms',
        verse: 'And Joseph made ready his chariot, and went up to meet Israel his father, to Goshen, and presented himself unto him; and he fell on his neck, and wept on his neck a good while.',
        note: 'Joseph is coming out to meet you.',
        speed: [390, 460], gap: [1, 1.35], hazards: { rock: 13, boulder: 7, pit: 14, bird: 7 }, pitWidth: [80, 106], hover: 1,
    },
];
