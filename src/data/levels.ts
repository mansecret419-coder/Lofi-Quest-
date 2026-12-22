import { IslandConfig, LevelConfig } from '../types/levels';

export const CAMPAIGN_OVERVIEW = {
  title: 'LOFI QUEST — THE LAST YETI',
  subtitle: 'Single-Player Story Campaign · 3 Islands • 15 Levels • 3 Boss Encounters',
  paragraphs: [
    'Long ago, the world was protected by an ancient force known as the Heart of Winter. It maintained the balance between cold and warmth across three islands. The Heart was watched over by the Guardian, an ancient protector created to preserve the natural balance. Over time, the Guardian became convinced that the only way to protect the world was to prevent change completely. It began spreading endless winter across the islands. The Yeti civilisation tried to stop it, but their settlements fell and their people disappeared. Their history was buried beneath the ice.',
    'Many years later, Lofi awakens alone in a frozen cave on Frostpeak Island. He has no memory of what happened and believes he may be the only Yeti left. His journey begins as a struggle to survive, but gradually becomes a mission to uncover the truth, collect the fragments of the Heart of Winter, and confront the Guardian.',
  ],
  rule: 'Story mode rule: This campaign is strictly single-player. Lofi is the only playable character. AI companions may appear in the story, but no other human players can join the campaign.',
  closingLine: 'The world is no longer frozen. But the journey is not over.',
};

