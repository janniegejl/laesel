// Runs one of the checks of the Git hooks in .githooks: node scripts/pre-commit.mjs commit | merge | push
// The checks are in lib/guard.mjs. Loading them inside "try" means that a mistake there, or in what they
// use, is refused and explained like every other failure.
try {
  const { HOOKS } = await import('./lib/guard.mjs')
  const problems = await HOOKS[process.argv[2]]()
  if (problems.length > 0) {
    console.error(`Afvist:\n${problems.join('\n')}`)
    process.exitCode = 1
  }
} catch (error) {
  console.error(
    'Afvist: Kunne ikke kontrollere det, så intet er gemt eller sendt. Kør: npm run setup, og prøv igen.\n' +
      `Teknisk detalje: ${error.message}`,
  )
  process.exitCode = 1
}
