// A sleeping or abandoned tab schedules no network work. Check during active
// reading or on return. A failed check also consumes its cooldown.
export function refreshGate(started: number) {
  let last = started;
  return (now: number, returning: boolean) => {
    const interval = (returning ? 5 : 10) * 60_000;
    if (now - last < interval) return false;
    last = now;
    return true;
  };
}