export const STORY_ISLANDS: IslandConfig[] = [
  {
    id: 'frostpeak',
    worldNumber: 1,
    name: 'Frostpeak Island',
    worldLabel: 'World 1 · Levels 1–5 | The Beginning of Survival',
    subtitle: 'The Beginning of Survival',
    description:
      'Frostpeak is a cold, mountainous island covered in snow, pine forests, caves and abandoned structures. Lofi begins here knowing nothing about the Guardian. His first concern is surviving and discovering whether anyone once lived on the island.',
    mode: 'story',
    biome: 'alpine_day',
    levels: [
      {
        id: 'frostpeak-1',
        code: '1-1',
        islandId: 'frostpeak',
        islandName: 'Frostpeak Island',
        orderInIsland: 1,
        mode: 'story',
        title: 'The Awakening',
        subtitle: 'Wake in a frozen cave, gather berries and wood, build shelter, and survive the first night.',
        storyIntro:
          'Lofi wakes inside a frozen cave during a snowstorm. Outside, he discovers a vast, silent landscape. He gathers berries and branches and finds a place to shelter.',
        objectivesList: [
          'Learn movement and exploration',
          'Collect food and wood',
          'Build a basic shelter',
          'Survive the first night',
        ],
        objectiveTitle: 'Gather Food & Wood, Build Shelter & Survive Night',
        objectiveTotal: 4,
        endingText: 'A strange blue light shines from a distant mountain.',
        playableInVerticalSlice: true,
        recommendedPower: 1,
        rewardCoins: 150,
        rewardXp: 80,
      },
      {
        id: 'frostpeak-2',
        code: '1-2',
        islandId: 'frostpeak',
        islandName: 'Frostpeak Island',
        orderInIsland: 2,
        mode: 'story',
        title: 'The Frozen Forest',
        subtitle: 'Follow the blue light into the ice-covered forest and uncover the stone symbol.',
        storyIntro:
          'Lofi follows the light into a forest of ice-covered trees. He finds strange footprints, abandoned structures, a broken fireplace and a symbol carved into stone.',
        objectivesList: [
          'Explore the forest',
          'Gather materials',
          'Craft basic equipment',
          'Restore the fireplace',
        ],
        objectiveTitle: 'Explore Forest, Craft Gear & Restore Fireplace',
        objectiveTotal: 4,
        endingText: 'The symbol resembles a Yeti.',
        playableInVerticalSlice: true,
        recommendedPower: 2,
        rewardCoins: 180,
        rewardXp: 100,
      },
      {
        id: 'frostpeak-3',
        code: '1-3',
        islandId: 'frostpeak',
        islandName: 'Frostpeak Island',
        orderInIsland: 3,
        mode: 'story',
        title: 'The Abandoned Settlement',
        subtitle: 'Explore the old Yeti settlement, repair the bridge, and unlock the central building.',
        storyIntro:
          'Lofi discovers an old Yeti settlement with abandoned homes, broken bridges and frozen storage rooms. He finds a journal mentioning the Heart of Winter.',
        objectivesList: [
          'Explore the settlement',
          'Find missing journal pages',
          'Repair a bridge',
          'Unlock the central building',
        ],
        objectiveTitle: 'Find Journal Pages, Repair Bridge & Unlock Building',
        objectiveTotal: 4,
        endingText: 'The journal warns that the Guardian has awakened.',
        playableInVerticalSlice: true,
        recommendedPower: 3,
        rewardCoins: 210,
        rewardXp: 120,
      },
      {
        id: 'frostpeak-4',
        code: '1-4',
        islandId: 'frostpeak',
        islandName: 'Frostpeak Island',
        orderInIsland: 4,
        mode: 'story',
        title: 'The Mountain Passage',
        subtitle: 'Climb dangerous paths, solve the ancient puzzle, and retrieve the first fragment.',
        storyIntro:
          'The blue light leads Lofi to a high mountain cave. He climbs dangerous paths, crosses icy ledges and solves an ancient puzzle. Inside, he finds the first glowing crystal fragment and sees a vision of a huge figure beside a frozen structure.',
        objectivesList: [
          'Climb the mountain',
          'Navigate the caves',
          'Solve the puzzle',
          'Retrieve the fragment',
        ],
        objectiveTitle: 'Solve Mountain Puzzle & Retrieve Fragment 1',
        objectiveTotal: 3,
        endingText: 'The figure turns towards Lofi.',
        playableInVerticalSlice: true,
        recommendedPower: 4,
        rewardCoins: 250,
        rewardXp: 150,
      },
      {
        id: 'frostpeak-5',
        code: '1-5',
        islandId: 'frostpeak',
        islandName: 'Frostpeak Island',
        orderInIsland: 5,
        mode: 'story',
        title: 'The Frostpeak Sentinel',
        subtitle: 'Boss Encounter — Overcome the Frostpeak Sentinel and uncover the ancient map.',
        storyIntro:
          'An ancient protector called the Frostpeak Sentinel awakens at a frozen monument. Lofi must overcome it to reach the passage beyond the island. After the encounter, he discovers an ancient map showing another island across the frozen sea.',
        objectivesList: [
          'Overcome the Frostpeak Sentinel',
          'Discover the ancient map beyond the monument',
        ],
        objectiveTitle: 'Defeat Frostpeak Sentinel & Claim Ancient Map',
        objectiveTotal: 2,
        endingText:
          'Ending cinematic: a mysterious ship is visible near the distant Frozen Tundra.',
        isBoss: true,
        bossName: 'Frostpeak Sentinel',
        playableInVerticalSlice: true,
        recommendedPower: 5,
        rewardCoins: 320,
        rewardXp: 200,
      },
    ],
  },
  {
    id: 'tundra',
    worldNumber: 2,
    name: 'Frozen Tundra',
    worldLabel: 'World 2 · Levels 1–5 | The Truth Beneath the Ice',
    subtitle: 'The Truth Beneath the Ice',
    description:
      'Frozen Tundra is harsher than Frostpeak, surrounded by frozen waters, icebergs, cliffs and shipwrecks. Lofi follows the map, believing the island holds answers about the Guardian and the disappearance of the Yeti.',
    mode: 'story',
    biome: 'frozen_tundra',
    levels: [
      {
        id: 'tundra-1',
        code: '2-1',
        islandId: 'tundra',
        islandName: 'Frozen Tundra',
        orderInIsland: 1,
        mode: 'story',
        title: 'Across the Frozen Sea',
        subtitle: 'Navigate floating ice after a storm damages your raft and reach the Tundra shore.',
        storyIntro:
          'Lofi builds a small raft and travels across the frozen waters. A storm damages it, and he washes ashore on the Tundra.',
        objectivesList: [
          'Collect repair materials',
          'Navigate floating ice',
          'Avoid environmental hazards',
          'Reach the island',
        ],
        objectiveTitle: 'Gather Repair Materials & Reach the Tundra',
        objectiveTotal: 4,
        endingText: 'He discovers a large shipwreck.',
        playableInVerticalSlice: true,
        recommendedPower: 6,
        rewardCoins: 260,
        rewardXp: 170,
      },
      {
        id: 'tundra-2',
        code: '2-2',
        islandId: 'tundra',
        islandName: 'Frozen Tundra',
        orderInIsland: 2,
        mode: 'story',
        title: 'The Lost Expedition',
        subtitle: 'Search the shipwreck for the captain’s journal and recover the navigation device.',
        storyIntro:
          "Inside the wreck, Lofi finds supplies, maps and records from an expedition that searched for the Heart of Winter. The captain's journal reveals that the Guardian once protected all three islands.",
        objectivesList: [
          'Explore the wreck',
          'Find the journal',
          "Restore the ship's mechanisms",
          'Recover a navigation device',
        ],
        objectiveTitle: 'Find Journal, Restore Mechanisms & Recover Device',
        objectiveTotal: 4,
        endingText: "The records point towards the Guardian's distant fortress.",
        playableInVerticalSlice: true,
        recommendedPower: 7,
        rewardCoins: 290,
        rewardXp: 190,
      },
      {
        id: 'tundra-3',
        code: '2-3',
        islandId: 'tundra',
        islandName: 'Frozen Tundra',
        orderInIsland: 3,
        mode: 'story',
        title: 'The Ice Caverns',
        subtitle: 'Solve crystal puzzles inside underground caverns and retrieve the second Heart fragment.',
        storyIntro:
          'The navigation device leads Lofi into enormous underground caverns filled with glowing crystals and Yeti markings. He finds the second Heart fragment, disturbing something beneath the ice.',
        objectivesList: [
          'Explore the caverns',
          'Solve crystal puzzles',
          'Navigate unstable passages',
          'Retrieve the fragment',
        ],
        objectiveTitle: 'Solve Crystal Puzzles & Retrieve Fragment 2',
        objectiveTotal: 3,
        endingText: 'A voice warns:',
        endingQuote: 'You are searching for something that must remain forgotten.',
        playableInVerticalSlice: true,
        recommendedPower: 8,
        rewardCoins: 320,
        rewardXp: 210,
      },
      {
        id: 'tundra-4',
        code: '2-4',
        islandId: 'tundra',
        islandName: 'Frozen Tundra',
        orderInIsland: 4,
        mode: 'story',
        title: 'The Frozen Fortress',
        subtitle: 'Uncover Yeti elder records in the ice-cliff fortress and unlock the central chamber.',
        storyIntro:
          "Lofi explores an abandoned fortress built into the ice cliffs. Records reveal that the Yeti elders hid the Heart's fragments across the islands so the Guardian could not control them all.",
        objectivesList: [
          'Explore the fortress',
          'Discover hidden records',
          'Activate ancient mechanisms',
          'Unlock the central chamber',
        ],
        objectiveTitle: 'Find Elder Records & Unlock Central Chamber',
        objectiveTotal: 4,
        endingText: 'A vision reveals that the final fragment is on Frostfall.',
        playableInVerticalSlice: true,
        recommendedPower: 9,
        rewardCoins: 360,
        rewardXp: 240,
      },
      {
        id: 'tundra-5',
        code: '2-5',
        islandId: 'tundra',
        islandName: 'Frozen Tundra',
        orderInIsland: 5,
        mode: 'story',
        title: 'The Tundra Behemoth',
        subtitle: 'Boss Encounter — Overcome the Tundra Behemoth and repair the ancient vessel.',
        storyIntro:
          'An enormous creature awakens beneath a frozen lake, guarding the passage to Frostfall. Lofi must overcome the Tundra Behemoth and reach an ancient vessel. He repairs it and sets sail.',
        objectivesList: [
          'Overcome the Tundra Behemoth',
          'Reach and repair the ancient vessel to set sail',
        ],
        objectiveTitle: 'Defeat Tundra Behemoth & Repair Ancient Vessel',
        objectiveTotal: 2,
        endingText:
          'Ending cinematic: Frostfall appears beyond the storm, with green land, waterfalls and purple crystals beneath a darkening sky.',
        isBoss: true,
        bossName: 'Tundra Behemoth',
        playableInVerticalSlice: true,
        recommendedPower: 10,
        rewardCoins: 420,
        rewardXp: 280,
      },
    ],
  },
  {
    id: 'frostfall',
    worldNumber: 3,
    name: 'Frostfall',
    worldLabel: 'World 3 · Levels 1–5 | The Lost Winter',
    subtitle: 'The Lost Winter',
    description:
      "Frostfall is unlike the other islands. It was once covered in snow, but its winter has weakened. Green land, waterfalls and enormous purple crystals now shape its landscape. The warmth is unstable because the Guardian is draining the Heart's remaining energy. Here Lofi encounters the Frost Spirit and the Thaw Fox.",
    mode: 'story',
    biome: 'frostfall_valley',
    levels: [
      {
        id: 'frostfall-1',
        code: '3-1',
        islandId: 'frostfall',
        islandName: 'Frostfall',
        orderInIsland: 1,
        mode: 'story',
        title: 'The Island That Lost Its Winter',
        subtitle: 'Investigate the strange purple crystals and rescue the weakened Thaw Fox.',
        storyIntro:
          'Lofi arrives and finds a landscape where green areas sit beside places beginning to freeze. He rescues a weakened Thaw Fox trapped near strange crystals.',
        objectivesList: [
          'Explore Frostfall',
          'Investigate the purple crystals',
          'Rescue the fox',
        ],
        objectiveTitle: 'Investigate Purple Crystals & Rescue the Thaw Fox',
        objectiveTotal: 3,
        endingText: 'The fox leads him towards an ancient mountain shrine.',
        playableInVerticalSlice: true,
        recommendedPower: 11,
        rewardCoins: 380,
        rewardXp: 260,
      },
      {
        id: 'frostfall-2',
        code: '3-2',
        islandId: 'frostfall',
        islandName: 'Frostfall',
        orderInIsland: 2,
        mode: 'story',
        title: 'The Frost Spirit',
        subtitle: "Meet the Frost Spirit at the shrine, complete its trials, and restore its energy.",
        storyIntro:
          "At the shrine, Lofi meets the Frost Spirit, an ancient presence connected to Frostfall's winter. It explains that the Guardian is drawing energy from the Heart, disrupting the island's natural balance.",
        objectivesList: [
          "Complete the spirit's trials",
          'Explore the shrine',
          'Restore its energy',
          "Learn the Guardian's location",
        ],
        objectiveTitle: "Complete Spirit's Trials & Restore Shrine Energy",
        objectiveTotal: 4,
        endingText: 'The Frost Spirit opens a path to the Crystal Peaks.',
        playableInVerticalSlice: true,
        recommendedPower: 12,
        rewardCoins: 420,
        rewardXp: 290,
      },
      {
        id: 'frostfall-3',
        code: '3-3',
        islandId: 'frostfall',
        islandName: 'Frostfall',
        orderInIsland: 3,
        mode: 'story',
        title: 'The Returning Cold',
        subtitle: 'Activate crystal towers, protect the Thaw Fox, and claim the final fragment.',
        storyIntro:
          'A powerful storm spreads across Frostfall. Snow falls over the green landscape, waterfalls freeze and purple crystals glow intensely. The Guardian has sensed Lofi and is pulling the island into endless winter.',
        objectivesList: [
          'Navigate changing conditions',
          'Activate crystal towers',
          'Protect the Thaw Fox',
          'Stop the spreading frost',
        ],
        objectiveTitle: 'Activate Crystal Towers & Retrieve Final Fragment',
        objectiveTotal: 4,
        endingText: 'Lofi finds the final fragment inside a giant purple crystal.',
        playableInVerticalSlice: true,
        recommendedPower: 13,
        rewardCoins: 460,
        rewardXp: 320,
      },
      {
        id: 'frostfall-4',
        code: '3-4',
        islandId: 'frostfall',
        islandName: 'Frostfall',
        orderInIsland: 4,
        mode: 'story',
        title: "The Guardian's Domain",
        subtitle: 'Activate the three fragments, pass the final trials, and unlock the fortress.',
        storyIntro:
          'Lofi combines the fragments and opens a hidden doorway to the Guardian’s fortress. The Frost Spirit reveals that the Guardian was created to protect the Heart, but became obsessed with preventing change. Lofi learns that the last Yeti elders hid him in an ancient protective chamber, hoping he would one day restore the Heart.',
        objectivesList: [
          'Activate the fragments',
          'Complete the final trials',
          'Unlock the fortress',
        ],
        objectiveTitle: 'Activate Fragments & Unlock the Fortress',
        objectiveTotal: 4,
        endingText: 'The gates close and the Guardian says:',
        endingQuote: 'You have travelled far, little Yeti. But this is where your journey ends.',
        playableInVerticalSlice: true,
        recommendedPower: 14,
        rewardCoins: 500,
        rewardXp: 360,
      },
      {
        id: 'frostfall-5',
        code: '3-5',
        islandId: 'frostfall',
        islandName: 'Frostfall',
        orderInIsland: 5,
        mode: 'story',
        title: 'The Last Guardian',
        subtitle: 'Final 3-Phase Boss Encounter — Defeat the Guardian and restore the Heart of Winter.',
        storyIntro:
          'In the fortress, Lofi finds the Heart of Winter suspended above an ancient structure. The Guardian reveals that the elders hid Lofi before the world fell, believing he could restore the Heart.',
        objectivesList: [
          'Phase 1: The Frozen Protector — survive ice abilities and arena hazards',
          'Phase 2: The Ancient Power — overcome the shifting arena',
          "Phase 3: The Heart's Last Light — weaken the Guardian and restore the Heart of Winter",
        ],
        objectiveTitle: 'Defeat the Guardian & Restore the Heart of Winter',
        objectiveTotal: 4,
        endingText:
          "Lofi defeats the Guardian, then restores the Heart using the fragments. The Guardian's corrupted power fades and the endless winter ends. In the closing cinematic, the sky clears, waterfalls flow and flowers emerge. The Thaw Fox stands beside Lofi as he sees distant lights and movement on another island. He may not be the last Yeti after all.",
        closingLine: 'The world is no longer frozen. But the journey is not over.',
        isBoss: true,
        bossName: 'The Guardian',
        bossPhases: [
          {
            phase: 1,
            title: 'The Frozen Protector',
            description: 'The Guardian uses ice abilities and arena hazards.',
          },
          {
            phase: 2,
            title: 'The Ancient Power',
            description: 'The arena changes as the Guardian reveals its strength.',
          },
          {
            phase: 3,
            title: "The Heart's Last Light",
            description: "The fragments weaken the Guardian's connection to the Heart, creating Lofi's final opportunity.",
          },
        ],
        playableInVerticalSlice: true,
        recommendedPower: 15,
        rewardCoins: 650,
        rewardXp: 500,
      },
    ],
  },
];

