// Temple Stones: the twenty courses, from the foundation to the dedication of
// Solomon's temple. Each is [name, note]; the notes retell the verse they cite.

const COURSE_LIST = [
    ['Foundation Stones', 'Great, costly, hewn stones were laid for the foundation of the house. (1 Kings 5:17)'],
    ['Quarry Gate', 'The stones were made ready at the quarry, so no hammer was heard at the house. (1 Kings 6:7)'],
    ['Cedar Beams', 'Solomon roofed the house with beams and planks of cedar. (1 Kings 6:9)'],
    ['Outer Court', 'He made the court of the priests and the great court, with bronze doors. (2 Chronicles 4:9)'],
    ['Bronze Sea', 'The round basin of cast metal stood on twelve bronze oxen. (1 Kings 7:25)'],
    ['Pillar Jachin', 'The pillar set up on the south side of the porch was named Jachin. (1 Kings 7:21)'],
    ['Pillar Boaz', 'The pillar set up on the north side of the porch was named Boaz. (1 Kings 7:21)'],
    ['Great Court', 'It was walled with three rows of hewn stone and a row of cedar beams. (1 Kings 7:12)'],
    ['Olive Doors', 'The doors were carved with cherubim, palm trees and open flowers. (1 Kings 6:32)'],
    ['Holy Place', 'The hall in front of the inner room was forty cubits long. (1 Kings 6:17)'],
    ['Gold Overlay', 'The whole house was overlaid with gold, until all of it was finished. (1 Kings 6:22)'],
    ['Cherubim Wings', 'The wings of the two cherubim touched each other in the middle of the house. (1 Kings 6:27)'],
    ['Lampstands', 'Ten golden lampstands stood there, five on the right and five on the left. (1 Kings 7:49)'],
    ['Table of Bread', 'The bread of the Presence was set out on a table of gold. (1 Kings 7:48)'],
    ['Altar of Incense', 'An altar of cedar was overlaid with gold. (1 Kings 6:20)'],
    ['Veil of Blue', 'The veil was woven of blue, purple and crimson, with cherubim worked on it. (2 Chronicles 3:14)'],
    ['Most Holy Place', 'The inner room was made ready for the ark of the covenant. (1 Kings 6:19)'],
    ['Ark Brought Up', 'The priests brought the ark to its place, under the wings of the cherubim. (1 Kings 8:6)'],
    ['Dedication Feast', 'Solomon and all Israel kept the feast together before the Lord. (1 Kings 8:65)'],
    ['Glory Fills the House', 'The glory of the Lord filled the house, and the priests could not stand to minister. (1 Kings 8:11)'],
];

const COURSES = COURSE_LIST.map(([name]) => name);
const NOTES = COURSE_LIST.map(([, note]) => note);
const MAX_LEVEL = COURSES.length;
const ROWS_PER_COURSE = 10;

const courseName = (level) => COURSES[Math.min(MAX_LEVEL, Math.max(1, level)) - 1];
const courseNote = (level) => NOTES[Math.min(MAX_LEVEL, Math.max(1, level)) - 1];
