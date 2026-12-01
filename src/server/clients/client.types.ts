// fhss-synced-file

export type ClientProvider<N extends string = string, T = unknown> = {
  name: N;
  validate: () => void;
  provide: () => T;
  ping: () => Promise<void>;
};

export function defineClientProvider<N extends string, T>(
  prvdr: ClientProvider<N, T>
) {
  return prvdr;
}
