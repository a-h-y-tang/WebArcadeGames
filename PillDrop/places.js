// Balm in Gilead: the twelve places. A map is the bottom of the board:
//   o a hurt    O a deep hurt, soothed twice    # stone    . empty
// Colours are dealt afresh each time (see loadPlace in game.js).
// fall is how many seconds a pair takes to fall one row.

const PLACES = [
    {
        name: 'The Jericho Road', ref: 'Luke 10:34', fall: 0.8,
        note: 'The good Samaritan bound up a stranger’s wounds and took care of him',
        map: [
            '.o....o.',
            '...oo...',
            '.o....o.',
            '...oo...',
        ],
    },
    {
        name: 'The Spring at Jericho', ref: '2 Kings 2:21', fall: 0.75,
        note: 'Through Elisha the Lord healed the water, and the land was fruitful again',
        map: [
            '...oo...',
            '..o..o..',
            '.o.oo.o.',
            '..o..o..',
        ],
    },
    {
        name: 'The River Jordan', ref: '2 Kings 5:14', fall: 0.7,
        note: 'Naaman washed seven times and was made well',
        map: [
            'o.o.....',
            '.o.o....',
            '..o.o...',
            '...o.o..',
            '....o.o.',
            '.....o.o',
        ],
    },
    {
        name: 'Marah', ref: 'Exodus 15:25', fall: 0.65,
        note: 'The Lord made the bitter water sweet',
        map: [
            'o..oo..o',
            '.o....o.',
            'o.o..o.o',
            '..oooo..',
            '##....##',
        ],
    },
    {
        name: 'Shunem', ref: '2 Kings 4:35', fall: 0.6,
        note: 'Elisha prayed, and the boy opened his eyes',
        map: [
            '...oo...',
            '..o..o..',
            '.o.oo.o.',
            'o.o..o.o',
            '.o.##.o.',
            'o.o##o.o',
        ],
    },
    {
        name: 'Capernaum', ref: 'Mark 2:11', fall: 0.56,
        note: 'Four friends let a man down through the roof, and Jesus told him to get up and go home',
        map: [
            'o......o',
            '.O....O.',
            'o.o..o.o',
            '.o.oo.o.',
            'o.o..o.o',
            '...oo...',
        ],
    },
    {
        name: 'Bethesda', ref: 'John 5:8', fall: 0.52,
        note: 'Jesus healed a man who had been ill for thirty-eight years',
        map: [
            'o.o..o.o',
            '#.o..o.#',
            '#O.oo.O#',
            '#.o..o.#',
            '#o.oo.o#',
            '#.O..O.#',
        ],
    },
    {
        name: 'The Pool of Siloam', ref: 'John 9:7', fall: 0.48,
        note: 'A man born blind washed there, and came back seeing',
        map: [
            '.O.oo.O.',
            'o.o..o.o',
            '.o.oo.o.',
            'o.O..O.o',
            '.o.oo.o.',
            '..o..o..',
        ],
    },
    {
        name: 'Nain', ref: 'Luke 7:15', fall: 0.44,
        note: 'Jesus gave a widow back her son',
        map: [
            'o..OO..o',
            '.o....o.',
            'o.O..O.o',
            '.o.oo.o.',
            'o.o..o.o',
            '.O.oo.O.',
            'o.o..o.o',
        ],
    },
    {
        name: 'The Beautiful Gate', ref: 'Acts 3:8', fall: 0.41,
        note: 'A lame man went into the temple walking and leaping and praising God',
        map: [
            '.o.OO.o.',
            'o.o..o.o',
            '.O.oo.O.',
            'o.o..o.o',
            '#o.OO.o#',
            '#.o..o.#',
            '#O.oo.O#',
        ],
    },
    {
        name: 'Malta', ref: 'Acts 28:8', fall: 0.38,
        note: 'Paul prayed for a sick man, and soon the whole island was bringing its sick',
        map: [
            'o.O..O.o',
            '.o.oo.o.',
            'O.o..o.O',
            '.o.OO.o.',
            'o.o..o.o',
            '.O.oo.O.',
            'o.o..o.o',
            '.o.oo.o.',
        ],
    },
    {
        name: 'The River of Life', ref: 'Revelation 22:2', fall: 0.35,
        note: 'The leaves of the tree of life are for the healing of the nations',
        map: [
            '.O.oo.O.',
            'o.O..O.o',
            '.o.OO.o.',
            'O.o..o.O',
            '.o.oo.o.',
            'o.O..O.o',
            '.o.oo.o.',
            'O.o..o.O',
        ],
    },
];
