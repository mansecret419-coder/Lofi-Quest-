import { RESCUE_AREA_ORDER, type RescueRewardConfig } from '../../src/types/rescue.ts';

/**
 * Configurable Rescue Mode reward schema.
 *
 * Per Founder decision:
 * - Small rewards are granted per mission part and one guaranteed main reward is
 *   granted to every player upon completing all 5 mission parts.
 * - Exact reward quantities / chest contents / bonus items remain UNDECIDED and
 *   must NOT be invented or hardcoded.
 * - All rewards remain strictly inside the game's off-chain economy (no SUI payouts).
 */
export function getRescueRewardConfig(): RescueRewardConfig {
  return {
    configured: false,
    offChainOnly: true,
    note: 'Pending Founder specification of exact per-mission and final operation reward quantities/items. No invented Coin or Crystal payouts are active.',
    tiers: [
      ...RESCUE_AREA_ORDER.map((area) => ({
        key: `mission_${area}`,
        scope: 'mission_part' as const,
        area,
        configured: false,
        description: `Configurable off-chain mission completion reward for ${area} (pending Founder approval).`,
      })),
      {
        key: 'operation_complete_frostpeak_rescue',
        scope: 'operation_complete' as const,
        configured: false,
        description:
          'Guaranteed off-chain main reward for completing all 5 Rescue Mode areas (pending Founder approval).',
      },
    ],
  };
}
