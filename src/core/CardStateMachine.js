import { EVENTS } from './events.js';

export const CARD_STATES = Object.freeze({
  COVER: 'COVER',
  INTRO: 'INTRO',
  SCENE: 'SCENE',
  PHOTO_VIEWER: 'PHOTO_VIEWER',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [CARD_STATES.COVER]: [CARD_STATES.INTRO, CARD_STATES.SCENE],
  [CARD_STATES.INTRO]: [CARD_STATES.SCENE, CARD_STATES.COVER],
  [CARD_STATES.SCENE]: [CARD_STATES.PHOTO_VIEWER, CARD_STATES.INTRO, CARD_STATES.COVER],
  [CARD_STATES.PHOTO_VIEWER]: [CARD_STATES.SCENE],
});

/**
 * 全局贺卡生命周期状态机
 * 统一管理 COVER -> INTRO -> SCENE <-> PHOTO_VIEWER 流转。
 */
export class CardStateMachine {
  constructor(eventBus, initialState = CARD_STATES.COVER) {
    this._bus = eventBus;
    this._state = initialState;
  }

  get current() {
    return this._state;
  }

  canTransition(nextState) {
    const allowed = ALLOWED_TRANSITIONS[this._state] || [];
    return allowed.includes(nextState);
  }

  transition(nextState, context = {}) {
    if (nextState === this._state) return false;
    if (!this.canTransition(nextState)) {
      console.warn(`[CardStateMachine] 忽略非法状态流转: ${this._state} -> ${nextState}`);
      return false;
    }
    const prevState = this._state;
    this._state = nextState;
    this._bus.emit(EVENTS.STATE_CHANGED, {
      from: prevState,
      to: nextState,
      context,
    });
    return true;
  }
}
