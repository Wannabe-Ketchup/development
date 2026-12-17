import { createHash } from 'node:crypto';

// 방 링크로 쓰일 수 있는 방 ID 원문 대신 분석 이벤트에 싣는 값. 방 ID가 난수라 솔트 없이도 되돌릴 수 없다
export class RoomKey {
  static of(roomId: string): string {
    return createHash('sha256').update(roomId).digest('hex');
  }
}
