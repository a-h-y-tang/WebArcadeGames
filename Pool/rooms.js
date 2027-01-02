// 8-Ball Pool: the twelve rooms. Pockets narrow, the cloth runs faster or
// slower, and the players get better. Never touches the page.
//
//   friction  the drag of the cloth; less is faster
//   pocket    how near to a pocket a ball drops
//   skill     see think.js

const ROOMS = [
    {
        name: 'The Youth Room', rival: 'Toby', friction: 190, pocket: 23, cloth: '#1c6b4c',
        verse: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!', ref: 'Psalm 133:1',
        skill: { error: 0.075, tries: 0 },
    },
    {
        name: 'The Fellowship Hall', rival: 'Ruth', friction: 190, pocket: 22.5, cloth: '#1f5f8b',
        verse: 'A friend loveth at all times, and a brother is born for adversity.', ref: 'Proverbs 17:17',
        skill: { error: 0.055, tries: 0 },
    },
    {
        name: 'The Camp Lodge', rival: 'Caleb', friction: 230, pocket: 22, cloth: '#5b6a25',
        verse: 'Let thine eyes look right on, and let thine eyelids look straight before thee.', ref: 'Proverbs 4:25',
        skill: { error: 0.042, tries: 1 },
    },
    {
        name: 'The Choir Loft', rival: 'Hannah', friction: 190, pocket: 21.5, cloth: '#7a2f45',
        verse: 'Iron sharpeneth iron; so a man sharpeneth the countenance of his friend.', ref: 'Proverbs 27:17',
        skill: { error: 0.033, tries: 2 },
    },
    {
        name: 'The Mission House', rival: 'Silas', friction: 165, pocket: 21, cloth: '#1d6f73',
        verse: 'He that is slow to anger is better than the mighty.', ref: 'Proverbs 16:32',
        skill: { error: 0.026, tries: 3 },
    },
    {
        name: 'The Old Schoolroom', rival: 'Miriam', friction: 215, pocket: 20.5, cloth: '#3a4f8f',
        verse: 'Whatsoever thy hand findeth to do, do it with thy might.', ref: 'Ecclesiastes 9:10',
        skill: { error: 0.021, tries: 4 },
    },
    {
        name: 'The Lakeside Cabin', rival: 'Andrew', friction: 150, pocket: 20, cloth: '#1b5a7a',
        verse: 'A soft answer turneth away wrath.', ref: 'Proverbs 15:1',
        skill: { error: 0.017, tries: 5 },
    },
    {
        name: 'The Seamen’s Mission', rival: 'Priscilla', friction: 190, pocket: 19.5, cloth: '#27456b',
        verse: 'In lowliness of mind let each esteem other better than themselves.', ref: 'Philippians 2:3',
        skill: { error: 0.0135, tries: 6 },
    },
    {
        name: 'The Parsonage', rival: 'Barnabas', friction: 230, pocket: 19, cloth: '#73402b',
        verse: 'Be kindly affectioned one to another with brotherly love; in honour preferring one another.', ref: 'Romans 12:10',
        skill: { error: 0.0105, tries: 7 },
    },
    {
        name: 'The Retreat House', rival: 'Naomi', friction: 170, pocket: 18.5, cloth: '#4f3b78',
        verse: 'Let us run with patience the race that is set before us.', ref: 'Hebrews 12:1',
        skill: { error: 0.008, tries: 8 },
    },
    {
        name: 'The Bell Tower', rival: 'Gideon', friction: 145, pocket: 18, cloth: '#30545a',
        verse: 'The thoughts of the diligent tend only to plenteousness.', ref: 'Proverbs 21:5',
        skill: { error: 0.006, tries: 10 },
    },
    {
        name: 'The Great Hall', rival: 'Lydia', friction: 190, pocket: 17.5, cloth: '#8a2f2f',
        verse: 'And every man that striveth for the mastery is temperate in all things.', ref: '1 Corinthians 9:25',
        skill: { error: 0.004, tries: 12 },
    },
];

/** The table two people share: the one this game has always had. */
const DUO = { name: 'Two players', friction: 190, pocket: 19, cloth: '#176045' };
