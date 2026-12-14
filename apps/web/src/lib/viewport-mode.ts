export const MOBILE_MAX_WIDTH_PX = 870;

// MainActivity가 붙이는 식별자. 일반 Android 브라우저는 웹의 너비 기준을 따른다.
export function isAndroidApp() {
  return navigator.userAgent.includes(' PomodoroAndroid/');
}

export function getRoomViewportMode(width: number, inAndroidApp: boolean) {
  return !inAndroidApp && width < MOBILE_MAX_WIDTH_PX ? 'mobile' : 'desktop';
}
