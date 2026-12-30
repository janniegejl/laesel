import { it } from 'vitest'

const patient = { retry: 2 }
it('works', { ...patient, timeout: 10 }, () => {})
