import { useEffect } from 'react';
import { act, render, screen } from '@testing-library/react';
import { RoomViewportStage } from './RoomViewportStage';

function setWindowSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: height,
  });
}

describe('RoomViewportStage', () => {
  const originalSize = {
    width: window.innerWidth,
    height: window.innerHeight,
  };

  afterEach(() => {
    setWindowSize(originalSize.width, originalSize.height);
  });

  it('방은 낮고 좁은 창에서도 안내 없이 화면을 그린다', () => {
    // given
    const sizes = [
      { width: 1200, height: 300 },
      { width: 1080, height: 500 },
      { width: 393, height: 852 },
    ];

    for (const size of sizes) {
      setWindowSize(size.width, size.height);

      // when
      const { unmount } = render(
        <RoomViewportStage compact={<p>mobile 화면</p>}>
          <p>방 화면</p>
        </RoomViewportStage>,
      );

      // then
      expect(
        screen.queryByText('방 화면') ?? screen.queryByText('mobile 화면'),
      ).not.toBeNull();
      unmount();
    }
  });

  it('방 바깥 컨테이너는 화면 크기를 유지한다', () => {
    // given
    const sizes = [
      { width: 1080, height: 500 },
      { width: 1440, height: 820 },
      { width: 2560, height: 1440 },
    ];

    for (const size of sizes) {
      setWindowSize(size.width, size.height);

      // when
      const { unmount } = render(
        <RoomViewportStage compact={null}>
          <p>방 화면</p>
        </RoomViewportStage>,
      );

      // then
      screen.getByText('방 화면');
      const room = screen.getByTestId('desktop-room');
      expect(room.style.transform).toBe('');
      expect(room.className).toContain('overflow-hidden');
      unmount();
    }
  });

  it('좁은 화면이면 layout에 맞는 좁은 화면용 페이지를 보여 준다', () => {
    // given
    setWindowSize(393, 852);

    // when
    render(
      <RoomViewportStage compact={<p>mobile 화면</p>}>
        <p>방 화면</p>
      </RoomViewportStage>,
    );

    // then
    screen.getByText('mobile 화면');
    expect(screen.queryByText('방 화면')).toBeNull();
  });

  it('중간 화면에서 데스크톱으로 전환해도 방을 다시 마운트하지 않는다', () => {
    setWindowSize(914, 412);
    const onMount = vi.fn();
    function RoomProbe() {
      useEffect(onMount, []);
      return <p>방 화면</p>;
    }
    render(
      <RoomViewportStage compact={null}>
        <RoomProbe />
      </RoomViewportStage>,
    );
    screen.getByText('방 화면');

    act(() => {
      setWindowSize(1440, 900);
      window.dispatchEvent(new Event('resize'));
    });

    screen.getByText('방 화면');
    expect(onMount).toHaveBeenCalledTimes(1);
  });
});
