// Stained Glass Hop: the twelve windows, as data.
//
// shape:  one row of the pyramid each, from the top: '#' a pane, '.' a gap.
// glass:  the colours of the panes.
// coats:  how many landings light a pane.
// fades:  landing on a lit pane puts it out again.
// stones: the most stones about at once; one comes every `every` seconds.
// pace:   seconds from one hop of a stone to the next. The cat is a little slower.
// draughts, cat: whether they come at all.
// doves:  where the doves wait, as [row, place] just off the window.

const WINDOWS = [
    {
        name: 'First Light', ref: 'Genesis 1:3',
        verse: 'And God said, Let there be light: and there was light.',
        tip: 'Light every pane, and keep clear of the stones.',
        glass: ['#fbbf24', '#fde68a', '#f97316', '#fb7185', '#fcd34d'],
        shape: ['#', '##', '###', '####', '#####', '######', '#######'],
        coats: 1, fades: false, stones: 2, every: 2.8, pace: 0.86, draughts: false, cat: false, doves: [],
    },
    {
        name: 'The Rainbow', ref: 'Genesis 9:13',
        verse: 'I do set my bow in the cloud.',
        tip: 'Mind the gaps. A white dove beside the window will carry you to the top.',
        glass: ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'],
        shape: ['#', '##', '###', '####', '##.##', '##..##', '##...##'],
        coats: 1, fades: false, stones: 2, every: 2.6, pace: 0.82, draughts: false, cat: false, doves: [[4, 2]],
    },
    {
        name: 'The Burning Bush', ref: 'Exodus 3:2',
        verse: 'The bush burned with fire, and the bush was not consumed.',
        tip: 'Draughts blow panes out. They cannot hurt you: catch them.',
        glass: ['#f97316', '#ef4444', '#22c55e', '#facc15', '#15803d'],
        shape: ['#', '##', '###', '####', '#####', '.####.', '..###..'],
        coats: 1, fades: false, stones: 2, every: 2.5, pace: 0.79, draughts: true, cat: false, doves: [[3, -1]],
    },
    {
        name: 'The Pillar of Fire', ref: 'Exodus 13:21',
        verse: 'And by night in a pillar of fire, to give them light.',
        tip: 'Every pane here needs two landings.',
        glass: ['#fb923c', '#f43f5e', '#fde047', '#1d4ed8', '#7c3aed'],
        shape: ['#', '##', '###', '.##.', '.###.', '.####.', '..###..'],
        coats: 2, fades: false, stones: 2, every: 2.3, pace: 0.76, draughts: false, cat: false, doves: [[3, 0], [3, 3]],
    },
    {
        name: 'The Lampstand', ref: 'Exodus 25:37',
        verse: 'And thou shalt make the seven lamps thereof.',
        tip: 'The church cat gives chase. Take a dove, and it goes after the dove.',
        glass: ['#fcd34d', '#d97706', '#0ea5e9', '#fef08a', '#b45309'],
        shape: ['#', '##', '#.#', '####', '#.#.#', '######', '#.#.#.#'],
        coats: 1, fades: false, stones: 2, every: 2.2, pace: 0.73, draughts: false, cat: true, doves: [[2, -1], [2, 3], [2, 1]],
    },
    {
        name: 'A Lamp unto My Feet', ref: 'Psalm 119:105',
        verse: 'Thy word is a lamp unto my feet, and a light unto my path.',
        tip: 'A lit pane goes out if you land on it again, so choose your path.',
        glass: ['#2dd4bf', '#fbbf24', '#38bdf8', '#a3e635', '#0d9488'],
        shape: ['#', '##', '###', '#..#', '##.##', '.####.', '..###..'],
        coats: 1, fades: true, stones: 3, every: 2.0, pace: 0.7, draughts: false, cat: false, doves: [[3, 1], [3, 2]],
    },
    {
        name: 'The Star', ref: 'Matthew 2:10',
        verse: 'When they saw the star, they rejoiced with exceeding great joy.',
        tip: 'Draughts and the cat together.',
        glass: ['#e0f2fe', '#60a5fa', '#fde68a', '#6366f1', '#a5b4fc'],
        shape: ['#', '##', '###', '####', '.###.', '######', '##...##'],
        coats: 1, fades: false, stones: 3, every: 1.9, pace: 0.68, draughts: true, cat: true, doves: [[4, 0], [4, 4], [6, 3]],
    },
    {
        name: 'The City on a Hill', ref: 'Matthew 5:14',
        verse: 'Ye are the light of the world. A city that is set on an hill cannot be hid.',
        tip: 'Two landings a pane, on a full window, with the cat about.',
        glass: ['#f59e0b', '#a78bfa', '#f472b6', '#38bdf8', '#fde68a'],
        shape: ['#', '##', '###', '####', '#####', '######', '#######'],
        coats: 2, fades: false, stones: 3, every: 1.8, pace: 0.66, draughts: false, cat: true, doves: [[1, -1], [1, 2], [4, -1], [4, 5]],
    },
    {
        name: 'The Mountain', ref: 'Matthew 17:2',
        verse: 'His face did shine as the sun, and his raiment was white as the light.',
        tip: 'Four stones at once.',
        glass: ['#e2e8f0', '#fef9c3', '#bae6fd', '#c4b5fd', '#fde047'],
        shape: ['#', '##', '###', '#..#', '#####', '######', '#######'],
        coats: 1, fades: false, stones: 4, every: 1.5, pace: 0.64, draughts: true, cat: true, doves: [[3, -1], [3, 4], [3, 1]],
    },
    {
        name: 'Easter Morning', ref: 'Mark 16:2',
        verse: 'They came unto the sepulchre at the rising of the sun.',
        tip: 'Two landings a pane, and draughts to undo them.',
        glass: ['#fda4af', '#fdba74', '#fef08a', '#86efac', '#f9a8d4'],
        shape: ['#', '##', '###', '####', '#####', '##..##', '##...##'],
        coats: 2, fades: false, stones: 4, every: 1.5, pace: 0.62, draughts: true, cat: false, doves: [[3, -1], [3, 4], [5, 2]],
    },
    {
        name: 'Pentecost', ref: 'Acts 2:3',
        verse: 'And there appeared unto them cloven tongues like as of fire, and it sat upon each of them.',
        tip: 'Lit panes go out again here, with four stones about.',
        glass: ['#dc2626', '#f97316', '#fbbf24', '#fef3c7', '#b91c1c'],
        shape: ['#', '##', '#.#', '####', '#####', '#.##.#', '..#.#..'],
        coats: 1, fades: true, stones: 4, every: 1.4, pace: 0.6, draughts: false, cat: false, doves: [[2, 1], [2, -1], [2, 3], [5, 1]],
    },
    {
        name: 'The City of Light', ref: 'Revelation 21:23',
        verse: 'The glory of God did lighten it, and the Lamb is the light thereof.',
        tip: 'The last window, and everything at once.',
        glass: ['#34d399', '#60a5fa', '#f472b6', '#fde047', '#a78bfa', '#e2e8f0'],
        shape: ['#', '##', '###', '####', '#####', '######', '#######'],
        coats: 2, fades: false, stones: 4, every: 1.3, pace: 0.58, draughts: true, cat: true, doves: [[1, -1], [1, 2], [3, -1], [3, 4], [5, -1], [5, 6]],
    },
];