export const RESCUE_ISLANDS: IslandConfig[] = [
  {
    id: 'moonruins',
    worldNumber: 0,
    name: 'Moonlit Ruins',
    worldLabel: 'Rescue Mode | Separate Operation',
    subtitle: 'Night-time bridges & caged villagers',
    description:
      'A separate rescue expedition outside the single-player Story Campaign. Cross swaying bridges and free stranded villagers.',
    mode: 'rescue',
    biome: 'twilight_ruins',
    levels: [
      {
        id: 'moonruins-1',
        code: 'R-1',
        islandId: 'moonruins',
        islandName: 'Moonlit Ruins',
        orderInIsland: 1,
        mode: 'rescue',
        title: 'Rescue the Stranded Villagers',
        subtitle: 'Cross the swaying bridge, evade slimes, and free 3 villagers.',
        storyIntro:
          'Stranded villagers are trapped inside moonlit ruin cages across the swaying chasm bridge.',
        objectivesList: ['Rescue 3 Villagers', 'Reach the Moonlit Escape Portal'],
        objectiveTitle: 'Rescue 3 Villagers',
        objectiveTotal: 3,
        endingText: 'All 3 villagers escaped safely through the Moonlit Portal.',
        playableInVerticalSlice: true,
        recommendedPower: 1,
        rewardCoins: 180,
        rewardXp: 100,
      },
    ],
  },
];

