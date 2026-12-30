import { test } from './fixtures'

test.use({ bypassCSP: true })
test.use({ ['bypassCSP']: true })
