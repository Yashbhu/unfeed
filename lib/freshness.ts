export function freshness(hours: number) {
  return 2 ** (-hours / 48);
}
