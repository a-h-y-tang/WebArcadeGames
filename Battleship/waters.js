// A Draught of Fishes: the twelve waters. Verses are from the King James Version.
//
// size    squares along each side of a crew's half
// shoals  how many fish each shoal has, in one line
// rocks   squares where nothing lies and nobody can cast
// nets    casts a crew has in a turn
// eye     how often, from 0 to 1, the other crew casts at the best square it can work out

const WATERS = [
    {
        name: 'By the Sea', size: 8, shoals: [4, 3, 3, 2], rocks: 0, nets: 1, eye: 0,
        verse: 'Now as he walked by the sea of Galilee, he saw Simon and Andrew his brother casting a net into the sea: for they were fishers.',
        ref: 'Mark 1:16',
    },
    {
        name: 'Bethsaida', size: 8, shoals: [4, 3, 3, 2, 2], rocks: 0, nets: 1, eye: 0.1,
        verse: 'Now Philip was of Bethsaida, the city of Andrew and Peter.',
        ref: 'John 1:44',
    },
    {
        name: 'Mending the Nets', size: 9, shoals: [4, 4, 3, 3, 2], rocks: 0, nets: 1, eye: 0.2,
        verse: 'And going on from thence, he saw other two brethren, James the son of Zebedee, and John his brother, in a ship with Zebedee their father, mending their nets; and he called them.',
        ref: 'Matthew 4:21',
    },
    {
        name: 'Capernaum', size: 10, shoals: [5, 4, 3, 3, 2], rocks: 0, nets: 1, eye: 0.3,
        verse: 'And leaving Nazareth, he came and dwelt in Capernaum, which is upon the sea coast, in the borders of Zabulon and Nephthalim.',
        ref: 'Matthew 4:13',
    },
    {
        name: 'The Other Side', size: 9, shoals: [4, 4, 3, 3, 2], rocks: 8, nets: 1, eye: 0.2,
        verse: 'And the same day, when the even was come, he saith unto them, Let us pass over unto the other side.',
        ref: 'Mark 4:35',
    },
    {
        name: 'The Great Calm', size: 9, shoals: [5, 4, 3, 2, 2], rocks: 10, nets: 1, eye: 0.3,
        verse: 'And he arose, and rebuked the wind, and said unto the sea, Peace, be still. And the wind ceased, and there was a great calm.',
        ref: 'Mark 4:39',
    },
    {
        name: 'Two Fishes', size: 10, shoals: [5, 4, 3, 3, 2], rocks: 12, nets: 1, eye: 0.4,
        verse: 'And they say unto him, We have here but five loaves, and two fishes.',
        ref: 'Matthew 14:17',
    },
    {
        name: 'The First Fish Up', size: 10, shoals: [5, 4, 3, 3, 2, 2], rocks: 14, nets: 1, eye: 0.5,
        verse: 'Go thou to the sea, and cast an hook, and take up the fish that first cometh up; and when thou hast opened his mouth, thou shalt find a piece of money.',
        ref: 'Matthew 17:27',
    },
    {
        name: 'Into the Deep', size: 10, shoals: [5, 4, 3, 3, 2], rocks: 0, nets: 2, eye: 0.3,
        verse: 'Now when he had left speaking, he said unto Simon, Launch out into the deep, and let down your nets for a draught.',
        ref: 'Luke 5:4',
    },
    {
        name: 'Both the Ships', size: 10, shoals: [5, 4, 4, 3, 3, 2], rocks: 0, nets: 2, eye: 0.4,
        verse: 'And they beckoned unto their partners, which were in the other ship, that they should come and help them. And they came, and filled both the ships, so that they began to sink.',
        ref: 'Luke 5:7',
    },
    {
        name: 'Of Every Kind', size: 10, shoals: [5, 4, 4, 3, 2, 2], rocks: 10, nets: 2, eye: 0.5,
        verse: 'Again, the kingdom of heaven is like unto a net, that was cast into the sea, and gathered of every kind.',
        ref: 'Matthew 13:47',
    },
    {
        name: 'The Right Side', size: 10, shoals: [5, 4, 4, 3, 3, 2], rocks: 14, nets: 2, eye: 0.6,
        verse: 'And he said unto them, Cast the net on the right side of the ship, and ye shall find. They cast therefore, and now they were not able to draw it for the multitude of fishes.',
        ref: 'John 21:6',
    },
];
