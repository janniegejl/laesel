import { cpSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer } from 'vite'
import { run as sketchCheck } from '../../scripts/checks/sketches.mjs'
import { sketches as texts } from '../../src/texts/sketches'
import { TEST_USER } from '../../scripts/seed.mjs'
import { createProject, link, removeProjects, repo, run, write } from './project'

const MARK = 'only-in-this-sketch'
const SKETCH = 'src/sketches/forside/mere-luft.vue'
/** What may never leave this machine. */
const SECRET = [MARK, texts.title, texts.unfinished, TEST_USER.password, '__sketches']

let root = ''
beforeAll(() => {
  root = createProject()
  for (const name of ['src', 'scripts', 'index.html', 'package.json', 'vite.config.ts']) {
    cpSync(join(repo, name), join(root, name), { recursive: true })
  }
  link(root, 'node_modules')
  write(root, SKETCH, `<template><p>${MARK}</p></template>\n`)
})
afterAll(removeProjects)

const build = (mode: string, env = {}) =>
  run(root, [join('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', mode, '--emptyOutDir'], env)
const built = () => {
  const files = readdirSync(join(root, 'dist'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile())
  return files.map((one) => `${one.name}\n${readFileSync(join(one.parentPath, one.name), 'utf8')}`).join('\n')
}
async function served(mode: string) {
  const server = await createServer({
    root,
    mode,
    configFile: join(root, 'vite.config.ts'),
    server: { middlewareMode: true, ws: false },
    logLevel: 'silent',
  })
  try {
    const page = await server.transformIndexHtml('/', readFileSync(join(root, 'index.html'), 'utf8'))
    const files = ['/src/texts/sketches.ts', '/scripts/seed.mjs', `/${SKETCH}`, '/src/dev/sketchList.ts']
    const code = await Promise.all(files.map((file) => server.transformRequest(file)))
    return { page, code: code.map((one) => one?.code).join('\n') }
  } finally {
    await server.close()
  }
}

describe('sketches and the practice login', () => {
  it('are there while developing, so the words looked for below are the right ones', async () => {
    const { page, code } = await served('development')
    expect(page).toContain('/src/dev/start.ts')
    expect(SECRET.filter((word) => !code.includes(word))).toEqual([])
  })

  it('are not there when the server runs as another copy of the app', async () => {
    expect((await served('production')).page).not.toContain('/src/dev/')
  })

  it.each([
    ['production', {}],
    ['qa', {}],
    ['e2e', {}],
    // Set wrongly on purpose.
    ['development', {}],
    ['production', { NODE_ENV: 'development', MODE: 'development', DEV: 'true' }],
  ])('are in no build: %s %o', async (mode, env) => {
    expect(await build(mode, env)).toMatchObject({ status: 0 })
    const output = built()
    expect(output).toContain('Læsel')
    expect(SECRET.filter((word) => output.includes(word))).toEqual([])
  })

  it.each([`./${SKETCH.slice('src/'.length)}`, './dev/books'])(
    'stop the build if the app uses them: %s',
    async (path) => {
      const main = readFileSync(join(root, 'src/main.ts'), 'utf8')
      write(root, 'src/main.ts', `import * as found from '${path}'\nconsole.info(found)\n${main}`)
      const { status, stderr } = await build('e2e')
      write(root, 'src/main.ts', main)
      expect(status).not.toBe(0)
      expect(stderr).toContain('npm run dev')
    },
  )

  it('are refused on the way to main', async () => {
    expect(await sketchCheck({ root })).toMatchObject([{ file: SKETCH }])
    expect(await sketchCheck({ root: createProject({ 'src/main.ts': '' }) })).toEqual([])
  })
})
