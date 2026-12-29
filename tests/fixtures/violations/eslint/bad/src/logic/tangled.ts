export function size(count: number) {
  return count > 9 ? 'large' : count > 4 ? 'medium' : 'small'
}
