import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchNotice } from './notice';

function stubFetchResponse(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

describe('fetchNotice', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('응답이 404이면 null을 반환한다', async () => {
    // given
    stubFetchResponse(new Response('not found', { status: 404 }));

    // when
    const notice = await fetchNotice();

    // then
    expect(notice).toBeNull();
  });

  it('응답이 JSON이 아니면 null을 반환한다', async () => {
    // given: 개발 서버는 없는 경로에 index.html을 200으로 돌려준다
    stubFetchResponse(
      new Response('<!doctype html><html></html>', { status: 200 }),
    );

    // when
    const notice = await fetchNotice();

    // then
    expect(notice).toBeNull();
  });

  it('네트워크 오류이면 null을 반환한다', async () => {
    // given
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')));

    // when
    const notice = await fetchNotice();

    // then
    expect(notice).toBeNull();
  });

  it.each([
    { case: 'title이 없으면', body: { body: '본문' } },
    { case: 'body가 공백뿐이면', body: { title: '제목', body: '   ' } },
    { case: 'title이 문자열이 아니면', body: { title: 1, body: '본문' } },
    { case: '객체가 아니면', body: ['제목', '본문'] },
  ])('$case null을 반환한다', async ({ body }) => {
    // given
    stubFetchResponse(Response.json(body));

    // when
    const notice = await fetchNotice();

    // then
    expect(notice).toBeNull();
  });

  it('형식이 맞으면 title과 body만 반환한다', async () => {
    // given
    stubFetchResponse(
      Response.json({ title: '점검 안내', body: '02:00~04:00', extra: 'x' }),
    );

    // when
    const notice = await fetchNotice();

    // then
    const expected = { title: '점검 안내', body: '02:00~04:00' };
    expect(notice).toEqual(expected);
  });
});