export const ISLANDS: IslandConfig[] = [...STORY_ISLANDS, ...RESCUE_ISLANDS];

export const STORY_LEVELS: LevelConfig[] = STORY_ISLANDS.flatMap((island) => island.levels);
export const RESCUE_LEVELS: LevelConfig[] = RESCUE_ISLANDS.flatMap((island) => island.levels);
export const ALL_LEVELS: LevelConfig[] = [...STORY_LEVELS, ...RESCUE_LEVELS];

export const STORY_PRIMARY_LEVEL = STORY_LEVELS[0];
export const RESCUE_PRIMARY_LEVEL = RESCUE_LEVELS[0];

export function getLevelById(id: string): LevelConfig {
  return ALL_LEVELS.find((lvl) => lvl.id === id) || STORY_PRIMARY_LEVEL;
}

export function getNextStoryLevel(currentLevelId: string): LevelConfig | null {
  const idx = STORY_LEVELS.findIndex((lvl) => lvl.id === currentLevelId);
  if (idx === -1 || idx + 1 >= STORY_LEVELS.length) return null;
  return STORY_LEVELS[idx + 1];
}

export function getPreviousStoryLevel(currentLevelId: string): LevelConfig | null {
  const idx = STORY_LEVELS.findIndex((lvl) => lvl.id === currentLevelId);
  if (idx <= 0) return null;
  return STORY_LEVELS[idx - 1];
}

export function isStoryLevelUnlocked(levelId: string, completedLevelIds: string[]): boolean {
  const idx = STORY_LEVELS.findIndex((lvl) => lvl.id === levelId);
  if (idx === -1) return false;
  if (idx === 0) return true;
  return completedLevelIds.includes(STORY_LEVELS[idx - 1].id);
}

export function getNextUncompletedStoryLevel(completedLevelIds: string[]): LevelConfig {
  return STORY_LEVELS.find((lvl) => !completedLevelIds.includes(lvl.id)) || STORY_PRIMARY_LEVEL;
}
