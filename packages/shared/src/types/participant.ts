import { WEARABLE } from '../constants/wearable.js';

export type Wearable = (typeof WEARABLE)[keyof typeof WEARABLE];

export interface Participant {
  id: string;
  nickname: string;
  statusMessage: string;
  // 방에 들어온 뒤 마친 바퀴(집중 + 휴식) 수. 들어오면 0
  completedCycles: number;
  // 입은 옷. 들어오면 null이고 선물 상자를 열 때마다 바뀐다
  wearable: Wearable | null;
}
