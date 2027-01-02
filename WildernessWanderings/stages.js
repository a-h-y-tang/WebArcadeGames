// Wilderness Wanderings: the twelve camps, in the order of Numbers 33.
//
// size: cells along each side. loops: the share of dead ends opened into a second way
// round. bread, wells: how many lie on the way. standards: the four must be found
// before the camp opens. night: only what is near the company is lit.
// theme: colours, from THEMES in draw.js.

const STAGES = [
    { name: 'Succoth', size: 8, loops: 0, bread: 2, theme: 'sand',
        verse: 'And the children of Israel journeyed from Rameses to Succoth.', ref: 'Exodus 12:37' },
    { name: 'Etham', size: 9, loops: 0, bread: 3, theme: 'sand',
        verse: 'And they took their journey from Succoth, and encamped in Etham, in the edge of the wilderness.', ref: 'Exodus 13:20' },
    { name: 'The Red Sea', size: 9, loops: 0, bread: 2, night: true, theme: 'sea',
        verse: 'And the children of Israel went into the midst of the sea upon the dry ground.', ref: 'Exodus 14:22' },
    { name: 'Marah', size: 11, loops: 0.1, bread: 3, wells: 1, theme: 'clay',
        verse: 'And when he had cast into the waters, the waters were made sweet.', ref: 'Exodus 15:25' },
    { name: 'Elim', size: 12, loops: 0.1, bread: 3, wells: 3, theme: 'palm',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.', ref: 'Exodus 15:27' },
    { name: 'The Wilderness of Sin', size: 12, loops: 0.1, bread: 8, theme: 'sand',
        verse: 'This is the bread which the LORD hath given you to eat.', ref: 'Exodus 16:15' },
    { name: 'Rephidim', size: 14, loops: 0.15, bread: 4, wells: 2, theme: 'clay',
        verse: 'Thou shalt smite the rock, and there shall come water out of it, that the people may drink.', ref: 'Exodus 17:6' },
    { name: 'Sinai', size: 12, loops: 0.15, bread: 4, standards: true, theme: 'granite',
        verse: 'Every man of the children of Israel shall pitch by his own standard.', ref: 'Numbers 2:2' },
    { name: 'Hazeroth', size: 15, loops: 0.2, bread: 5, wells: 1, theme: 'sand',
        verse: 'And the people journeyed from Kibroth-hattaavah unto Hazeroth; and abode at Hazeroth.', ref: 'Numbers 11:35' },
    { name: 'Kadesh', size: 14, loops: 0.2, bread: 4, wells: 2, night: true, theme: 'clay',
        verse: 'We went through all that great and terrible wilderness, and we came to Kadesh-barnea.', ref: 'Deuteronomy 1:19' },
    { name: 'Mount Hor', size: 16, loops: 0.25, bread: 5, wells: 2, standards: true, theme: 'granite',
        verse: 'And they removed from Kadesh, and pitched in mount Hor, in the edge of the land of Edom.', ref: 'Numbers 33:37' },
    { name: 'The Plains of Moab', size: 18, loops: 0.25, bread: 6, wells: 3, standards: true, theme: 'palm',
        verse: 'And pitched in the plains of Moab by Jordan near Jericho.', ref: 'Numbers 33:48' },
];

/** The four standards the tribes camped under (Numbers 2). */
const STANDARDS = ['Judah', 'Reuben', 'Ephraim', 'Dan'];
