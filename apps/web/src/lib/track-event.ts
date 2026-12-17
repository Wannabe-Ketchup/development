import type {
  AnalyticsEventProperties,
  WebAnalyticsEventName,
} from '@pomodoro/shared';

// SDK를 import하지 않는다. 홈 프리렌더(SSR 빌드)가 이 파일을 불러도 안전해야 한다
// 속성 타입은 trackEvent 오버로드가 이벤트별로 검사하고, sender는 SDK 경계라 일반 객체로 받는다
type Sender = (
  name: WebAnalyticsEventName,
  properties: Record<string, unknown>,
) => void;

type NoPropertyEventName = {
  [N in WebAnalyticsEventName]: AnalyticsEventProperties[N] extends Record<
    string,
    never
  >
    ? N
    : never;
}[WebAnalyticsEventName];
type PropertyEventName = Exclude<WebAnalyticsEventName, NoPropertyEventName>;

let sender: Sender | undefined;
let deviceId: string | undefined;

export function registerAnalyticsSender(
  nextSender: Sender,
  nextDeviceId: string,
): void {
  sender = nextSender;
  deviceId = nextDeviceId;
}

// 분석이 켜지지 않았으면(로컬·GPC) 아무것도 하지 않는다
export function trackEvent(name: NoPropertyEventName): void;
export function trackEvent<N extends PropertyEventName>(
  name: N,
  properties: AnalyticsEventProperties[N],
): void;
export function trackEvent(
  name: WebAnalyticsEventName,
  properties: Record<string, unknown> = {},
): void {
  sender?.(name, properties);
}

// 없으면 api가 서버 이벤트를 보내지 않는다
export function getAnalyticsDeviceId(): string | undefined {
  return deviceId;
}
