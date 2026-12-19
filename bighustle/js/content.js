/* Big Hustle: Christmas Bacchanal — content (board, items, powers, cards, news, missions)
   Everything here is fictional parody. All money is simulated game money (integer G$). */
'use strict';
(function (root) {
  const G = 1000; // helper: 5*G = G$5,000

  /* ---------------- Board: 28 stops around a stylised Guyana loop ----------------
     x,y are positions on the 1600x900 TV map. */
  const DISTRICTS = {
    bottom: { name: 'Bottom House', col: '#c98b4a' },
    comeup: { name: 'Come-Up', col: '#e0703a' },
    middle: { name: 'Middle-Class Pressure', col: '#3fa7d6' },
    commerce: { name: 'Commerce', col: '#d64161' },
    east: { name: 'East Coast Empire', col: '#7bc950' },
    bigman: { name: 'Big Man', col: '#b07cf0' },
    farm: { name: 'De Lil Farm', col: '#f5d375' },
    oil: { name: 'Oil Daddy', col: '#222' },
  };
  const BOARD = [
    { id: 'payday', name: 'PAYDAY', sub: 'Leh We Go', type: 'payday', ic: '💸', x: 150, y: 790 },
    { id: 'tigerbay', name: 'Tiger Bay', type: 'prop', d: 'bottom', price: 80 * G, x: 300, y: 805 },
    { id: 'card1', name: 'Bacchanal', type: 'card', ic: '🎴', x: 440, y: 815 },
    { id: 'albouys', name: 'Albouystown', type: 'prop', d: 'bottom', price: 90 * G, x: 580, y: 818 },
    { id: 'gpl', name: 'GPL', sub: 'Current Gone', type: 'gpl', ic: '💡', x: 720, y: 818 },
    { id: 'lapen', name: 'La Penitence', type: 'prop', d: 'bottom', price: 110 * G, x: 860, y: 815 },
    { id: 'stabroek', name: 'Stabroek Market', type: 'prop', d: 'commerce', price: 300 * G, x: 1000, y: 805 },
    { id: 'brickdam', name: 'Brickdam Lockup', sub: 'Just visiting', type: 'jail', ic: '🚔', x: 1140, y: 790 },
    { id: 'sophia', name: 'Sophia', type: 'prop', d: 'comeup', price: 150 * G, x: 1290, y: 760 },
    { id: 'regent', name: 'Regent Street', type: 'prop', d: 'commerce', price: 340 * G, x: 1420, y: 690 },
    { id: 'ruimveldt', name: 'South Ruimveldt', type: 'prop', d: 'comeup', price: 170 * G, x: 1480, y: 590 },
    { id: 'card2', name: 'Bacchanal', type: 'card', ic: '🎴', x: 1490, y: 490 },
    { id: 'carlot', name: 'Robb St Car Lot', type: 'carlot', ic: '🚗', x: 1470, y: 390 },
    { id: 'grove', name: 'Grove', type: 'prop', d: 'middle', price: 240 * G, x: 1420, y: 295 },
    { id: 'diamond', name: 'Diamond', type: 'prop', d: 'middle', price: 260 * G, x: 1330, y: 210 },
    { id: 'heroes', name: 'Heroes Highway', sub: 'Police Stop', type: 'police', ic: '🚨', x: 1200, y: 150 },
    { id: 'farm', name: 'De Lil Farm', sub: 'Long Creek', type: 'prop', d: 'farm', price: 900 * G, x: 1050, y: 120 },
    { id: 'seawall', name: 'Seawall Lime', type: 'party', ic: '🎤', x: 900, y: 105 },
    { id: 'montrose', name: 'Montrose', type: 'prop', d: 'east', price: 300 * G, x: 760, y: 100 },
    { id: 'gra', name: 'GRA', sub: 'Wants To See Yuh', type: 'gra', ic: '📑', x: 620, y: 102 },
    { id: 'monrepos', name: 'Mon Repos', type: 'prop', d: 'east', price: 330 * G, x: 480, y: 110 },
    { id: 'cjia', name: 'CJIA Airport', sub: 'Auntie Landing', type: 'airport', ic: '✈️', x: 345, y: 130 },
    { id: 'parliament', name: 'Parliament', sub: 'Budget Vote', type: 'parliament', ic: '🏛️', x: 225, y: 185 },
    { id: 'belair', name: 'Bel Air', type: 'prop', d: 'bigman', price: 450 * G, x: 130, y: 265 },
    { id: 'card3', name: 'Bacchanal', type: 'card', ic: '🎴', x: 90, y: 365 },
    { id: 'prado', name: 'Pradoville', type: 'prop', d: 'bigman', price: 520 * G, x: 80, y: 470 },
    { id: 'oil', name: 'Oil Block', sub: 'De Real Big Boss', type: 'prop', d: 'oil', price: 1600 * G, x: 95, y: 580 },
    { id: 'wantsee', name: 'Police Want To See You', type: 'gojail', ic: '👮', x: 115, y: 685 },
  ];
  const LEVELS = ['Bush Lot', 'Zinc Fence', 'Bottom House', 'Concrete Two-Storey', 'Apartment Complex', 'Mansion w/ Electric Gate'];
  const LEVEL_IC = ['🌿', '🚧', '🏚️', '🏠', '🏢', '🏰'];
  const RENT_MULT = [1, 2, 3.5, 6, 9, 13];

  /* ---------------- Item avatars + secret powers (powers are host-only) ---------------- */
  const TOKENS = [
    { id: 'beer', name: 'Cold Beer', vibe: 'Always ready for a lime' },
    { id: 'can', name: 'Rude Bwoy Can', vibe: 'Loud, sweet, slightly illegal energy' },
    { id: 'spliff', name: 'De Spliff', vibe: 'Very relaxed about deadlines' },
    { id: 'car212', name: 'Toyota 212', vibe: 'Sixteen years old, still running' },
    { id: 'minibus', name: 'Route Bus', vibe: 'Loud music, no brakes, plenty heart' },
    { id: 'slipper', name: 'Slipper', vibe: 'Mummy weapon of choice' },
    { id: 'chain', name: 'Gold Chain', vibe: 'Heavy. Bartica gold. Allegedly.' },
    { id: 'tank', name: 'Water Tank', vibe: 'Black, round and full of secrets' },
    { id: 'pot', name: 'Cook-up Pot', vibe: 'Feeds the whole village' },
    { id: 'barrel', name: 'Barrel', vibe: 'Packed in Brooklyn, opened with love' },
    { id: 'eggball', name: 'Egg Ball', vibe: 'Sour on top, no regrets' },
    { id: 'coconut', name: 'Coconut', vibe: 'Hard outside, sweet inside' },
    { id: 'generator', name: 'Generator', vibe: 'Coughs, then saves Christmas' },
    { id: 'cutlass', name: 'Cutlass', vibe: 'Backdam ready' },
    { id: 'granger', name: 'Granger Note', vibe: 'Nobody ever has change for it' },
    { id: 'ringlight', name: 'Ring Light', vibe: 'Facebook Live at all hours' },
    { id: 'pepperpot', name: 'Pepperpot', vibe: 'Better on day three' },
    { id: 'blackcake', name: 'Black Cake', vibe: 'Soaked since July' },
    { id: 'chair', name: 'Plastic Chair', vibe: 'Every lime, every wake, every wedding' },
    { id: 'shovel', name: 'Gold Shovel', vibe: 'Ribbon-cutting energy' },
  ];
  // hook: when the power may fire. fx: what it does. Two variants per item, one is drawn per match.
  const POWERS = {
    beer: [{ n: 'De Whole Table', hook: 'land', fx: 'all', amt: 10 * G, own: 25 * G, line: 'Drinks on the table! Everybody get a lil something.' },
           { n: 'Cold One On Me', hook: 'payday', fx: 'share', amt: 30 * G, amt2: 15 * G, line: 'Payday cold one: share it with a friend.' }],
    can: [{ n: 'Bai, Lemme Talk To You', hook: 'charge', fx: 'halve', b: 5 * G, line: 'Sweet-talked the bill down to half.' },
          { n: 'Energy Surge', hook: 'land', fx: 'payday', line: 'Too much energy: straight to PAYDAY.' }],
    spliff: [{ n: 'Everybody Forget', hook: 'charge', fx: 'cancel', b: 0, line: 'Everybody forget about the bill. Including the person who sent it.' },
             { n: 'Irie Vibes', hook: 'round', fx: 'all', amt: 8 * G, own: 15 * G, line: 'Vibes so irie the whole table get paid.' }],
    car212: [{ n: 'Ride-Share Hustle', hook: 'payday', fx: 'gift', amt: 40 * G, line: 'Hired out the 212 for a night. Profit!' },
             { n: 'Backdam Shortcut', hook: 'land', fx: 'payday', line: 'Took the backdam shortcut straight to PAYDAY.' }],
    minibus: [{ n: 'All Aboard', hook: 'land', fx: 'payday', line: 'Conductor shout "PAYDAY, PAYDAY, one more!" and off you go.' },
              { n: 'Conductor Collection', hook: 'round', fx: 'gift', amt: 35 * G, line: 'Collected every fare on the route. Nobody got change.' }],
    slipper: [{ n: 'Walk Free', hook: 'charge', fx: 'cancel', b: 5 * G, line: 'Slipped right out of that charge.' },
              { n: 'Slipper Discipline', hook: 'rent_in', fx: 'double_rent', line: 'Tenant saw the slipper and paid double.' }],
    chain: [{ n: 'Big Man Appearance', hook: 'payday', fx: 'clout', n: 3, amt: 30 * G, line: 'Walked in shining. The bank manager stood up.' },
            { n: 'Shine Bright', hook: 'land', fx: 'clout', n: 2, amt: 25 * G, line: 'The chain caught the light and the whole road stopped.' }],
    tank: [{ n: 'GWI Who?', hook: 'blackout', fx: 'immune', f: 5 * G, line: 'Tank full, pump on battery. Neighbours paying to fill buckets.' },
           { n: 'Rainwater Harvest', hook: 'round', fx: 'gift', amt: 30 * G, line: 'Rain fall, tank full, sold water to the whole street.' }],
    pot: [{ n: 'Whole Village Eating', hook: 'round', fx: 'all', amt: 10 * G, own: 20 * G, line: 'The pot grew to cartoon size. Everybody eating!' },
          { n: 'Cook-up Catering', hook: 'payday', fx: 'gift', amt: 45 * G, line: 'Catered a Christmas party. Paid in full, for once.' }],
    barrel: [{ n: 'Auntie Remember You', hook: 'payday', fx: 'share', amt: 40 * G, amt2: 10 * G, line: 'Auntie barrel reach! Share the leftovers with somebody.' },
             { n: 'Customs Release', hook: 'land', fx: 'gift', amt: 50 * G, line: 'Customs released the barrel with no questions. A Christmas miracle.' }],
    eggball: [{ n: 'Snack Attack', hook: 'land', fx: 'gift', amt: 30 * G, line: 'Opened a snack stall on the spot. Sold out in minutes.' },
              { n: 'Egg Ball Empire', hook: 'rent_in', fx: 'double_rent', line: 'Your tenant bought egg balls. Double money.' }],
    coconut: [{ n: 'Coconut Water Cure', hook: 'charge', fx: 'rebate', b: 10 * G, line: 'Paid it, then got it all back plus a lil extra.' },
              { n: 'Fall From De Tree', hook: 'round', fx: 'debt_wipe', amt: 60 * G, line: 'A coconut fell and paid off your debts. Do not ask how.' }],
    generator: [{ n: 'Current Come Back', hook: 'blackout', fx: 'immune', f: 7500, line: 'Generator coughed to life. Selling power to the neighbours.' },
                { n: 'Power Broker', hook: 'payday', fx: 'gift', amt: 40 * G, line: 'Rented the generator to a wedding. Big money.' }],
    cutlass: [{ n: 'Clear De Bush', hook: 'land', fx: 'upgrade', amt: 30 * G, line: 'Cleared the bush in one afternoon. Free upgrade!' },
              { n: 'Backdam Harvest', hook: 'payday', fx: 'gift', amt: 35 * G, line: 'Harvest came in early. Market people paying cash.' }],
    granger: [{ n: 'No Change Available', hook: 'charge', fx: 'rebate', b: 5 * G, line: 'Nobody had change. You walked away with your money AND a rebate.' },
              { n: 'Grangers Raining', hook: 'round', fx: 'all', amt: 5 * G, own: 30 * G, line: 'Grangers raining from the sky! Most landed on you.' }],
    ringlight: [{ n: 'Live Right Now', hook: 'land', fx: 'clout', n: 3, amt: 20 * G, line: 'Went live. 4,000 viewers. One sponsor.' },
                { n: 'Brand Deal', hook: 'payday', fx: 'gift', amt: 45 * G, line: 'A brand paid you in money, not exposure. Historic.' }],
    pepperpot: [{ n: 'Pepperpot Diplomacy', hook: 'xmas', fx: 'cancel', b: 15 * G, line: 'Fed them pepperpot. They forgot the bill.' },
                { n: 'Christmas Morning Plate', hook: 'round', fx: 'all', amt: 7500, own: 20 * G, line: 'Christmas morning plates for the whole table!' }],
    blackcake: [{ n: 'Christmas Miracle', hook: 'xmas', fx: 'cancel', b: 10 * G, line: 'One slice of black cake and the Christmas bill vanished.' },
                { n: 'Soaked In Rum', hook: 'land', fx: 'share', amt: 30 * G, amt2: 10 * G, line: 'Sold a soaked cake for big money. Share a slice?' }],
    chair: [{ n: 'Front Row Seat', hook: 'rent_in', fx: 'double_rent', line: 'You had the best seat in the house. Rent doubled.' },
            { n: 'Chair Claim', hook: 'round', fx: 'gift', amt: 30 * G, line: 'Rented out chairs to three wakes and a wedding.' }],
    shovel: [{ n: 'Strike Gold In Bartica', hook: 'land', fx: 'gift', amt: 60 * G, line: 'One dig and gold everywhere. Bartica real.' },
             { n: 'Ribbon Cutting', hook: 'round', fx: 'upgrade', amt: 40 * G, line: 'Cut a ribbon on an unfinished project. It finished itself.' }],
  };

  /* ---------------- Vehicles ---------------- */
  const VEHICLES = [
    { id: 'vitz', name: 'Toyota Vitz', price: 250 * G, clout: 1, hustle: 8 * G, ic: '🚗', tint: false },
    { id: 't212', name: 'Toyota 212', price: 380 * G, clout: 2, hustle: 12 * G, ic: '🚙', tint: false },
    { id: 'hilux', name: 'Hilux', price: 650 * G, clout: 3, hustle: 18 * G, ic: '🛻', tint: true },
    { id: 'cruiser', name: 'Black Land Cruiser', price: 1100 * G, clout: 5, hustle: 25 * G, ic: '🚐', tint: true },
  ];

  /* ---------------- Bacchanal deck ----------------
     k: pay | get | choice | allpay | allget | collect | move | call
     acct: which account a charge hits first. tag xmas = Christmas expense. */
  const CARDS = [
    { id: 'mystery', k: 'pay', t: 'Mystery Bank Charge', x: 'Bank of Bacchanal took G$7,500 for "adjustments". Nobody know what adjust.', a: 7500, acct: 'bank', dispute: .45, ic: '🏦' },
    { id: 'curtain', k: 'pay', t: 'Curtain Change', x: 'Mummy say the curtains must change before Christmas. Regent Street took G$25,000.', a: 25 * G, tag: 'xmas', ic: '🪟' },
    { id: 'paint', k: 'pay', t: 'Paint De House Dec 23rd', x: 'The painter came on the 23rd. Of course he charged double.', a: 30 * G, tag: 'xmas', ic: '🖌️' },
    { id: 'pepperinf', k: 'pay', t: 'Pepperpot Inflation', x: 'Casareep, beef and pepper cost more than your first car. G$18,000.', a: 18 * G, tag: 'xmas', ic: '🌶️' },
    { id: 'bonus', k: 'get', t: 'Christmas Bonus', x: 'Boss paid the bonus: ten Grangers! G$50,000.', a: 50 * G, ic: '🎁' },
    { id: 'grant', k: 'get', t: 'Cash Grant Reach', x: 'The cash grant land in the account. Creditors already calling.', a: 100 * G, acct: 'bank', ic: '💰' },
    { id: 'pickpocket', k: 'pay', t: 'Stabroek Pickpocket', x: 'A man bounce you by the clock and your cash gone. G$10,000 from CASH.', a: 10 * G, acct: 'cashonly', ic: '👜' },
    { id: 'mmgpending', k: 'pay', t: 'MMG Pending', x: 'Your MMG transfer stuck on "pending" since Tuesday. G$12,000 in limbo, gone for now.', a: 12 * G, acct: 'mmg', ic: '📱' },
    { id: 'mechanic', k: 'call', who: 'Mechanic Dwayne', ic: '🔧', t: 'Mechanic Calling', x: '"Boss, I find a second problem while I was fixing the first one."', opts: [{ l: 'Fix it (G$20,000)', pay: 20 * G, clout: 0, msg: 'Fixed. He says there might be a third problem.' }, { l: 'Drive it as-is', chance: .5, pay: 35 * G, msg: 'It broke down on the East Bank. Tow + repair: G$35,000.', ok: 'It held up. Dwayne is disappointed.' }] },
    { id: 'contractor', k: 'pay', t: 'Contractor Say Friday', x: 'Contractor promised Friday. Year not specified. Deposit gone: G$20,000.', a: 20 * G, ic: '👷' },
    { id: 'hamdip', k: 'collect', t: 'Ham Diplomacy', x: 'You brought the ham. Everybody owes you G$5,000.', a: 5 * G, tag: 'xmas', ic: '🍖' },
    { id: 'secret', k: 'allpay', t: 'Secret Santa Mismatch', x: 'Everybody bought for the wrong person. Every player pays G$5,000.', a: 5 * G, tag: 'xmas', ic: '🎅' },
    { id: 'blackout', k: 'blackout', t: 'Christmas Morning Blackout', x: 'GPL took the current on Christmas morning. Food spoiling everywhere.', ic: '🔌' },
    { id: 'gwi', k: 'pay', t: 'GWI: Three Drops & A Bill', x: 'Three drops of water came out the pipe. The bill came full. G$8,000.', a: 8 * G, ic: '🚰' },
    { id: 'fb', k: 'get', t: 'Facebook Marketplace', x: 'Sold the old fridge "slightly used" on Facebook. G$22,000 cash.', a: 22 * G, acct: 'cash', ic: '🧊' },
    { id: 'goodmorning', k: 'get', t: 'WhatsApp Good Morning', x: 'You forwarded 46 good-morning pictures. Auntie sent G$10,000 for being "a good child".', a: 10 * G, acct: 'mmg', ic: '🌅' },
    { id: 'cousin', k: 'call', who: 'Unemployed Cousin', ic: '🙃', t: 'Cousin Calling', x: '"Cuz, lend me G$15,000 till Friday nah?"', opts: [{ l: 'Lend it', pay: 15 * G, clout: 1, chance: .5, back: 25 * G, msg: 'He never paid. You are now "the rich one".', ok: 'He paid back G$25,000! Nobody believes you.' }, { l: 'Pretend line bad', clout: -1, msg: '"Hello? Hello? Yuh breaking up." Classic.' }] },
    { id: 'pastor', k: 'call', who: 'Pastor', ic: '⛪', t: 'Pastor Calling', x: '"Just one last point about the building fund..."', opts: [{ l: 'Give G$10,000', pay: 10 * G, clout: 2, msg: 'Your name will be read at the front. Twice.' }, { l: 'Promise next week', clout: -1, msg: 'The whole congregation heard about it by Sunday.' }] },
    { id: 'gra2', k: 'choice', t: 'GRA Letter', ic: '📑', x: 'A brown envelope from GRA: "provisional assessment" of G$30,000.', opts: [{ l: 'Pay G$30,000', pay: 30 * G, msg: 'Paid. They lost the receipt.' }, { l: 'Contest it', chance: .5, pay: 55 * G, msg: 'They found more paperwork. G$55,000.', ok: 'Officer on lunch for three weeks. Case closed!' }] },
    { id: 'loanok', k: 'get', t: 'Lotto Lil Win', x: 'Played the number from your dream. Small win: G$35,000.', a: 35 * G, acct: 'cash', ic: '🎟️' },
    { id: 'police', k: 'move', to: 'wantsee', t: 'Voice Note Forwarded', x: 'Your voice note reach the wrong group chat. Police want to see you.', ic: '🎙️' },
    { id: 'gopay', k: 'move', to: 'payday', t: 'Minibus To PAYDAY', x: 'Conductor drag you on a route bus straight to PAYDAY.', ic: '🚌' },
    { id: 'seawallmove', k: 'move', to: 'seawall', t: 'Lime Call', x: 'The boys calling you to the seawall. Now now.', ic: '🌊' },
    { id: 'boxing', k: 'allget', t: 'Boxing Day Leftovers', x: 'Leftovers everywhere! Every player sells a plate: +G$5,000.', a: 5 * G, tag: 'xmas', ic: '🍱' },
    { id: 'diaspora', k: 'get', t: 'Overseas Cousin', x: 'Cousin from Queens visiting with a fake accent and real US dollars. G$40,000.', a: 40 * G, ic: '🗽' },
    { id: 'pothole', k: 'pay', t: 'Pothole Suspension', x: 'Hit a pothole the size of a swimming pool. Suspension repair G$15,000.', a: 15 * G, ic: '🕳️' },
    { id: 'family', k: 'pay', t: 'Family Gift Requests', x: 'Every niece and nephew sent a list. G$25,000 in gifts.', a: 25 * G, tag: 'xmas', ic: '🧸' },
    { id: 'oildisc', k: 'oilbonus', t: 'Another Oil Discovery', x: 'Another discovery offshore! Whoever owns the Oil Block collects G$60,000. Everybody else gets a press release.', a: 60 * G, ic: '🛢️' },
    { id: 'farmsign', k: 'choice', t: 'Is Not A Ranch!', ic: '🐄', x: 'A drone flew over your yard. Do you call it a "lil farm"?', opts: [{ l: 'Call it a lil farm', clout: 2, msg: 'Press conference held. Cows unavailable for comment.' }, { l: 'Pay surveyor G$10,000', pay: 10 * G, clout: 0, msg: 'Survey says 60 acres. The drone says 115. Your neighbour says 150.' }] },
    { id: 'auntiecall', k: 'airport', t: 'Auntie Calling', ic: '✈️', x: 'Auntie land at CJIA with luggage.' },
  ];

  /* ---------------- Airport calls ---------------- */
  const AIRPORT = { who: 'Auntie from Florida', x: '"I land already! I got six suitcase, two barrel and Uncle Ravi with me. Yuh coming fuh we, right?"', opts: [{ l: 'Go pick them up (G$12,000 taxi)', pay: 12 * G, chance: .6, back: 45 * G, ok: 'Auntie opened a barrel right there: G$45,000 of goods!', msg: 'Auntie forgot the barrel in Miami. You paid the taxi for nothing.' }, { l: '"I working, take a bus"', clout: -2, msg: 'Auntie posted about you on Facebook. 94 comments.' }] };

  /* ---------------- Seawall party challenges (20-30s, voted by the room) ---------------- */
  const CHALLENGES = [
    'Defend your worst purchase like it is a Thursday press conference.',
    'Give a 20-second presidential address announcing a NEW cash grant.',
    'Be a minibus conductor: convince everybody to get in your bus.',
    'Explain to the contractor why the house must finish by Friday.',
    'Do a Facebook Live selling one item in this room.',
    'Convince everyone you are a millionaire without saying a number.',
    'Make the "one last announcement" at church that never ends.',
    'Speak with the accent of a cousin who just came back from New York.',
    'Freestyle 4 lines about GPL, GRA and pepperpot.',
    'You are the Facebook lawyer. Explain the law of Christmas leftovers.',
    'Announce a "Big Announcement Coming" that never actually comes.',
    'Call auntie and explain why you can\'t pick her up at the airport.',
  ];

  /* ---------------- Parliament budget options ---------------- */
  const BUDGET = [
    { id: 'grant', l: 'Cash Grant', x: 'Every player gets G$25,000 now.' },
    { id: 'subsidy', l: 'Business Subsidy', x: 'Property owners get G$8,000 per property.' },
    { id: 'infra', l: 'Fix De Current', x: 'No GPL blackouts for 3 rounds.' },
    { id: 'tax', l: 'Tax Holiday', x: 'GRA can\'t charge anybody for 3 rounds.' },
  ];

  /* ---------------- Secret missions (visible to their owner only) ---------------- */
  const MISSIONS = [
    { id: 'props3', t: 'Own 3 properties at the same time', r: 75 * G },
    { id: 'vehicle', t: 'Own a vehicle with insurance AND fitness', r: 60 * G },
    { id: 'auction', t: 'Win an auction', r: 50 * G },
    { id: 'rent100', t: 'Collect G$100,000 in rent', r: 75 * G },
    { id: 'gift2', t: 'Send MMG to 2 different players', r: 50 * G },
    { id: 'upgrade3', t: 'Upgrade properties 3 times', r: 70 * G },
    { id: 'clout6', t: 'Reach 6 clout', r: 60 * G },
    { id: 'trade', t: 'Complete a trade with another player', r: 60 * G },
    { id: 'bank400', t: 'Have G$400,000 in the bank at once', r: 50 * G },
  ];

  /* ---------------- 592 Bacchanal News: individual phone feeds ----------------
     c: politics | street | money | xmas. All fictional parody. */
  const SRC = ['592 Bacchanal News', 'Seawall Gazette', 'Minibus Radio 97.Bai', 'Family WhatsApp (147)', 'Bottom House Bulletin', 'Facebook Lawyer Weekly', 'Stabroek Rumour Desk', 'Auntie Network News'];
  const NEWS = [
    ['street', '🚙', 'LOCAL MAN BUYS LAND CRUISER; HOUSE STILL GOT STEEL RODS STICKING OUT', 'Neighbours confirm the rods have been "temporary" since 2014.'],
    ['politics', '💡', 'GPL ANNOUNCES CHRISTMAS LIGHTS ENERGY-SAVING INITIATIVE', 'The initiative is: current gone. Inflatable Santa collapsed on Sheriff Street.'],
    ['xmas', '🪟', 'REGENT STREET SHOPPER LEAVES WITH ONE CURTAIN AND A LOAN', 'Bank confirms curtain is now collateral.'],
    ['politics', '🐄', 'LONG CREEK COW DEMANDS CLARIFICATION ON NUMBER OF ACRES', 'President said about 60, a satellite estimate said ~115, the Opposition said 150. Cow said "moo". (Parody.)'],
    ['money', '🚌', 'LOCAL ECONOMIST EXPLAINS INFLATION FROM MINIBUS BACK SEAT', 'Graph drawn on the window with a finger. Conductor agrees with every point.'],
    ['street', '🛏️', 'MAN SAYS HE "REACHING IN FIVE MINUTES"; STILL IN BED', 'Location sharing shows him in the same spot for 40 minutes.'],
    ['street', '🕶️', 'OVERSEAS COUSIN DEVELOPS AMERICAN ACCENT BEFORE PLANE LANDS', 'Accent fully formed by Trinidad stopover.'],
    ['money', '🍲', 'GAME-BANK BALANCE DISAPPEARS LIKE PEPPERPOT ON CHRISTMAS MORNING', 'Bank of Bacchanal says it is "investigating the pot".'],
    ['street', '🔧', 'MECHANIC DISCOVERS SECOND ENGINE PROBLEM WHILE YOU WATCH', 'Third problem expected by Tuesday.'],
    ['politics', '🪑', 'PUBLIC OFFICE ANNOUNCES SYSTEM BACK UP; OFFICER ON LUNCH', 'Lunch began at 10:45. Queue now has its own WhatsApp group.'],
    ['street', '📅', 'CONTRACTOR PROMISES FRIDAY COMPLETION; YEAR NOT SPECIFIED', 'Calendar pages seen flying over Diamond.'],
    ['money', '🛢️', 'OIL PRODUCTION UP; PEPPER PRICE ALSO UP', 'Economists confirm both are "going up", which is the only thing they agree on.'],
    ['street', '⛪', 'CHURCH BOARD FORMS SUBCOMMITTEE TO DETERMINE SUBCOMMITTEE', 'First meeting adjourned for snacks.'],
    ['money', '💸', 'CASH GRANT ANNOUNCED; CREDITORS CELEBRATE FIRST', 'Money reportedly left the account before the SMS arrived.'],
    ['politics', '🍛', 'BREAKING: COOK-UP POT DECLARED NATIONAL STRATEGIC RESERVE', 'Tiny soldiers now guard every pot in Georgetown.'],
    ['xmas', '🎤', 'CAROL SERVICE DELAYED BY ONE LAST ANNOUNCEMENT', 'Programme now longer than the Bible.'],
    ['xmas', '🎂', 'BLACK CAKE SO SOAKED IT LEGALLY COUNTS AS A BEVERAGE', 'Auntie refuses to disclose the rum-to-cake ratio.'],
    ['politics', '🎙️', 'THURSDAY PRESS CONFERENCE RUNS INTO FRIDAY', 'Reporters ask for overtime; answer was "next question".'],
    ['money', '🏧', 'ATM OUT OF SERVICE; ATM ALSO ON CHRISTMAS VACATION', 'Machine left a note: "Gone Berbice, back January".'],
    ['street', '🚦', 'NEW BRIDGE OPENS; SAME TRAFFIC CROSSES IT', 'Commuters praise the new view of the old traffic.'],
    ['xmas', '🛢️', 'BARREL STUCK AT CUSTOMS SINCE NOVEMBER; AUNTIE CALLS DAILY', 'Customs officer has now met the whole family by phone.'],
    ['politics', '🏛️', 'NEUTRAL VENUE FOR MEETING STILL BEING DISCUSSED AT NON-NEUTRAL VENUE', 'Both sides agree the coffee was neutral. (Parody.)'],
    ['street', '📱', 'FACEBOOK LAWYER WINS CASE IN COMMENT SECTION', 'Judge not consulted. 312 likes.'],
    ['money', '💵', 'NOBODY IN GEORGETOWN HAS CHANGE FOR A GRANGER', 'Shopkeeper offers sweeties as change. Customer accepts.'],
    ['xmas', '🔆', 'FAMILY PAINTS HOUSE ON DEC 23; PAINT STILL WET ON NEW YEAR', 'Visitors leave with green elbows.'],
    ['street', '🐐', 'GOAT SEEN WAITING AT BUS STOP MORE PATIENTLY THAN COMMUTERS', 'Minibus stopped for goat but not for you.'],
    ['politics', '📢', '"BIG ANNOUNCEMENT COMING," SAYS EVERYBODY, AGAIN', 'Announcement about the announcement scheduled for next week.'],
    ['money', '📉', 'TIKTOK ECONOMIST PREDICTS MARKET CRASH, THEN SELLS COURSE', 'Course costs exactly one cash grant.'],
    ['xmas', '🍖', 'HAM DIPLOMACY BREAKS DOWN AFTER SOMEBODY CUTS THE SECOND HAM', 'Family summit scheduled for Boxing Day.'],
    ['street', '🎶', 'NEIGHBOUR PLAYS SAME CHRISTMAS SONG 41 TIMES; STREET NOW KNOWS ALL HARMONIES', 'Dog has learned the bridge.'],
    ['money', '⛽', 'FUEL PRICE STABLE, SAYS MAN WHO DOES WALK', 'Drivers unavailable for comment, stuck in traffic.'],
    ['politics', '🪧', 'MANIFESTO SEASON: CANDIDATE PROMISES FREE PEPPERPOT FOR LIFE', 'Fine print: you bring the casareep.'],
    ['street', '🌧️', 'RAIN FALL FOR TEN MINUTES; EAST COAST NOW WATERFRONT PROPERTY', 'Realtors raise prices immediately.'],
    ['xmas', '🎆', 'BOY LIGHTS ONE STARLIGHT; WHOLE STREET DECLARES FIREWORKS SHOW', 'Neighbourhood dog files complaint.'],
    ['money', '🤑', 'MAN RICH ON FACEBOOK, BORROWING G$2,000 ON WHATSAPP', 'Profile picture taken in somebody else\'s Land Cruiser.'],
    ['street', '🪑', 'PLASTIC CHAIR SEEN AT FOUR EVENTS IN ONE NIGHT', 'Chair reportedly more social than its owner.'],
    ['politics', '🧾', 'COMMISSION OF INQUIRY LAUNCHED INTO MISSING COMMISSION OF INQUIRY REPORT', 'Report expected "soon".'],
    ['xmas', '🎁', 'SECRET SANTA REVEALS HIMSELF; NOBODY KNOWS HIM', 'He says he "just came for the food".'],
    ['street', '🛵', 'DELIVERY RIDER FINDS ADDRESS USING ONLY "BY THE BIG MANGO TREE"', 'There are 2,000 big mango trees.'],
    ['money', '🏠', 'HOUSE LOT APPLICATION REACHES ITS 10TH BIRTHDAY', 'Applicant throws party at CHPA queue.'],
    ['politics', '🛰️', 'DRONE OVER LONG CREEK REQUESTS FLIGHT PATH; TOLD "IS JUST A LIL FARM"', 'Satire. Nobody here has measured anything.'],
    ['money', '🚢', 'SANTA CLAUS COMING TO TOWN; DE OIL GOING OUT', 'Oil Block owners asked to wave at the cargo ship.'],
    ['street', '🗣️', 'AUNTIE ANNOUNCES "I DON\'T GOSSIP" THEN SPEAKS FOR 45 MINUTES', 'Sources: everybody.'],
    ['xmas', '🌶️', 'PEPPER SO HOT THIS YEAR THE PEPPERPOT FILED A COMPLAINT', 'Casareep remains calm.'],
    ['money', '💳', 'HIRE PURCHASE CUSTOMER STILL PAYING FOR 2011 TV', 'TV no longer works. Payments still do.'],
    ['street', '🏏', 'CPL ANALYST AT ROTI SHOP PREDICTS EVERY MATCH WRONG WITH CONFIDENCE', 'Still the most popular man in the shop.'],
    ['politics', '🤝', '"ONE GUYANA" HANDSHAKE LASTS 14 SECONDS; RECORD BROKEN', 'Both hands now in physiotherapy. (Parody.)'],
    ['xmas', '🧹', 'OLD YEAR\'S NIGHT CLEANING BILL ARRIVES BEFORE OLD YEAR\'S NIGHT', 'Family debates who invited the extra cousins.'],
    ['street', '🔊', 'MINIBUS BASS SO HEAVY IT RECALIBRATED PASSENGER HEARTBEAT', 'Doctor confirms rhythm "now soca".'],
    ['money', '📲', 'MMG TRANSFER "PENDING" LONGER THAN THE HOUSE LOT', 'Customer service suggests "try again in faith".'],
    ['politics', '🎗️', 'RIBBON CUT ON PROJECT; PROJECT FOUND TO BE A RIBBON', 'Ceremony declared a success.'],
    ['xmas', '🎄', 'NO SNOW IN GUYANA; MAN SPRAYS FOAM ON HIBISCUS ANYWAY', 'Hummingbird deeply confused.'],
    ['street', '🐶', 'POTCAKE DOG SECURES BETTER PARKING THAN MINISTER\'S CONVOY', 'Dog refuses to move for anybody.'],
    ['money', '🏦', 'BANK QUEUE SO LONG IT HAS ITS OWN FOOD STALL', 'Egg ball vendor reports record quarter.'],
    ['street', '☎️', 'EX CALLS ASKING FOR "A LIL CHRISTMAS MONEY"', 'Phone has been placed in the freezer.'],
    ['xmas', '🎶', 'PARANG BAND ARRIVES AT 2AM, PLAYS UNTIL BREAKFAST', 'Neighbours join in after 3am.'],
    ['politics', '🗳️', '2020 RECOUNT STILL BEING RECOUNTED IN SOMEBODY\'S HEAD', 'Uncle now on his 14th personal recount. (Parody.)'],
    ['money', '🪙', 'LOCAL CONTENT POLICY: OIL COMPANY HIRES ONE COOK, ANNOUNCES IT THREE TIMES', 'Cook says the curry is "world class". It is.'],
    ['street', '🥥', 'COCONUT VENDOR CHARGES DIFFERENT PRICE BASED ON YOUR SHOES', 'Recommended footwear: slippers.'],
    ['xmas', '📦', 'AUNTIE PACKS BARREL SO TIGHT IT REQUIRES ENGINEERING DEGREE TO OPEN', 'Contents include six toothpastes and one confused cat. (Kidding, no cat.)'],
  ].map(([c, ic, h, p], i) => ({ id: 'n' + i, c, ic, h, p, src: SRC[i % SRC.length] }));
  // Follow-up stories written about public in-game events. {N} = player name, {P} = property.
  const NEWS_T = {
    buy: ['{N} BUYS {P}; NEIGHBOURS ALREADY ASKING FOR A LOAN', '{N} SPOTTED SIGNING PAPERS FOR {P}. PEN WAS BORROWED.', 'BREAKING: {N} NOW OWNS {P}. AUNTIES DEMAND A HOUSE TOUR.'],
    farm: ['{N} BUYS DE LIL FARM; COWS UPGRADE TO GOLD CHAINS', '{N} INSISTS {P} IS "JUST A LIL FARM"'],
    oil: ['{N} NOW OWNS THE OIL BLOCK; SAYS "NOTHING CHANGE, I STILL HUMBLE"', 'CARGO SHIP NOW WAVES AT {N}'],
    jail: ['{N} TAKEN TO BRICKDAM; SAYS "IS A MISUNDERSTANDING"', '{N} IN LOCKUP; FAMILY WHATSAPP "PRAYING AND GOSSIPING"'],
    upgrade: ['{N} UPGRADES {P}; ELECTRIC GATE STILL RUNNING ON GENERATOR', '{N} ADDS A FLOOR TO {P}. PERMIT "IN PROCESS".'],
    auction: ['{N} WINS {P} AT AUCTION; OTHER BIDDERS "NOT BITTER"', 'AUCTION DRAMA: {N} TAKES {P} WHILE OTHERS STILL COUNTING GRANGERS'],
    car: ['{N} DRIVES OFF IN A {P}; HOUSE STILL GOT NO WINDOWS', '{N} BUYS {P}; INSURANCE "COMING JUST NOW"'],
    power: ['WAIT NAH: {N}\'S ITEM DID SOMETHING', '{N}\'S {P} SHOCKS THE WHOLE TABLE'],
    party: ['{N} PERFORMS AT SEAWALL; CROWD STILL RECOVERING', '{N} GIVES SPEECH AT SEAWALL; SEAGULLS APPLAUD'],
    police: ['{N} STOPPED ON HEROES HIGHWAY; OFFICER ASKS "WHA YUH GOT FUH ME?"', '{N} SAYS DOCUMENTS "IN DE OTHER PANTS"'],
    rich: ['{N} CLAIMS TO BE RICHER THAN EVERYBODY; NO PROOF PRESENTED', 'RUMOUR: {N} HIDING GRANGERS IN THE WATER TANK'],
  };
  const REACTIONS = [{ id: 'lol', ic: '😂', l: 'Dead' }, { id: 'bai', ic: '😳', l: 'Bai WHAT?' }, { id: 'eye', ic: '👀', l: 'Side-eye' }, { id: 'cap', ic: '🧢', l: 'Cap' }];
  const QUICK_MSGS = ['Bai, yuh see this? 😂', 'Is you this?', 'Pay me my money 💸', 'Leh we make a deal', 'Yuh real cheap, boy', 'Merry Christmas! 🎄', 'I coming fuh you next 😈', 'Friendship ends when rent due'];
  const CALENDAR = ['Dec 15', 'Dec 18', 'Dec 20', 'Dec 23', 'Christmas Eve', 'Christmas Day', 'Boxing Day', 'Dec 28', 'Old Year\'s Night'];
  const STATUS = [[0, 'Struggling Entrepreneur'], [450 * G, 'Small-Time Hustler'], [700 * G, 'Rising Hustler'], [1000 * G, 'Big Man'], [1600 * G, 'Bel Air Royalty'], [3000 * G, 'Oil Daddy']];

  root.BHC = { G, BOARD, DISTRICTS, LEVELS, LEVEL_IC, RENT_MULT, TOKENS, POWERS, VEHICLES, CARDS, AIRPORT, CHALLENGES, BUDGET, MISSIONS, NEWS, NEWS_T, REACTIONS, QUICK_MSGS, CALENDAR, STATUS };
})(typeof window !== 'undefined' ? window : globalThis);
