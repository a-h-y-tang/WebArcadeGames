// Living Water: the twelve places. Each is a board of seven rows:
//   .  open ground        #  a stone, where no pipe can lie
//   p  a palm tree, worth points when the water passes it
//   > < ^ v  the rock, with the way the water leaves it
// `target` is how many pipes the water must fill, `wait` how long it takes to
// come and `pace` how long it takes through one pipe, both in milliseconds.

const PLACES = [
    {
        name: 'Eden', ref: 'Genesis 2:10', target: 8, wait: 20000, pace: 1300,
        verse: 'And a river went out of Eden to water the garden.',
        map: ['.........', '.........', '.........', '>........', '.........', '.........', '.........'],
    },
    {
        name: 'Beersheba', ref: 'Genesis 21:19', target: 9, wait: 20000, pace: 1260,
        verse: 'And God opened her eyes, and she saw a well of water.',
        map: ['....v....', '.........', '.........', '.........', '.........', '.........', '.........'],
    },
    {
        name: 'Rehoboth', ref: 'Genesis 26:22', target: 10, wait: 20000, pace: 1220,
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.',
        map: ['.........', '......#..', '..#......', '........<', '..#......', '......#..', '.........'],
    },
    {
        name: 'Marah', ref: 'Exodus 15:25', target: 11, wait: 20000, pace: 1180,
        verse: 'And the LORD shewed him a tree, which when he had cast into the waters, the waters were made sweet.',
        map: ['.........', '..p...p..', '.........', '....p....', '.........', '..p...p..', '....^....'],
    },
    {
        name: 'Elim', ref: 'Exodus 15:27', target: 12, wait: 19000, pace: 1140,
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        map: ['>........', '...p.p...', '.#.....#.', '..p.p.p..', '.#.....#.', '...p.p...', '.........'],
    },
    {
        name: 'Horeb', ref: 'Exodus 17:6', target: 13, wait: 19000, pace: 1100,
        verse: 'Thou shalt smite the rock, and there shall come water out of it, that the people may drink.',
        map: ['.........', '.#.....#.', '.....p...', '..#.>.#..', '...p.....', '.#.....#.', '.........'],
    },
    {
        name: 'Kadesh', ref: 'Numbers 20:11', target: 14, wait: 19000, pace: 1060,
        verse: 'And the water came out abundantly, and the congregation drank, and their beasts also.',
        map: ['.....#...', '.p.......', '...#.....', '......#.<', '...#.....', '.p.......', '.....#...'],
    },
    {
        name: 'Jericho', ref: '2 Kings 2:21', target: 15, wait: 19000, pace: 1020,
        verse: 'Thus saith the LORD, I have healed these waters; there shall not be from thence any more death or barren land.',
        map: ['...v.....', '.......p.', '.##...##.', '.........', '.##...##.', '.p.......', '.........'],
    },
    {
        name: 'Gihon', ref: '2 Chronicles 32:30', target: 16, wait: 18000, pace: 980,
        verse: 'This same Hezekiah also stopped the upper watercourse of Gihon, and brought it straight down to the west side of the city of David.',
        map: ['........v', '..#..#...', '......#..', 'p...#....', '..#......', '.....#...', 'p........'],
    },
    {
        name: 'The Temple', ref: 'Ezekiel 47:9', target: 17, wait: 18000, pace: 940,
        verse: 'And every thing shall live whither the river cometh.',
        map: ['p.......p', '..#...#..', '.........', '>...#....', '.........', '..#...#..', 'p.......p'],
    },
    {
        name: 'Sychar', ref: 'John 4:14', target: 18, wait: 18000, pace: 900,
        verse: 'But whosoever drinketh of the water that I shall give him shall never thirst.',
        map: ['.........', '.#..p..#.', '...#.#...', '....^....', '...#.#...', '.#..p..#.', '.........'],
    },
    {
        name: 'The River of Life', ref: 'Revelation 22:1', target: 20, wait: 18000, pace: 860,
        verse: 'And he shewed me a pure river of water of life, clear as crystal, proceeding out of the throne of God and of the Lamb.',
        map: ['....v....', '..p...p..', '#.......#', '..p...p..', '#.......#', '..p...p..', '.........'],
    },
];
