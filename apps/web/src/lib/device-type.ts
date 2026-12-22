export type DeviceType = 'mobile' | 'tablet' | 'pc';

interface DeviceHints {
  userAgent: string;
  maxTouchPoints: number;
}

const TABLET_PATTERN = /iPad|Tablet/i;
const MOBILE_PATTERN = /iPhone|iPod|Mobile/i;
const ANDROID_PATTERN = /Android/i;
const MAC_PATTERN = /Macintosh/;

// iPad Safari는 Mac으로 보이므로 터치 지점이 있는 Mac을 태블릿으로 본다
export function detectDeviceType({
  userAgent,
  maxTouchPoints,
}: DeviceHints): DeviceType {
  if (TABLET_PATTERN.test(userAgent)) return 'tablet';
  if (MOBILE_PATTERN.test(userAgent)) return 'mobile';
  if (ANDROID_PATTERN.test(userAgent)) return 'tablet';
  if (MAC_PATTERN.test(userAgent) && 0 < maxTouchPoints) return 'tablet';
  return 'pc';
}
