import { GameMode, HudSnapshot, PlayerCosmetic, RunResult } from '../types/game';

export interface TouchInputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  interact: boolean;
}

export interface SceneLaunchData {
  levelId: string;
  levelName: string;
  mode: GameMode;
  cosmetic: PlayerCosmetic;
  touchInput: TouchInputState;
  callbacks: {
    onHudUpdate: (snapshot: HudSnapshot) => void;
    onRunComplete: (result: RunResult) => void;
    onTogglePauseRequest: () => void;
  };
}
