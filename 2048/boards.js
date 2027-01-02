// 2048: the twelve boards. "." is a place for a tile and "#" is a stone.
// DESIGN.md says how the goals were chosen.

const BOARDS = [
    { id: 'classic', name: 'Classic', goal: 2048, shape: ['....', '....', '....', '....'] },
    { id: 'open', name: 'Open Field', goal: 512, shape: ['.....', '.....', '.....', '.....', '.....'] },
    { id: 'post', name: 'Middle Post', goal: 512, shape: ['.....', '.....', '..#..', '.....', '.....'] },
    { id: 'narrow', name: 'Narrow Lane', goal: 256, shape: ['...', '...', '...', '...', '...'] },
    { id: 'long', name: 'Long Hall', goal: 512, shape: ['......', '......', '......'] },
    { id: 'corners', name: 'Cut Corners', goal: 1024, shape: ['#...#', '.....', '.....', '.....', '#...#'] },
    { id: 'zigzag', name: 'Zigzag', goal: 512, shape: ['...##', '....#', '.....', '#....', '##...'] },
    { id: 'three', name: 'Three by Three', goal: 64, shape: ['...', '...', '...'] },
    { id: 'pillars', name: 'Four Pillars', goal: 256, shape: ['.....', '.#.#.', '.....', '.#.#.', '.....'] },
    { id: 'loose', name: 'Loose Stone', goal: 256, shape: ['....', '.#..', '....', '....'] },
    { id: 'rooms', name: 'Two Rooms', goal: 512, shape: ['..#..', '..#..', '.....', '..#..', '..#..'] },
    { id: 'ring', name: 'The Ring', goal: 64, shape: ['.....', '.###.', '.###.', '.###.', '.....'] },
].map((spec) => ({ ...spec, board: makeBoard(spec.shape) }));

const boardIndex = (id) => BOARDS.findIndex((b) => b.id === id);
