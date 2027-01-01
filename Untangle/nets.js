// Untangle: the twelve nets, from gentle to hard. A net is made from its seed, so it is the
// same every time. One with no `lines` is made by stackNet, which settles how many there are.
// The verses are from the King James Version, some of them shortened.
const NETS = [
    {
        name: 'Mending Nets', verse: 'In a ship with Zebedee their father, mending their nets; and he called them.', ref: 'Matthew 4:21',
        dots: 6, seed: 1337,
    },
    {
        name: 'Scarlet Thread', verse: 'Thou shalt bind this line of scarlet thread in the window.', ref: 'Joshua 2:18',
        dots: 7, lines: 10, seed: 2,
    },
    {
        name: 'Threefold Cord', verse: 'A threefold cord is not quickly broken.', ref: 'Ecclesiastes 4:12',
        dots: 9, lines: 13, seed: 1,
    },
    {
        name: 'Ribband of Blue', verse: 'Put upon the fringe of the borders a ribband of blue.', ref: 'Numbers 15:38',
        dots: 8, seed: 4242,
    },
    {
        name: 'Bands of Love', verse: 'I drew them with cords of a man, with bands of love.', ref: 'Hosea 11:4',
        dots: 11, lines: 17, seed: 1,
    },
    {
        name: 'Lengthened Cords', verse: 'Spare not, lengthen thy cords, and strengthen thy stakes.', ref: 'Isaiah 54:2',
        dots: 13, lines: 22, seed: 1,
    },
    {
        name: 'Wreathen Work', verse: 'And two chains of pure gold at the ends; of wreathen work shalt thou make them.', ref: 'Exodus 28:14',
        dots: 10, seed: 2718,
    },
    {
        name: 'All the Night', verse: 'We have toiled all the night, and have taken nothing: nevertheless at thy word I will let down the net.', ref: 'Luke 5:5',
        dots: 14, lines: 25, seed: 1,
    },
    {
        name: 'Curtains Coupled', verse: 'The five curtains shall be coupled together one to another.', ref: 'Exodus 26:3',
        dots: 12, seed: 31415,
    },
    {
        name: 'Checker Work', verse: 'And nets of checker work, and wreaths of chain work.', ref: '1 Kings 7:17',
        dots: 16, lines: 28, seed: 1,
    },
    {
        name: 'Right Side of the Ship', verse: 'Cast the net on the right side of the ship, and ye shall find.', ref: 'John 21:6',
        dots: 20, lines: 38, seed: 1,
    },
    {
        name: 'Not Broken', verse: 'And for all there were so many, yet was not the net broken.', ref: 'John 21:11',
        dots: 24, lines: 44, seed: 3,
    },
];
