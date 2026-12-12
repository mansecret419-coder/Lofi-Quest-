export type CtSlangCategory =
  | 'Greeting & Vibes'
  | 'Trading & Market'
  | 'Risk & Security'
  | 'Sui & Builders'
  | 'Community Slang';

export interface CtSlangEntry {
  id: string;
  term: string;
  aliases: string[];
  category: CtSlangCategory;
  simpleMeaning: string;
  beginnerExplanation: string;
  exampleConversation: string;
  lofiComment: string;
  inlineEnglish: string;
}

export const CT_SLANG_CATEGORIES: readonly CtSlangCategory[] = [
  'Greeting & Vibes',
  'Trading & Market',
  'Risk & Security',
  'Sui & Builders',
  'Community Slang',
];

export const CT_SLANG_DICTIONARY: readonly CtSlangEntry[] = [
  // Required 25 core CT terms
  {
    id: 'gm',
    term: 'GM',
    aliases: ['gm', 'good morning', 'gmmm'],
    category: 'Greeting & Vibes',
    simpleMeaning: 'Good Morning.',
    beginnerExplanation:
      'GM is the universal friendly greeting on Crypto Twitter and Discord. People say it at any hour to check in and spread positive vibes.',
    exampleConversation: 'Alex: "GM frens! Ready to explore Frostpeak today."  |  Maya: "GM! Let’s grab some coins."',
    lofiComment: 'Even at midnight in Frozen Tundra, Yeti explorers always say GM!',
    inlineEnglish: 'good morning',
  },
  {
    id: 'gn',
    term: 'GN',
    aliases: ['gn', 'good night', 'gnn'],
    category: 'Greeting & Vibes',
    simpleMeaning: 'Good Night.',
    beginnerExplanation:
      'GN is how community members sign off for sleep after watching charts, gaming, or shipping code.',
    exampleConversation: 'Sam: "Cleared all 5 rescue stages, GN everyone!"  |  Kai: "GN, rest up for tomorrow."',
    lofiComment: 'Time to curl up in the warm Yeti lodge—GN!',
    inlineEnglish: 'good night',
  },
  {
    id: 'wagmi',
    term: 'WAGMI',
    aliases: ['wagmi', "we're all gonna make it", 'we all gonna make it'],
    category: 'Greeting & Vibes',
    simpleMeaning: "We're All Gonna Make It.",
    beginnerExplanation:
      'It is an expression of optimism and confidence in a crypto community. Basically, everyone believes the project and its community will succeed.',
    exampleConversation: 'Rina: "Our Sui hackathon demo just went live!"  |  Lofi: "LFG, WAGMI frens!"',
    lofiComment: 'No Yeti gets left behind on Frostpeak—WAGMI!',
    inlineEnglish: "we're all going to succeed together",
  },
  {
    id: 'ngmi',
    term: 'NGMI',
    aliases: ['ngmi', 'not gonna make it'],
    category: 'Greeting & Vibes',
    simpleMeaning: 'Not Gonna Make It.',
    beginnerExplanation:
      'Joking or warning phrase used when someone makes an impatient mistake, falls for panic, or refuses to learn the basics.',
    exampleConversation: 'Jules: "I skipped DYOR and clicked a random link."  |  Toby: "Oof, NGMI without hardware safety."',
    lofiComment: 'Skipping the warning signs before frost spikes? Definitely NGMI energy.',
    inlineEnglish: 'bound to make a costly mistake',
  },
  {
    id: 'lfg',
    term: 'LFG',
    aliases: ['lfg', "let's freaking go", "let's go"],
    category: 'Greeting & Vibes',
    simpleMeaning: "Let's Go! (High-energy celebration).",
    beginnerExplanation:
      'Used to show pure hype when an exciting update launches, a team ships a milestone, or a player pulls off a clutch win.',
    exampleConversation: 'Dev: "Mainnet upgrade is live with sub-second finality!"  |  Chat: "LFG!!"',
    lofiComment: 'That is the exact noise Lofi makes before clearing a 3-heart jump!',
    inlineEnglish: "let's go!",
  },
  {
    id: 'dyor',
    term: 'DYOR',
    aliases: ['dyor', 'do your own research'],
    category: 'Risk & Security',
    simpleMeaning: 'Do Your Own Research.',
    beginnerExplanation:
      'A reminder never to blindly trust strangers, influencers, or hype posts—always verify the team, code, docs, and token mechanics yourself.',
    exampleConversation: 'Nora: "Should I buy this mystery coin?"  |  Eli: "Check the docs and DYOR first!"',
    lofiComment: 'Before crossing thin ice, always inspect the path and DYOR!',
    inlineEnglish: 'do your own research',
  },
  {
    id: 'fomo',
    term: 'FOMO',
    aliases: ['fomo', 'fear of missing out'],
    category: 'Trading & Market',
    simpleMeaning: 'Fear Of Missing Out.',
    beginnerExplanation:
      'The anxious urge to buy into a rising asset or trend just because everyone else seems to be profiting, often leading to buying at the peak.',
    exampleConversation: 'Lee: "Price tripled in 10 minutes, should I buy?"  |  Mia: "Careful—that sounds like FOMO."',
    lofiComment: 'FOMO makes explorers jump straight into red spikes without looking.',
    inlineEnglish: 'fear of missing out',
  },
  {
    id: 'fud',
    term: 'FUD',
    aliases: ['fud', 'fear uncertainty doubt', 'fudding'],
    category: 'Trading & Market',
    simpleMeaning: 'Fear, Uncertainty, and Doubt.',
    beginnerExplanation:
      'Negative rumors, panic-inducing claims, or skeptical news spread to scare people into selling—sometimes legitimate critique, sometimes exaggerated noise.',
    exampleConversation: 'Owen: "Why is chat panicking?"  |  Zoe: "Just unverified FUD, check the official announcement."',
    lofiComment: 'Don’t let blizzard FUD blow you off the mountain!',
    inlineEnglish: 'fear, uncertainty, and doubt',
  },
  {
    id: 'hodl',
    term: 'HODL',
    aliases: ['hodl', 'hodling', 'hold on for dear life'],
    category: 'Trading & Market',
    simpleMeaning: 'Hold onto your assets long-term.',
    beginnerExplanation:
      'Originated from a famous 2013 typo of "hold" on a Bitcoin forum and became shorthand for staying patient through volatility instead of panic-selling.',
    exampleConversation: 'Ben: "Market dipped 15% today."  |  Tara: "I believe in the builders, so I HODL."',
    lofiComment: 'Lofi HODLs every Ancient Frost Crystal tightly in the insulated pack!',
    inlineEnglish: 'hold steadily through ups and downs',
  },
  {
    id: 'degen',
    term: 'Degen',
    aliases: ['degen', 'degens', 'degenerate'],
    category: 'Community Slang',
    simpleMeaning: 'High-risk, fast-moving crypto adventurer.',
    beginnerExplanation:
      'Short for "degenerate"—used playfully inside crypto by traders and gamers who take bold, risky bets or stay up all night testing new protocols.',
    exampleConversation: 'Kev: "Testing five new Sui apps at 2 AM."  |  Ana: "Certified degen behavior."',
    lofiComment: 'Playing Rescue Mode with 1 heart left at 3 AM? Classic degen!',
    inlineEnglish: 'high-risk crypto enthusiast',
  },
  {
    id: 'alpha',
    term: 'Alpha',
    aliases: ['alpha', 'leaked alpha'],
    category: 'Community Slang',
    simpleMeaning: 'Valuable early insight or smart edge.',
    beginnerExplanation:
      'Useful, hard-to-find information—such as noticing a strong builder team early, discovering a hidden feature, or spotting a smart strategy before the crowd.',
    exampleConversation: 'Vee: "New Frostpeak rescue puzzle hints are in the Elder’s journal."  |  Dan: "Whoa, real alpha!"',
    lofiComment: 'Elder Bram drops the purest alpha on Frostpeak Island.',
    inlineEnglish: 'valuable early insight',
  },
  {
    id: 'ape',
    term: 'Ape',
    aliases: ['ape', 'aped', 'aping', 'ape in'],
    category: 'Trading & Market',
    simpleMeaning: 'Jump into buying something quickly without overthinking.',
    beginnerExplanation:
      'To buy an asset or NFT aggressively on impulse or excitement, often before doing deep research.',
    exampleConversation: 'Max: "I saw that Yeti skin drop and aped immediately!"  |  Jo: "Hope you checked your budget first!"',
    lofiComment: 'Even Yetis sometimes ape into shiny gold coins too fast.',
    inlineEnglish: 'jump in and buy impulsively',
  },
  {
    id: 'moon',
    term: 'Moon',
    aliases: ['moon', 'mooning', 'to the moon'],
    category: 'Trading & Market',
    simpleMeaning: 'Rising dramatically in value or popularity.',
    beginnerExplanation:
      'When a token price or community momentum climbs rapidly ("mooning"), people joke that it is flying straight to the moon.',
    exampleConversation: 'Pat: "Active players doubled after the Meme Studio update!"  |  Sol: "Community energy is mooning!"',
    lofiComment: 'Not just to the moon—all the way to Moonlit Ruins!',
    inlineEnglish: 'skyrocket in price or momentum',
  },
  {
    id: 'rug-pull',
    term: 'Rug Pull',
    aliases: ['rug pull', 'rug', 'rugged', 'soft rug'],
    category: 'Risk & Security',
    simpleMeaning: 'A scam where creators abandon a project and take users’ funds.',
    beginnerExplanation:
      'Happens when dishonest founders suddenly drain liquidity, delete socials, or vanish with investor money—leaving holders with worthless tokens.',
    exampleConversation: 'Rio: "Why did that sketchy site vanish overnight?"  |  Cam: "Classic rug pull—always verify contracts."',
    lofiComment: 'Stay safe out there! Never sign blind transactions you don’t recognize.',
    inlineEnglish: 'a scam where creators drain funds and vanish',
  },
  {
    id: 'pump-and-dump',
    term: 'Pump and Dump',
    aliases: ['pump and dump', 'pnd', 'pumped and dumped'],
    category: 'Risk & Security',
    simpleMeaning: 'Artificially hyping a price up only to sell on latecomers.',
    beginnerExplanation:
      'A manipulative pattern where insiders coordinate loud hype to drive a price up ("pump") and then rapidly sell their holdings ("dump"), crashing the price.',
    exampleConversation: 'Ari: "Ten random accounts posted the exact same hype text."  |  Gus: "Looks like a pump and dump, steer clear."',
    lofiComment: 'If ten bots shout the exact same slogan, keep walking past!',
    inlineEnglish: 'artificial hype followed by insiders crashing the price',
  },
  {
    id: 'diamond-hands',
    term: 'Diamond Hands',
    aliases: ['diamond hands', 'diamond-hands', 'diamond paws'],
    category: 'Trading & Market',
    simpleMeaning: 'Holding firm without panicking during big swings.',
    beginnerExplanation:
      'Describes someone with strong conviction who refuses to sell out of fear during temporary downturns or volatility.',
    exampleConversation: 'Sky: "Held my collection through the winter storm!"  |  Lou: "True diamond hands."',
    lofiComment: 'Lofi has frost-proof Diamond Paws!',
    inlineEnglish: 'staying calm and holding through volatility',
  },
  {
    id: 'paper-hands',
    term: 'Paper Hands',
    aliases: ['paper hands', 'paper-hands', 'paperhand'],
    category: 'Trading & Market',
    simpleMeaning: 'Selling early at the first sign of fear or small profit.',
    beginnerExplanation:
      'The playful opposite of diamond hands—panicking and exiting right when things dip slightly.',
    exampleConversation: 'Hal: "Sold right before the rally started."  |  Kim: "Tough break, paper hands!"',
    lofiComment: 'Dry paper hands crumble fast in a Frostpeak snowstorm!',
    inlineEnglish: 'panic-selling too early',
  },
  {
    id: 'ser',
    term: 'Ser',
    aliases: ['ser', 'yes ser'],
    category: 'Community Slang',
    simpleMeaning: 'Playful spelling of "Sir" used politely or ironically.',
    beginnerExplanation:
      'Friendly CT shorthand for addressing anyone—often used when asking a builder for info, greeting mods, or making a polite joke.',
    exampleConversation: 'Dev: "When is the next community meme contest, ser?"  |  Mod: "Starts right after this quest!"',
    lofiComment: 'Polite Yetis always greet Elder Bram with "GM, ser!"',
    inlineEnglish: 'friend / sir',
  },
  {
    id: 'fren',
    term: 'Fren',
    aliases: ['fren', 'frens'],
    category: 'Community Slang',
    simpleMeaning: 'Friend / fellow community member.',
    beginnerExplanation:
      'Warm, affectionate CT spelling of "friend" used across Discord servers, hackathons, and Sui communities.',
    exampleConversation: 'Mina: "Happy Friday frens!"  |  Bo: "Happy Friday, fren!"',
    lofiComment: 'Every explorer on Frostpeak Island is a fren to Lofi.',
    inlineEnglish: 'friend',
  },
  {
    id: 'few',
    term: 'Few',
    aliases: ['few', 'few understand'],
    category: 'Community Slang',
    simpleMeaning: 'Short for "Few understand this."',
    beginnerExplanation:
      'Used humorously or thoughtfully when pointing out a subtle insight or tech advantage that most outsiders have not noticed yet.',
    exampleConversation: 'Eve: "Object-centric data on Sui makes game assets composable. Few."',
    lofiComment: 'Now YOU understand—so you’re already ahead of the snowy curve!',
    inlineEnglish: 'only a few people realize this yet',
  },
  {
    id: 'jeet',
    term: 'Jeet',
    aliases: ['jeet', 'jeeted', 'jeeting'],
    category: 'Trading & Market',
    simpleMeaning: 'Someone who dumps a token immediately for tiny quick gains.',
    beginnerExplanation:
      'CT slang for impatient short-term sellers who cash out the moment a project gets a small green candle.',
    exampleConversation: 'Zed: "Somebody dumped right after launch for $3 profit."  |  Pia: "Classic jeet behavior."',
    lofiComment: 'Patience beats speed-selling—just like timing Frostpeak jumps!',
    inlineEnglish: 'impatient short-term seller',
  },
  {
    id: 'ct',
    term: 'CT',
    aliases: ['ct', 'crypto twitter'],
    category: 'Community Slang',
    simpleMeaning: 'Crypto Twitter (the crypto community on X/Twitter).',
    beginnerExplanation:
      'The fast-moving online town square where traders, developers, artists, and memers share news, jokes, and debates in real time.',
    exampleConversation: 'Tess: "Did you see that Yeti meme trending on CT today?"',
    lofiComment: 'CT moves fast, so Lofi keeps this translator handy for every visitor.',
    inlineEnglish: 'Crypto Twitter',
  },
  {
    id: 'cook',
    term: 'Cook',
    aliases: ['cook', 'cooking', 'let them cook', 'cooked'],
    category: 'Community Slang',
    simpleMeaning: 'Creating something impressive / working magic.',
    beginnerExplanation:
      'Saying a builder or creator is "cooking" means they are building great features or delivering wins. ("Let them cook" = give them space to finish!)',
    exampleConversation: 'Fan: "Look at the new Meme Studio and audio engine!"  |  Host: "Let the Lofi team cook!"',
    lofiComment: 'Careful though: "cooked" can mean exhausted or defeated—context matters!',
    inlineEnglish: 'creating something awesome',
  },
  {
    id: 'bullish',
    term: 'Bullish',
    aliases: ['bullish', 'mega bullish'],
    category: 'Trading & Market',
    simpleMeaning: 'Optimistic that prices or a project will go up.',
    beginnerExplanation:
      'Named after a bull thrusting its horns upward. Being bullish means feeling confident about future growth and momentum.',
    exampleConversation: 'Ira: "Sub-second transactions and zero clutter? Super bullish on this app!"',
    lofiComment: 'Lofi is permanently bullish on warm cocoa and clean platformers.',
    inlineEnglish: 'optimistic about growth',
  },
  {
    id: 'bearish',
    term: 'Bearish',
    aliases: ['bearish'],
    category: 'Trading & Market',
    simpleMeaning: 'Pessimistic or expecting a downturn.',
    beginnerExplanation:
      'Named after a bear swiping downward. Being bearish means expecting prices, hype, or activity to drop.',
    exampleConversation: 'Jon: "High fees make newcomers quit—pretty bearish UX."',
    lofiComment: 'Even in freezing weather, Lofi stays hopeful rather than bearish.',
    inlineEnglish: 'expecting a decline',
  },

  // Sui Ecosystem & Additional Modern CT Terms (25+ extra)
  {
    id: 'sui',
    term: 'Sui',
    aliases: ['sui', 'sui network'],
    category: 'Sui & Builders',
    simpleMeaning: 'High-speed Layer 1 blockchain built around Move objects.',
    beginnerExplanation:
      'Sui (named after the Japanese word for water) executes transactions in parallel for low fees and near-instant speed—great for on-chain games and collectibles.',
    exampleConversation: 'Newbie: "Why are game items represented as objects here?"  |  Guide: "That’s Sui’s object model!"',
    lofiComment: 'Every blue Sui droplet in Lofi Quest celebrates the Sui ecosystem!',
    inlineEnglish: 'the Sui blockchain',
  },
  {
    id: 'move',
    term: 'Move',
    aliases: ['move', 'sui move', 'move language'],
    category: 'Sui & Builders',
    simpleMeaning: 'Smart contract programming language used on Sui.',
    beginnerExplanation:
      'Move treats digital assets as safe, first-class objects rather than fragile balances in a spreadsheet, helping prevent common smart contract bugs.',
    exampleConversation: 'Builder: "Our Kiosk cosmetic policy is written in Move."',
    lofiComment: 'Move keeps Lofi’s collectibles safe inside real objects!',
    inlineEnglish: 'Sui’s Move smart-contract language',
  },
  {
    id: 'kiosk',
    term: 'Sui Kiosk',
    aliases: ['kiosk', 'sui kiosk'],
    category: 'Sui & Builders',
    simpleMeaning: 'Sui’s native standard for trading NFTs and game items with creator royalties.',
    beginnerExplanation:
      'A Kiosk lets players hold items in their own custody while listing them for sale under rules enforced by a TransferPolicy.',
    exampleConversation: 'Player: "Can I trade my Yeti scarf outfit safely?"  |  Dev: "Yes, via Sui Kiosk + TransferPolicy."',
    lofiComment: 'Look in Lofi’s Marketplace to inspect live Sui Kiosk status!',
    inlineEnglish: 'Sui’s native collectible trading system',
  },
  {
    id: 'zklogin',
    term: 'zkLogin',
    aliases: ['zklogin', 'zk login'],
    category: 'Sui & Builders',
    simpleMeaning: 'Sign in with Google or Apple using zero-knowledge proofs on Sui.',
    beginnerExplanation:
      'zkLogin lets newcomers create a Sui address using familiar Web2 logins without leaking their email identity on the public blockchain.',
    exampleConversation: 'Sam: "Do I need a seed phrase to try Sui?"  |  Ada: "Nope—zkLogin lets you use Google/Apple!"',
    lofiComment: 'Friendly onboarding so anyone can explore Frostpeak without scary seed phrases.',
    inlineEnglish: 'privacy-preserving Web2 login for Sui',
  },
  {
    id: 'walrus',
    term: 'Walrus',
    aliases: ['walrus', 'walrus storage'],
    category: 'Sui & Builders',
    simpleMeaning: 'Decentralized blob storage network in the Sui ecosystem.',
    beginnerExplanation:
      'Used to store larger files—like game saves, images, memes, and media—affordably without cramming everything onto core chain state.',
    exampleConversation: 'Dev: "We can back up explorer snapshots to Walrus!"',
    lofiComment: 'A friendly arctic neighbor to Yetis—great for storing big blobs!',
    inlineEnglish: 'Sui-ecosystem decentralized file storage',
  },
  {
    id: 'mist',
    term: 'MIST',
    aliases: ['mist'],
    category: 'Sui & Builders',
    simpleMeaning: 'The smallest unit of SUI (1 SUI = 1,000,000,000 MIST).',
    beginnerExplanation:
      'Like cents to a dollar (or satoshis to a Bitcoin), MIST is used to measure tiny gas fees on Sui precisely.',
    exampleConversation: 'Dev: "Transaction gas cost was only a few hundred thousand MIST—fractions of a penny!"',
    lofiComment: 'Cold mountain mist outside, tiny MIST gas fees inside!',
    inlineEnglish: 'tiny fractional unit of SUI',
  },
  {
    id: 'ptb',
    term: 'PTB',
    aliases: ['ptb', 'programmable transaction block'],
    category: 'Sui & Builders',
    simpleMeaning: 'Programmable Transaction Block on Sui.',
    beginnerExplanation:
      'Lets an app bundle multiple actions (like claiming rewards, equipping an item, and paying gas) into a single atomic Sui transaction.',
    exampleConversation: 'Eng: "Combined three steps into one PTB so the player signs only once."',
    lofiComment: 'Like packing 3 items into one clean backpack move!',
    inlineEnglish: 'batched multi-step Sui transaction',
  },
  {
    id: 'gas',
    term: 'Gas',
    aliases: ['gas', 'gas fee', 'sponsored gas'],
    category: 'Sui & Builders',
    simpleMeaning: 'Small network fee paid to execute a blockchain transaction.',
    beginnerExplanation:
      'Compensates validators for processing transactions. With Sui Sponsored Gas, an app can even cover gas for new players so they play for free.',
    exampleConversation: 'Player: "Why didn’t that cost SUI?"  |  Dev: "Sponsored gas paid the fee for you!"',
    lofiComment: 'Think of gas like warm boots—and sponsored gas is a free pair from the lodge.',
    inlineEnglish: 'blockchain transaction fee',
  },
  {
    id: 'nfa',
    term: 'NFA',
    aliases: ['nfa', 'not financial advice'],
    category: 'Risk & Security',
    simpleMeaning: 'Not Financial Advice.',
    beginnerExplanation:
      'A standard disclaimer reminding readers that someone is sharing personal opinions or jokes, not professional investment guidance.',
    exampleConversation: 'Analyst: "Sui gaming UX looks strong this year, NFA."',
    lofiComment: 'Lofi only gives jump-timing advice, strictly NFA!',
    inlineEnglish: 'not financial advice',
  },
  {
    id: 'iykyk',
    term: 'IYKYK',
    aliases: ['iykyk', 'if you know you know'],
    category: 'Community Slang',
    simpleMeaning: 'If You Know, You Know.',
    beginnerExplanation:
      'Reference to an inside joke, subtle detail, or memorable moment shared by people who were active in the community.',
    exampleConversation: 'Scout: "Area 4 dark cavern before lighting the lantern… IYKYK."',
    lofiComment: 'Anyone who bumped into a slime in the dark definitely knows!',
    inlineEnglish: 'an inside community reference',
  },
  {
    id: 'ship',
    term: 'Ship',
    aliases: ['ship', 'shipped', 'shipping'],
    category: 'Sui & Builders',
    simpleMeaning: 'Release a finished product, update, or feature to users.',
    beginnerExplanation:
      'In builder culture, "shipping" beats endless talking—shipping fast means real users can test and enjoy what you made.',
    exampleConversation: 'Team: "Just shipped Meme Studio + CT Translator for the Clay Hackathon!"',
    lofiComment: 'Shipped straight from the Frostpeak workshop!',
    inlineEnglish: 'launch a live update to users',
  },
  {
    id: 'touch-grass',
    term: 'Touch Grass',
    aliases: ['touch grass', 'touch snow'],
    category: 'Greeting & Vibes',
    simpleMeaning: 'Take a healthy break from screens and go outside.',
    beginnerExplanation:
      'Lighthearted reminder to step away from charts, Twitter, or grinding levels and get fresh air.',
    exampleConversation: 'Pal: "You’ve been staring at dashboards 8 hours—go touch grass (or snow)!"',
    lofiComment: 'Up on Frostpeak, Lofi recommends touching fresh powder snow.',
    inlineEnglish: 'step outside and take a break',
  },
  {
    id: 'whale',
    term: 'Whale',
    aliases: ['whale', 'whales'],
    category: 'Trading & Market',
    simpleMeaning: 'A person or wallet holding a very large amount of a token or NFTs.',
    beginnerExplanation:
      'Because whales own so much supply, a single big buy or sell from them can noticeably move a market.',
    exampleConversation: 'Trader: "A whale just swept 20 collectibles off the floor."',
    lofiComment: 'Whales swim in deep oceans; Yetis rule the snowy peaks!',
    inlineEnglish: 'huge token or NFT holder',
  },
  {
    id: 'rekt',
    term: 'Rekt',
    aliases: ['rekt', 'wrecked'],
    category: 'Risk & Security',
    simpleMeaning: 'Suffering a major loss or painful wipeout.',
    beginnerExplanation:
      'Gamer-turned-crypto slang for getting badly burned—either by risky leverage trades, scams, or losing all 3 hearts in a spike pit.',
    exampleConversation: 'Cam: "Used 50x leverage on a hunch and got rekt."',
    lofiComment: 'Getting hit by a Frost Slime AND falling in a chasm = instant rekt.',
    inlineEnglish: 'wiped out badly',
  },
  {
    id: 'copium',
    term: 'Copium',
    aliases: ['copium'],
    category: 'Community Slang',
    simpleMeaning: 'Humorous excuses people tell themselves after a loss.',
    beginnerExplanation:
      'A blend of "cope" + "opium" used jokingly when someone rationalizes why a missed jump or bad trade was "totally part of the plan."',
    exampleConversation: 'Alex: "I meant to fall into the pit to inspect the bottom!"  |  Bea: "Pure copium."',
    lofiComment: 'No copium needed—just press Retry!',
    inlineEnglish: 'humorous rationalizing after a loss',
  },
  {
    id: 'hopium',
    term: 'Hopium',
    aliases: ['hopium'],
    category: 'Community Slang',
    simpleMeaning: 'Intense wishful thinking about future success or price gains.',
    beginnerExplanation:
      'Playful term for daydreaming about best-case outcomes ("hope" + "opium"). Fun in moderation, risky if treated as research!',
    exampleConversation: 'Jay: "Maybe this free badge becomes a rare relic!"  |  Lia: "High-grade hopium right there."',
    lofiComment: 'Pair hopium with DYOR for balanced mountain climbing.',
    inlineEnglish: 'wishful optimism',
  },
  {
    id: 'airdrop',
    term: 'Airdrop',
    aliases: ['airdrop', 'airdropped'],
    category: 'Community Slang',
    simpleMeaning: 'Free distribution of tokens or collectibles to eligible users.',
    beginnerExplanation:
      'Projects sometimes reward early testers, players, or active community contributors by sending tokens or NFTs directly to their wallets.',
    exampleConversation: 'Note: "Be wary of fake airdrop links—real claims never ask for your seed phrase!"',
    lofiComment: 'Watch out for counterfeit airdrop links—verify from official channels only!',
    inlineEnglish: 'free reward distribution to eligible users',
  },
  {
    id: 'shill',
    term: 'Shill',
    aliases: ['shill', 'shilling'],
    category: 'Risk & Security',
    simpleMeaning: 'Aggressively promoting a coin or project, often for personal gain.',
    beginnerExplanation:
      'When someone loudly pushes a project everywhere without mentioning risks, they are shilling it.',
    exampleConversation: 'Dan: "Careful, he’s only shilling that token because he holds bags."',
    lofiComment: 'Lofi prefers showing working gameplay over loud shilling!',
    inlineEnglish: 'aggressively promoting for self-interest',
  },
  {
    id: 'based',
    term: 'Based',
    aliases: ['based'],
    category: 'Community Slang',
    simpleMeaning: 'Bold, authentic, admirable, and unapologetically smart.',
    beginnerExplanation:
      'High praise on CT when someone speaks truth, builds helpful tools, or stays generous without seeking clout.',
    exampleConversation: 'Mia: "They added offline meme exports and zero fake buttons."  |  Tom: "Super based."',
    lofiComment: 'Rescuing all 4 villagers before escaping? Ultra-based Yeti.',
    inlineEnglish: 'authentic and admirable',
  },
  {
    id: 'prob-nothing',
    term: 'Probably Nothing',
    aliases: ['probably nothing', 'prob nothing'],
    category: 'Community Slang',
    simpleMeaning: 'Sarcastic hint that something big is actually happening.',
    beginnerExplanation:
      'People post a huge announcement with "probably nothing" as ironic understatement when they think it is actually very important.',
    exampleConversation: 'Post: "Sui Clay Hackathon + Lofi Quest Meme Studio just dropped. Probably nothing."',
    lofiComment: 'Spoiler alert: it is definitely something!',
    inlineEnglish: 'sarcastically hinting something is actually big',
  },
  {
    id: 'exit-liquidity',
    term: 'Exit Liquidity',
    aliases: ['exit liquidity'],
    category: 'Risk & Security',
    simpleMeaning: 'Late buyers who end up buying coins from early insiders cashing out.',
    beginnerExplanation:
      'If hype peaks and insiders sell everything to eager newcomers arriving late, those newcomers become the insiders’ exit liquidity.',
    exampleConversation: 'Guide: "Wait for pullbacks and real fundamentals so you don’t become exit liquidity."',
    lofiComment: 'Remember: DYOR keeps you from becoming someone else’s exit liquidity.',
    inlineEnglish: 'late buyers funding early sellers’ cash-out',
  },
  {
    id: 'bagholder',
    term: 'Bagholder',
    aliases: ['bagholder', 'holding bags', 'heavy bags'],
    category: 'Trading & Market',
    simpleMeaning: 'Someone stuck holding an asset that dropped far in value.',
    beginnerExplanation:
      'Refers to holding onto losing tokens long after hype faded, hoping they eventually recover.',
    exampleConversation: 'Sam: "Still got 2021 meme tokens?"  |  Eli: "Yep, certified bagholder."',
    lofiComment: 'At least Lofi’s backpack only holds useful tools and shiny coins!',
    inlineEnglish: 'stuck holding depreciated tokens',
  },
  {
    id: 'tvl',
    term: 'TVL',
    aliases: ['tvl', 'total value locked'],
    category: 'Trading & Market',
    simpleMeaning: 'Total Value Locked.',
    beginnerExplanation:
      'Measures the total dollar value of crypto assets currently deposited inside a protocol’s smart contracts (like lending or liquidity pools).',
    exampleConversation: 'Analyst: "Sui DeFi TVL climbed steadily as new builders arrived."',
    lofiComment: 'Think of TVL as how much treasure is safely stored in the valley vault.',
    inlineEnglish: 'total value locked in a protocol',
  },
  {
    id: 'floor-price',
    term: 'Floor Price',
    aliases: ['floor price', 'floor'],
    category: 'Trading & Market',
    simpleMeaning: 'The lowest current asking price for an item in an NFT collection.',
    beginnerExplanation:
      'Looking at a Kiosk or marketplace collection, the floor price tells you the cheapest entry price to buy one right now.',
    exampleConversation: 'Buyer: "What’s the floor price on Frostpeak Scarf collectibles?"',
    lofiComment: 'In Lofi Quest’s local coin outfitter, prices stay fair and cozy!',
    inlineEnglish: 'lowest listed price in a collection',
  },
  {
    id: 'yeti',
    term: 'Yeti / Lofi',
    aliases: ['yeti', 'lofi', 'yeti clay'],
    category: 'Community Slang',
    simpleMeaning: 'Lofi the Yeti — beloved frosty mascot & Sui adventurer.',
    beginnerExplanation:
      'Represents playful chill perseverance in the Sui community and the star explorer of LOFI QUEST built for the Yeti Clay Hackathon.',
    exampleConversation: 'Frens: "Lofi leading newcomers through Sui slang and Frostpeak rescues!"',
    lofiComment: 'Hey, that’s me! Always here to help frens learn and adventure.',
    inlineEnglish: 'Lofi the Sui Yeti explorer',
  },
];

export const EXAMPLE_CT_PHRASES: readonly string[] = [
  'WAGMI',
  'GM frens! DYOR before you ape in, LFG!',
  'Stop the FUD, Sui builders are cooking with Move and zkLogin.',
  'Diamond hands never become exit liquidity — ser, stay based!',
  'Don’t get rekt by FOMO or a rug pull, probably nothing.',
];
