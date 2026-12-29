export function size(count: number) {
  if (count > 9) return 'large'
  return count > 4 ? 'medium' : 'small'
}
