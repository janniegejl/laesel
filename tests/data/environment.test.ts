import { afterEach, describe, expect, it, vi } from 'vitest'
import { toEnvironment } from '../../src/data/environmentNames'
import config from '../../vitest.config'

async function load(mode = 'development') {
  vi.stubEnv('MODE', mode)
  vi.resetModules()
  return import('../../src/data/environment')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('environment', () => {
  it('is e2e in every test, so none can reach the practice database', () => {
    expect(import.meta.env.MODE).toBe('e2e')
    const modes = config.test?.projects?.map((project) => (project as { mode?: string }).mode)
    expect(modes).toEqual(['e2e', 'e2e', 'e2e', 'e2e'])
  })

  it.each(['development', 'e2e', 'qa', 'production'])('follows the Vite mode %s', async (mode) => {
    expect((await load(mode)).environment).toBe(mode)
  })

  it('refuses an unknown mode', async () => {
    await expect(load('staging')).rejects.toThrow(/staging/)
  })

  it('takes the version from VITE_APP_VERSION and falls back to dev', async () => {
    vi.stubEnv('VITE_APP_VERSION', '1.2.3')
    expect((await load()).appVersion).toBe('1.2.3')
    vi.stubEnv('VITE_APP_VERSION', '')
    expect((await load()).appVersion).toBe('dev')
  })

  it('keeps an unfinished feature on everywhere but production', async () => {
    const { UNFINISHED, isOn } = await load()
    expect(isOn(UNFINISHED, 'development')).toBe(true)
    expect(isOn(UNFINISHED, 'e2e')).toBe(true)
    expect(isOn(UNFINISHED, 'qa')).toBe(true)
    expect(isOn(UNFINISHED, 'production')).toBe(false)
  })

  it('stops on a feature name that has no switch, instead of guessing', async () => {
    const { isFeatureOn } = await load()
    expect(() => isFeatureOn('notThere' as never)).toThrow(TypeError)
  })
})

describe('toEnvironment, which the build uses to check its mode', () => {
  it.each(['development', 'e2e', 'qa', 'production'])('accepts %s', (mode) => {
    expect(toEnvironment(mode)).toBe(mode)
  })

  it('names the wrong mode and the allowed ones', () => {
    expect(() => toEnvironment('prod')).toThrow(
      'Unknown Vite mode "prod". Use one of: development, e2e, qa, production.',
    )
  })
})
