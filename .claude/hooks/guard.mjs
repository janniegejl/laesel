// Before a command or another tool runs: stops what must not happen by mistake, and says what to do instead.
// It is a help and not a lock. The lock is on GitHub. The rules are in lib/, one file for each subject.
// Everything is inside "try", so a mistake in the guard itself is refused as well. settings.json does the
// same when it cannot start at all.
function refuse(text) {
  const hookSpecificOutput = {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: text,
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput }))
}

try {
  const { readInput } = await import('./lib/input.mjs')
  const { findRefusal } = await import('./lib/tools.mjs')
  const { explain } = await import('./lib/refusals.mjs')
  const refused = findRefusal(await readInput())
  if (refused) refuse(explain(refused))
} catch (error) {
  refuse(
    'Stopped: the guard in .claude/hooks/guard.mjs could not check this, so nothing was run.\n' +
      `Technical detail: ${error.message}\n` +
      'Instead: try a simpler command. If everything is stopped, say it in Danish, for example: ' +
      '"Den kontrol, der passer på projektet, er gået i stykker. Jeg retter den ikke selv. Skriv til Lars."',
  )
}
