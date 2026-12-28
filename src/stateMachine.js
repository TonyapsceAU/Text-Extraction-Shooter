export const GamePhase = Object.freeze({
  HIDEOUT: "HIDEOUT",
  IN_RAID: "IN_RAID",
  EXTRACTING: "EXTRACTING",
  RAID_RESULT: "RAID_RESULT"
});

const transitions = {
  [GamePhase.HIDEOUT]: [GamePhase.IN_RAID],
  [GamePhase.IN_RAID]: [GamePhase.EXTRACTING, GamePhase.RAID_RESULT],
  [GamePhase.EXTRACTING]: [GamePhase.IN_RAID, GamePhase.RAID_RESULT],
  [GamePhase.RAID_RESULT]: [GamePhase.HIDEOUT]
};

export class GameStateMachine {
  constructor(initialPhase = GamePhase.HIDEOUT) {
    this.phase = initialPhase;
  }

  canTransition(target) {
    return transitions[this.phase]?.includes(target) ?? false;
  }

  transition(target) {
    if (!this.canTransition(target)) {
      throw new Error(`Invalid phase transition: ${this.phase} -> ${target}`);
    }
    this.phase = target;
    return this.phase;
  }

  reset(phase = GamePhase.HIDEOUT) {
    if (!Object.values(GamePhase).includes(phase)) {
      throw new Error(`Unknown game phase: ${phase}`);
    }
    this.phase = phase;
    return this.phase;
  }
}
