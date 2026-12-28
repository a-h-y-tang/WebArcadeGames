'use strict';
// Walk Together: the twelve roads, in the order the Bible tells them. The words
// are from the King James Version. `goals` are the points you and the friend need.

const ROADS = [
    { pair: 'Abraham and Isaac', place: 'to Moriah', ref: 'Genesis 22:8', rule: 'draw', level: 1, goals: [30, 40],
        verse: 'So they went both of them together.' },
    { pair: 'Moses and Aaron', place: 'to the mount of God', ref: 'Exodus 4:27', rule: 'draw', level: 1, goals: [40, 50],
        verse: 'And he went, and met him in the mount of God, and kissed him.' },
    { pair: 'Joshua and Caleb', place: 'to the land of promise', ref: 'Numbers 14:8', rule: 'draw', level: 2, goals: [40, 60],
        verse: 'If the LORD delight in us, then he will bring us into this land, and give it us.' },
    { pair: 'Ruth and Naomi', place: 'to Bethlehem', ref: 'Ruth 1:16', rule: 'fives', level: 1, goals: [60, 60],
        verse: 'Whither thou goest, I will go; and where thou lodgest, I will lodge.' },
    { pair: 'David and Jonathan', place: 'to the field', ref: '1 Samuel 20:11', rule: 'draw', level: 2, goals: [50, 60],
        verse: 'Come, and let us go out into the field.' },
    { pair: 'Elijah and Elisha', place: 'to the Jordan', ref: '2 Kings 2:6', rule: 'block', level: 1, goals: [50, 60],
        verse: 'And they two went on.' },
    { pair: 'Mary and Elisabeth', place: 'to the hill country', ref: 'Luke 1:39', rule: 'fives', level: 2, goals: [60, 75],
        verse: 'And Mary arose in those days, and went into the hill country with haste.' },
    { pair: 'Cleopas and his friend', place: 'to Emmaus', ref: 'Luke 24:15', rule: 'draw', level: 3, goals: [50, 65],
        verse: 'Jesus himself drew near, and went with them.' },
    { pair: 'Peter and John', place: 'to the temple', ref: 'Acts 3:1', rule: 'block', level: 2, goals: [50, 60],
        verse: 'Now Peter and John went up together into the temple at the hour of prayer.' },
    { pair: 'Philip and the Ethiopian', place: 'to Gaza', ref: 'Acts 8:31', rule: 'fives', level: 3, goals: [70, 90],
        verse: 'And he desired Philip that he would come up and sit with him.' },
    { pair: 'Barnabas and Saul', place: 'to Cyprus', ref: 'Acts 13:2', rule: 'block', level: 3, goals: [60, 70],
        verse: 'Separate me Barnabas and Saul for the work whereunto I have called them.' },
    { pair: 'Paul and Silas', place: 'to Philippi', ref: 'Acts 16:25', rule: 'fives', level: 3, goals: [100, 115],
        verse: 'And at midnight Paul and Silas prayed, and sang praises unto God.' },
];

const RULE_TEXT = {
    draw: 'If nothing fits, draw from the pile until something does.',
    block: 'Nothing is drawn on this road. If nothing fits, you pass.',
    fives: 'Counting fives: whenever the two ends add up to 5, 10, 15 or 20, whoever laid the bone scores that at once. A double at an end counts both halves.',
};

const MAX_TRIES = 3;

/** Tries given back for finishing a road: one at every third. */
const gift = (road) => (road % 3 === 0 ? 1 : 0);

/** What winning a road pays: more for later ones, and for being well ahead. */
const payFor = (road, [you, friend]) => 100 + 20 * road + 2 * Math.max(0, you - friend);
