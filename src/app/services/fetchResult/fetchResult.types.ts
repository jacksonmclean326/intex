// The fetch result types describe the errors callers need to handle.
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
