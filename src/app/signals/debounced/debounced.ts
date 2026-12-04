// This signal helper waits for quick changes to settle before updating.
import { effect, signal, Signal } from '@angular/core';

export const debounced = <T>(inputSignal: Signal<T>, wait = 400) => {
  const debouncedSignal = signal(inputSignal());
  const setSignal = debounce(value => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    debouncedSignal.set(value);
  }, wait);

  effect(() => {
    setSignal(inputSignal());
  });

  return debouncedSignal;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const debounce = (callback: (...args: any[]) => void, wait: number) => {
  let timeoutId: number | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (...args: any[]) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      callback(...args);
    }, wait);
  };
};
