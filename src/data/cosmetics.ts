import type { PlayerCosmetic } from '../types/game.ts';
import type { KioskListingItem } from '../types/sui.ts';

export const COSMETIC_CATALOG: PlayerCosmetic[] = [
  {
    id: 'classic-explorer',
    name: 'Classic Explorer',
    description: 'Signature azure scarf and sturdy brown expedition pack.',
    scarfColor: '#1b64b8',
    scarfAccent: '#38bdf8',
    backpackColor: '#8d5630',
    unlocked: true,
    source: 'local',
    priceCoins: 0,
  },
  {
    id: 'crimson-ranger',
    name: 'Crimson Ranger',
    description: 'Ember-red scarf woven for night-watch rescues.',
    scarfColor: '#c82838',
    scarfAccent: '#fb7185',
    backpackColor: '#5b3822',
    unlocked: false,
    source: 'local',
    priceCoins: 250,
  },
  {
    id: 'glacier-knight',
    name: 'Glacier Knight',
    description: 'Frost-cyan crest cape forged for Citadel scouts.',
    scarfColor: '#0e7490',
    scarfAccent: '#67e8f9',
    backpackColor: '#475569',
    unlocked: false,
    source: 'local',
    priceCoins: 450,
  },
  {
    id: 'sui-champion',
    name: 'Sui Champion Crest',
    description: 'Ceremonial Sui-droplet cloak (Kiosk collectible preview when Move contract is configured).',
    scarfColor: '#1d4ed8',
    scarfAccent: '#93c5fd',
    backpackColor: '#1e293b',
    unlocked: false,
    source: 'onchain',
    priceSui: '1.50 SUI',
  },
];

export const KIOSK_PREVIEW_ITEMS: KioskListingItem[] = [
  {
    itemId: 'preview-sui-champion-cloak',
    name: 'Sui Champion Crest Cloak',
    description: 'Onchain Kiosk cosmetic preview. Deploy Move Kiosk + TransferPolicy to enable live SUI purchase.',
    priceMist: '1500000000',
    priceSuiDisplay: '1.50 SUI',
    cosmeticId: 'sui-champion',
    sellerAddress: '0x0000...kiosk_preview',
    source: 'catalog_preview',
  },
  {
    itemId: 'preview-frost-crystal-lantern',
    name: 'Frost Crystal Lantern Relic',
    description: 'Collectors pass preview for upcoming Glacier Citadel Kiosk drops.',
    priceMist: '2500000000',
    priceSuiDisplay: '2.50 SUI',
    sellerAddress: '0x0000...kiosk_preview',
    source: 'catalog_preview',
  },
];

export const LOADING_TIPS: string[] = [
  'Collect resources and solve puzzles to survive!',
  'Push crates onto glowing runes to unlock stone barriers.',
  'Watch slime patrol patterns before crossing snowy bridges.',
  'Press E or the Fist button near cages to rescue stranded villagers.',
  'Link a Sui wallet or zkLogin account anytime without losing local progress.',
];
