// What Claude Code tells a hook, and how a hook answers: https://code.claude.com/docs/en/hooks
export async function readInput() {
  let text = ''
  for await (const chunk of process.stdin.setEncoding('utf8')) text += chunk
  return JSON.parse(text)
}

export const answer = (output) => process.stdout.write(JSON.stringify(output))

/** For every hook except the guard: one that breaks says so, and never stands in the way. */
export async function runHook(name, work) {
  try {
    const output = await work(await readInput())
    if (output) answer(output)
  } catch (error) {
    answer({
      systemMessage: `Hjælpeprogrammet ${name} virkede ikke denne gang. Det stopper ikke noget. Teknisk detalje: ${error.message}`,
    })
  }
}
