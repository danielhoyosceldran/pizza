/** Hands the page over: whatever was waiting runs now, frames included. */
export const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Call it often inside long work: it hands the page over only when this turn has already taken a while. */
export const breathe = (): (() => Promise<void> | undefined) => {
  let start = performance.now();
  const rest = async (): Promise<void> => {
    await pause();
    start = performance.now();
  };
  return () => (performance.now() - start < 9 ? undefined : rest());
};
