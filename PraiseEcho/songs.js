// Praise Echo: the instruments and the twelve songs.

// In reading order round the ring. `pitch` is in hertz; the six make a scale in
// which any two notes sound well together. Icons are drawn in a 64 by 64 box.
const INSTRUMENTS = [
    {
        name: 'Trumpet', colour: '#2fa866', pitch: 392.0, voice: 'brass',
        icon: '<path d="M4 29h34q12-1 18-13v32q-6-12-18-13H4z"/><path class="cut" d="M14 29v6M24 29v6"/>',
    },
    {
        name: 'Harp', colour: '#e0574f', pitch: 523.25, voice: 'string',
        icon: '<path class="line" d="M16 58V8c14 0 12 12 24 10 6-1 10 3 10 8L18 57M24 13v36M31 18v25M38 19v18M44 19v12"/>',
    },
    {
        name: 'Timbrel', colour: '#d9a021', pitch: 261.63, voice: 'drum',
        icon: '<circle class="line" cx="32" cy="32" r="21"/><circle cx="32" cy="32" r="13"/><circle cx="32" cy="10" r="5.5"/><circle cx="51" cy="21" r="5.5"/><circle cx="51" cy="43" r="5.5"/><circle cx="32" cy="54" r="5.5"/><circle cx="13" cy="43" r="5.5"/><circle cx="13" cy="21" r="5.5"/>',
    },
    {
        name: 'Bell', colour: '#4a82e0', pitch: 659.25, voice: 'bell',
        icon: '<path d="M29 8a3 3 0 0 1 6 0c10 2 14 11 14 21 0 9 3 13 7 17H8c4-4 7-8 7-17 0-10 4-19 14-21z"/><circle cx="32" cy="53" r="6"/>',
    },
    {
        name: 'Pipe', colour: '#9a63d8', pitch: 783.99, voice: 'pipe',
        icon: '<path d="M8 49 49 8l7 7-41 41z"/><path class="cut" d="M27 37h.1M34 30h.1M41 23h.1"/>',
    },
    {
        name: 'Cymbals', colour: '#1f9fae', pitch: 1046.5, voice: 'cymbal',
        icon: '<ellipse cx="22" cy="34" rx="9" ry="25" transform="rotate(-14 22 34)"/><ellipse cx="42" cy="34" rx="9" ry="25" transform="rotate(14 42 34)"/><path class="line" d="M20 33 8 28M44 33l12-5"/>',
    },
];

// pads: how many instruments play. from: the notes in the first melody.
// goal: the notes in the last. beat: milliseconds from one note to the next.
const SONGS = [
    { name: 'By the Red Sea', pads: 4, from: 1, goal: 4, beat: 640, ref: 'Exodus 15:1', verse: 'I will sing unto the LORD, for he hath triumphed gloriously.' },
    { name: 'Miriam’s Timbrel', pads: 4, from: 2, goal: 5, beat: 600, ref: 'Exodus 15:20', verse: 'And Miriam the prophetess… took a timbrel in her hand; and all the women went out after her with timbrels and with dances.' },
    { name: 'Deborah’s Song', pads: 4, from: 2, goal: 6, beat: 560, ref: 'Judges 5:3', verse: 'I, even I, will sing unto the LORD; I will sing praise to the LORD God of Israel.' },
    { name: 'Hannah’s Song', pads: 4, from: 3, goal: 7, beat: 520, ref: '1 Samuel 2:1', verse: 'My heart rejoiceth in the LORD, mine horn is exalted in the LORD.' },
    { name: 'David’s Harp', pads: 5, from: 3, goal: 6, beat: 520, ref: '1 Samuel 16:23', verse: 'David took an harp, and played with his hand: so Saul was refreshed, and was well.' },
    { name: 'The Ark Comes Home', pads: 5, from: 3, goal: 7, beat: 500, ref: '1 Chronicles 15:28', verse: 'Thus all Israel brought up the ark… with shouting, and with sound of the cornet, and with trumpets, and with cymbals.' },
    { name: 'As One', pads: 5, from: 4, goal: 8, beat: 480, ref: '2 Chronicles 5:13', verse: 'The trumpeters and singers were as one, to make one sound to be heard in praising and thanking the LORD.' },
    { name: 'Before the Army', pads: 5, from: 4, goal: 9, beat: 460, ref: '2 Chronicles 20:21', verse: 'Praise the LORD; for his mercy endureth for ever.' },
    { name: 'The Foundation Laid', pads: 6, from: 4, goal: 8, beat: 460, ref: 'Ezra 3:11', verse: 'And they sang together by course in praising and giving thanks unto the LORD; because he is good.' },
    { name: 'Mary’s Song', pads: 6, from: 4, goal: 9, beat: 440, ref: 'Luke 1:46–47', verse: 'My soul doth magnify the Lord, and my spirit hath rejoiced in God my Saviour.' },
    { name: 'At Midnight', pads: 6, from: 5, goal: 10, beat: 420, ref: 'Acts 16:25', verse: 'And at midnight Paul and Silas prayed, and sang praises unto God: and the prisoners heard them.' },
    // The first version of the game: four pads, from one note, for as long as it lasts.
    { name: 'While I Live', pads: 4, from: 1, goal: Infinity, beat: 460, ref: 'Psalm 146:2', verse: 'While I live will I praise the LORD: I will sing praises unto my God while I have any being.' },
];
