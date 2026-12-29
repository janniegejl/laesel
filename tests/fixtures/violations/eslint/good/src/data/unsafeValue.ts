export function readTitle(text: string) {
  const title = JSON.parse(text) as string
  return title
}
