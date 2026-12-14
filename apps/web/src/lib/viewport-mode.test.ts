import { getRoomViewportMode } from './viewport-mode';

describe('getRoomViewportMode', () => {
  it('웹은 너비 870부터 데스크톱과 같은 방을 표시한다', () => {
    expect(getRoomViewportMode(869, false)).toBe('mobile');
    expect(getRoomViewportMode(870, false)).toBe('desktop');
  });

  it('Android 앱은 작은 가로 창에서도 데스크톱과 같은 방을 표시한다', () => {
    expect(getRoomViewportMode(640, true)).toBe('desktop');
  });
});
