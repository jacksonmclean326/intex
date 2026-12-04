// Types and helpers for registering service clients in one consistent way.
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
