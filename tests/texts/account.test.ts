import { expect, it } from 'vitest'
import { account } from '../../src/texts/account'

it('never says that nothing is deleted, as an earlier attempt may have stopped half way', () => {
  for (const text of Object.values(account.deletion.problems)) expect(text).not.toMatch(/ikke slettet/)
})
