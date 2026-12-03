export interface Notice {
  title: string;
  body: string;
}

// 서버에서 배포 없이 고치는 파일이다(nginx가 dist 밖의 파일을 내준다)
const NOTICE_PATH = '/notice.json';

// 운영자가 직접 고치는 파일이라 없거나 형식이 틀리면 공지가 없는 것으로 본다
export async function fetchNotice(): Promise<Notice | null> {
  try {
    const response = await fetch(NOTICE_PATH);
    if (!response.ok) return null;
    return parseNotice(await response.json());
  } catch {
    return null;
  }
}

function parseNotice(value: unknown): Notice | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return null;
  const { title, body } = value as Record<string, unknown>;
  if (!isFilledString(title) || !isFilledString(body)) return null;
  return { title, body };
}

function isFilledString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}
