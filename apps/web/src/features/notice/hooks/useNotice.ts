import { useCallback, useEffect, useState } from 'react';
import { fetchNotice, type Notice } from '@/api/notice';

const DISMISSED_NOTICE_HASH_KEY = 'dismissedNoticeHash';

interface LoadedNotice {
  notice: Notice;
  hash: string;
}

// 다시 보지 않기로 닫을 때만 기록한다. 그냥 닫으면 다음에 페이지를 열 때(새로고침 포함) 다시 뜬다
export function useNotice(): {
  notice: Notice | null;
  dismissNotice: (shouldNeverShowAgain: boolean) => void;
} {
  const [loaded, setLoaded] = useState<LoadedNotice | null>(null);

  useEffect(() => {
    let isCancelled = false;
    void (async () => {
      const notice = await fetchNotice();
      if (notice === null) return;
      const hash = await hashNotice(notice);
      if (isCancelled || readDismissedHash() === hash) return;
      setLoaded({ notice, hash });
    })();
    return () => {
      isCancelled = true;
    };
  }, []);

  const dismissNotice = useCallback(
    (shouldNeverShowAgain: boolean) => {
      if (loaded && shouldNeverShowAgain) writeDismissedHash(loaded.hash);
      setLoaded(null);
    },
    [loaded],
  );

  return { notice: loaded?.notice ?? null, dismissNotice };
}

// 내용(제목+본문)의 해시가 공지를 구분하는 값이다. 한 글자라도 바뀌면 새 공지다
async function hashNotice({ title, body }: Notice): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify({ title, body }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

// 저장소를 막은 브라우저는 이름에 접근만 해도 예외가 나므로 접근까지 try 안에서 한다.
// 읽지 못하면 기록이 없는 것으로 보고, 쓰지 못하면 다음에 다시 보일 뿐이다
function readDismissedHash(): string | null {
  try {
    return localStorage.getItem(DISMISSED_NOTICE_HASH_KEY);
  } catch {
    return null;
  }
}

function writeDismissedHash(hash: string): void {
  try {
    localStorage.setItem(DISMISSED_NOTICE_HASH_KEY, hash);
  } catch {
    // 무시한다
  }
}
