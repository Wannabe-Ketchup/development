import { RUN_END_REASON } from '@pomodoro/shared';
import { TimerRun } from '../../../src/pomodoro/domain/timer-run';

const STARTED_AT = new Date('2026-10-17T09:00:00.000Z');
const ENDED_AT = new Date('2026-10-17T09:30:00.000Z');

function endRun(run: TimerRun) {
  return run.end({
    reason: RUN_END_REASON.RESET,
    reachedCycle: 1,
    endedAt: ENDED_AT,
    participantCountAtEnd: 2,
    focusMinutes: 25,
    breakMinutes: 5,
  });
}

describe('TimerRun', () => {
  describe('observeParticipant', () => {
    it('시작한 사람에게 기기 ID가 없으면 진행 중에 본 다른 참여자의 기기 ID로 진행 기록을 남긴다', () => {
      // given
      const run = TimerRun.restore({
        startedAt: STARTED_AT,
        starterId: 'A',
        starterDeviceId: null,
        participantCountAtStart: 1,
        maxParticipantCount: 1,
      });

      // when
      run.observeParticipant('B', 'device-B');

      // then
      const summary = endRun(run);
      const expected = { reporterId: 'B', reporterDeviceId: 'device-B' };
      expect({
        reporterId: summary.reporterId,
        reporterDeviceId: summary.reporterDeviceId,
      }).toEqual(expected);
    });

    it('시작한 사람에게 기기 ID가 있으면 다른 참여자를 봐도 시작한 사람으로 진행 기록을 남긴다', () => {
      // given
      const run = TimerRun.restore({
        startedAt: STARTED_AT,
        starterId: 'A',
        starterDeviceId: 'device-A',
        participantCountAtStart: 1,
        maxParticipantCount: 1,
      });

      // when
      run.observeParticipant('B', 'device-B');

      // then
      const summary = endRun(run);
      const expected = { reporterId: 'A', reporterDeviceId: 'device-A' };
      expect({
        reporterId: summary.reporterId,
        reporterDeviceId: summary.reporterDeviceId,
      }).toEqual(expected);
    });
  });
});
