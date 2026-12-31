import * as amplitude from '@amplitude/analytics-browser';
import { detectDeviceType } from './device-type';
import { POMODORO_PATH } from './room-id';
import { registerAnalyticsSender } from './track-event';

const ROOM_PATH_PATTERN = new RegExp(`${POMODORO_PATH}/[^/?#\\s]+`, 'g');
const MASKED_ROOM_PATH = `${POMODORO_PATH}/:id`;
const DEVICE_ID_STORAGE_KEY = 'pomodoro-analytics-device-id';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RELAY_URL = '/relay';

export function maskRoomPath<T>(value: T): T {
  if (typeof value === 'string')
    return value.replace(ROOM_PATH_PATTERN, MASKED_ROOM_PATH) as T;
  if (Array.isArray(value)) return value.map(maskRoomPath) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, maskRoomPath(item)]),
    ) as T;
  }
  return value;
}

export function initAnalytics(
  apiKey: string | undefined = import.meta.env.VITE_AMPLITUDE_API_KEY,
  isProductionBuild: boolean = import.meta.env.PROD,
  nav: Navigator = navigator,
  storage: Storage = localStorage,
): void {
  const hasApiKey = apiKey !== undefined && apiKey.trim() !== '';
  const isOptedOut =
    (nav as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true;
  if (!isProductionBuild || !hasApiKey || isOptedOut) return;

  const deviceId = loadOrCreateDeviceId(storage);
  if (!deviceId) return;

  amplitude.add({
    name: 'mask-room-path',
    type: 'enrichment',
    execute: async (event) => ({
      ...event,
      event_properties: maskRoomPath(event.event_properties),
      user_properties: maskRoomPath(event.user_properties),
    }),
  });
  amplitude.init(apiKey, {
    deviceId,
    serverUrl: RELAY_URL,
    identityStorage: 'localStorage',
    trackingOptions: { ipAddress: false },
    autocapture: {
      pageViews: true,
      sessions: true,
      attribution: true,
      formInteractions: false,
      elementInteractions: false,
      fileDownloads: false,
      pageUrlEnrichment: false,
    },
  });
  amplitude.identify(
    new amplitude.Identify().set('device_type', detectDeviceType(nav)),
  );
  registerAnalyticsSender(
    (name, properties) => amplitude.track(name, properties),
    deviceId,
  );
}

// api가 UUID만 받으므로 깨진 값은 새로 만든다. 보안 컨텍스트가 아니면(HTTP) 만들 수 없어 분석을 켜지 않는다
function loadOrCreateDeviceId(storage: Storage): string | undefined {
  const saved = storage.getItem(DEVICE_ID_STORAGE_KEY);
  if (saved && UUID_PATTERN.test(saved)) return saved;
  if (typeof crypto.randomUUID !== 'function') return undefined;
  const created = crypto.randomUUID();
  storage.setItem(DEVICE_ID_STORAGE_KEY, created);
  return created;
}
