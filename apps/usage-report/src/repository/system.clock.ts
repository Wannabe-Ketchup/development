import { Clock } from '../service/clock';

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
