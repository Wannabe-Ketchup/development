export abstract class SummarySender {
  abstract send(text: string): Promise<void>;
}
