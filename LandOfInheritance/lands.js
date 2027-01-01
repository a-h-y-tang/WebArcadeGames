// Land of Inheritance: the twelve lands, in the order of Joshua 13 to 19.
//
// size: squares along a side. most: squares in the largest field.
// towns: names for the fields, from the chapters that give out the land. If a land has
// more fields than names, the rest belong to "a family of" the tribe.

const LANDS = [
    {
        name: 'Reuben',
        verse: 'This was the inheritance of the children of Reuben after their families, the cities and the villages thereof.',
        ref: 'Joshua 13:23',
        size: 7,
        most: 6,
        towns: ['Heshbon', 'Dibon', 'Medeba', 'Aroer', 'Jahaza', 'Sibmah', 'Mephaath', 'Kedemoth', 'Kirjathaim', 'Beth-peor', 'Bamoth-baal', 'Zareth-shahar', 'Ashdoth-pisgah', 'Beth-jeshimoth', 'Beth-baal-meon'],
    },
    {
        name: 'Gad',
        verse: 'Blessed be he that enlargeth Gad.',
        ref: 'Deuteronomy 33:20',
        size: 7,
        most: 6,
        towns: ['Jazer', 'Aroer', 'Rabbah', 'Heshbon', 'Betonim', 'Debir', 'Succoth', 'Zaphon', 'Mahanaim', 'Beth-aram', 'Beth-nimrah', 'Ramath-mizpeh'],
    },
    {
        name: 'Judah',
        verse: 'Now therefore give me this mountain, whereof the LORD spake in that day.',
        ref: 'Joshua 14:12',
        size: 7,
        most: 6,
        towns: ['Hebron', 'Debir', 'Lachish', 'Libnah', 'Adullam', 'Azekah', 'Keilah', 'Mareshah', 'Eglon', 'Jarmuth', 'Maon', 'Carmel', 'Ziph', 'Jezreel', 'En-gedi'],
    },
    {
        name: 'Ephraim',
        verse: 'If thou be a great people, then get thee up to the wood country, and cut down for thyself there.',
        ref: 'Joshua 17:15',
        size: 8,
        most: 8,
        towns: ['Shechem', 'Gezer', 'Ataroth', 'Naarath', 'Tappuah', 'Janohah', 'Archi', 'Shiloh', 'Japhleti', 'Kibzaim', 'Kanah', 'Luz', 'Michmethah', 'Beth-horon', 'Jericho', 'Gaash', 'Taanath-shiloh', 'Timnath-serah', 'Ataroth-addar'],
    },
    {
        name: 'Manasseh',
        verse: 'Therefore according to the commandment of the LORD he gave them an inheritance among the brethren of their father.',
        ref: 'Joshua 17:4',
        size: 8,
        most: 8,
        towns: ['Abiezer', 'Helek', 'Asriel', 'Shechem', 'Hepher', 'Shemida', 'Mahlah', 'Noah', 'Hoglah', 'Milcah', 'Tirzah', 'Dor', 'Endor', 'Ibleam', 'Taanach', 'Megiddo', 'Beth-shean', 'Machir', 'Gilead', 'Bashan'],
    },
    {
        name: 'Benjamin',
        verse: 'The beloved of the LORD shall dwell in safety by him.',
        ref: 'Deuteronomy 33:12',
        size: 9,
        most: 8,
        towns: ['Jericho', 'Bethel', 'Gibeon', 'Ramah', 'Beeroth', 'Mizpeh', 'Keziz', 'Zemaraim', 'Avim', 'Parah', 'Ophrah', 'Ophni', 'Gaba', 'Chephirah', 'Mozah', 'Rekem', 'Irpeel', 'Taralah', 'Zelah', 'Eleph', 'Jebusi', 'Gibeath', 'Kirjath', 'Beth-hoglah', 'Beth-arabah'],
    },
    {
        name: 'Simeon',
        verse: 'The part of the children of Judah was too much for them: therefore the children of Simeon had their inheritance within the inheritance of them.',
        ref: 'Joshua 19:9',
        size: 9,
        most: 8,
        towns: ['Sheba', 'Moladah', 'Balah', 'Azem', 'Eltolad', 'Bethul', 'Hormah', 'Ziklag', 'Ain', 'Remmon', 'Ether', 'Ashan', 'Sharuhen', 'Beer-sheba', 'Ramath', 'Hazar-shual', 'Hazar-susah', 'Beth-lebaoth', 'Beth-marcaboth', 'Baalath-beer'],
    },
    {
        name: 'Zebulun',
        verse: 'Rejoice, Zebulun, in thy going out; and, Issachar, in thy tents.',
        ref: 'Deuteronomy 33:18',
        size: 9,
        most: 9,
        towns: ['Sarid', 'Maralah', 'Daberath', 'Japhia', 'Neah', 'Kattath', 'Nahallal', 'Shimron', 'Idalah', 'Hannathon', 'Dabbasheth', 'Jokneam', 'Kartah', 'Dimnah', 'Beth-lehem', 'Chisloth-tabor', 'Gittah-hepher', 'Ittah-kazin', 'Remmon-methoar', 'Jiphthah-el'],
    },
    {
        name: 'Issachar',
        verse: 'He saw that rest was good, and the land that it was pleasant.',
        ref: 'Genesis 49:15',
        size: 10,
        most: 9,
        towns: ['Jezreel', 'Shunem', 'Tabor', 'Abez', 'Remeth', 'Kishion', 'Rabbith', 'Shihon', 'Haphraim', 'Chesulloth', 'Anaharath', 'En-gannim', 'En-haddah', 'Beth-pazzez', 'Shahazimah', 'Beth-shemesh', 'Dabareh', 'Jarmuth'],
    },
    {
        name: 'Asher',
        verse: 'Let him be acceptable to his brethren, and let him dip his foot in oil.',
        ref: 'Deuteronomy 33:24',
        size: 10,
        most: 9,
        towns: ['Helkath', 'Hali', 'Beten', 'Achshaph', 'Amad', 'Misheal', 'Carmel', 'Neiel', 'Cabul', 'Hebron', 'Rehob', 'Hammon', 'Kanah', 'Zidon', 'Ramah', 'Tyre', 'Hosah', 'Achzib', 'Ummah', 'Aphek', 'Alammelech', 'Beth-dagon', 'Beth-emek', 'Shihor-libnath', 'Abdon', 'Jiphthah-el'],
    },
    {
        name: 'Naphtali',
        verse: 'O Naphtali, satisfied with favour, and full with the blessing of the LORD: possess thou the west and the south.',
        ref: 'Deuteronomy 33:23',
        size: 11,
        most: 9,
        towns: ['Heleph', 'Allon', 'Adami', 'Nekeb', 'Jabneel', 'Lakum', 'Hukkok', 'Ziddim', 'Zer', 'Hammath', 'Rakkath', 'Chinnereth', 'Adamah', 'Ramah', 'Hazor', 'Kedesh', 'Edrei', 'Iron', 'Horem', 'En-hazor', 'Migdal-el', 'Beth-anath', 'Zaanannim', 'Aznoth-tabor', 'Beth-shemesh', 'Hammoth-dor', 'Kartan'],
    },
    {
        name: 'Dan',
        verse: 'They had made an end of dividing the land for inheritance by their coasts.',
        ref: 'Joshua 19:49',
        size: 11,
        most: 9,
        towns: ['Zorah', 'Eshtaol', 'Ajalon', 'Jethlah', 'Elon', 'Ekron', 'Eltekeh', 'Baalath', 'Jehud', 'Thimnathah', 'Gibbethon', 'Shaalabbin', 'Ir-shemesh', 'Bene-berak', 'Gath-rimmon', 'Me-jarkon', 'Rakkon', 'Japho', 'Leshem'],
    },
];
