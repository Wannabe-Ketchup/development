import * as amplitude from '@amplitude/analytics-browser';
import { POMODORO_PATH } from './room-id';

const ROOM_PATH_PATTERN = new RegExp(`${POMODORO_PATH}/[^/?#\\s]+`, 'g');
const MASKED_ROOM_PATH = `${POMODORO_PATH}/:id`;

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
): void {
  const hasApiKey = apiKey !== undefined && apiKey.trim() !== '';
  if (!isProductionBuild || !hasApiKey) return;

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
}
