import type {
  OpenGiftBoxResponse as OpenGiftBoxResponseShape,
  Wearable,
} from '@pomodoro/shared';

export class OpenGiftBoxResponse implements OpenGiftBoxResponseShape {
  private constructor(readonly wearable: Wearable) {}

  static from(wearable: Wearable): OpenGiftBoxResponse {
    return new OpenGiftBoxResponse(wearable);
  }
}
