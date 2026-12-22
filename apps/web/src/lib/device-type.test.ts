import { detectDeviceType } from './device-type';

const ANDROID_PHONE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';

describe('detectDeviceType', () => {
  it.each([
    {
      device: '안드로이드 폰',
      userAgent: ANDROID_PHONE,
      touch: 5,
      type: 'mobile',
    },
    { device: '아이폰', userAgent: IPHONE, touch: 5, type: 'mobile' },
    { device: '아이패드', userAgent: IPAD, touch: 5, type: 'tablet' },
    { device: '터치 Mac(아이패드)', userAgent: MAC, touch: 5, type: 'tablet' },
    { device: '데스크톱 Mac', userAgent: MAC, touch: 0, type: 'pc' },
    { device: '데스크톱 Windows', userAgent: WINDOWS, touch: 0, type: 'pc' },
  ])(
    '$device 브라우저 정보는 $type으로 분류한다',
    ({ userAgent, touch, type }) => {
      // given
      const nav = { userAgent, maxTouchPoints: touch };

      // when
      const result = detectDeviceType(nav);

      // then
      expect(result).toBe(type);
    },
  );
});
