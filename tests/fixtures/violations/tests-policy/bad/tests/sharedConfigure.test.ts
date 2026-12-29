import { journey } from './shared'

journey.describe.configure({ retries: 2 })
journey('works', () => {})
