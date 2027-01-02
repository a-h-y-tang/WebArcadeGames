// Leaped over a Wall: what coins buy, and the trophies. Nothing bought makes a level easier.
// The ids are what saved games hold, so they stay as they are whatever the things are called.

const SHOP = {
    skins: [
        { id: 'cyan', name: 'CLEAR SKY', color: '#00f2ff', cost: 0, start: true },
        { id: 'gold', name: 'FINE GOLD', color: '#ffd700', cost: 10 },
        { id: 'ruby', name: 'RUBY', color: '#ff0055', cost: 25 },
        { id: 'emerald', name: 'EMERALD', color: '#00ff66', cost: 50 },
        { id: 'amethyst', name: 'AMETHYST', color: '#9900ff', cost: 75 },
        { id: 'ghost', name: 'WHITE AS SNOW', color: '#ffffff', cost: 100 },
        { id: 'tangdev', name: '👑 TANG DEV 👑', color: '#00ff66', cost: 0, hidden: true },
    ],
    trails: [
        { id: 'classic', name: 'SPARKS', cost: 0, start: true },
        { id: 'line', name: 'RIBBON OF LIGHT', cost: 15 },
        { id: 'none', name: 'NO TRAIL', cost: 5 },
        { id: 'fire', name: 'COALS OF FIRE', cost: 40 },
        { id: 'matrix', name: 'STARS', cost: 60 },
    ],
    deaths: [
        { id: 'explode', name: 'BURST', cost: 0, start: true },
        { id: 'shatter', name: 'GLASS', cost: 20 },
        { id: 'implode', name: 'DRAWN IN', cost: 30 },
        { id: 'pixel', name: 'DUST BEFORE THE WIND', cost: 50 },
    ],
};
const SHOP_TABS = { skins: 'LOOKS', trails: 'TRAILS', deaths: 'FALLS' };

const TROPHIES = [
    { id: 'first_death', name: 'FIRST STUMBLE', desc: 'Take your first tumble.', reward: 5 },
    { id: 'level_1', name: 'FIRST LEAP', desc: 'Clear Level 1.', reward: 10 },
    { id: 'ten_levels', name: 'TEN WALLS', desc: 'Clear 10 different levels.', reward: 30 },
    { id: 'halfway', name: 'HALFWAY', desc: 'Clear Level 50.', reward: 50 },
    { id: 'flawless', name: 'SURE-FOOTED', desc: 'Clear a level without going back to a checkpoint.', reward: 25 },
    { id: 'practice', name: 'REHEARSAL', desc: 'Clear a level in practice.', reward: 15 },
    { id: 'dedication', name: 'DEDICATION', desc: 'Fall 50 times, and get up 50 times.', reward: 15 },
    { id: 'persistence', name: 'PERSEVERANCE', desc: 'Fall 250 times. Never give up.', reward: 40 },
    { id: 'rich', name: 'FULL PURSE', desc: 'Have 100 coins at once.', reward: 20 },
    { id: 'richer', name: 'TREASURE HOUSE', desc: 'Have 500 coins at once.', reward: 100 },
    { id: 'jumper', name: 'LIKE A HART', desc: 'Leap 1000 times in all.', reward: 30 },
    { id: 'hacker', name: 'KEEN EYE', desc: 'Find the hidden thing.', reward: 50 },
    { id: 'all_normal', name: 'THE WHOLE PSALM', desc: 'Clear all 100 levels of Psalm 18.', reward: 150 },
    { id: 'all_secret', name: 'HIGH PLACES', desc: 'Clear all 10 hidden levels.', reward: 200 },
    { id: 'all_levels', name: 'FOR EVERMORE', desc: 'Clear all 110 levels.', reward: 500 },
];
