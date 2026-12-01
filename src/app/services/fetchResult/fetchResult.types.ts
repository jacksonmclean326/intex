// fhss-synced-file

export type FetchError =
  | {
      kind: 'http';
      code: number;
      message: string;
    }
  | {
      kind: 'network';
      message: string;
    }
  | { kind: 'aborted'; message: 'Request aborted' };
