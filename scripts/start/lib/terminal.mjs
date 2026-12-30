// Talks with the person who runs the setup. Keys are read without being shown and never printed.
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { Stop } from '../../lib/github.mjs'

/** These programs change locks and logins. Claude must not start them: only a person may decide that. */
export function requireHuman({ env = process.env, input = process.stdin } = {}) {
  if (env.CLAUDECODE || !input.isTTY) {
    throw new Stop('Dette script skal et menneske selv køre i programmet Terminal. Claude må ikke starte det.')
  }
}

export function createTerminal({ input = process.stdin, output = process.stdout, run = spawnSync } = {}) {
  const say = (text = '') => output.write(`${text}\n`)

  async function read(question, isHidden) {
    output.write(question)
    const silent = new Writable({ write: (_chunk, _encoding, done) => done() })
    const prompt = createInterface({ input, output: isHidden ? silent : output, terminal: true })
    try {
      // Written again, since readline clears the line it stands on.
      return (await prompt.question(isHidden ? '' : question)).trim()
    } catch {
      throw new Stop('Stoppet. Kør scriptet igen, når du vil fortsætte.')
    } finally {
      prompt.close()
      if (isHidden) say()
    }
  }

  const ask = (question) => read(`${question} `, false)
  return {
    say,
    ask,
    askSecret: (question) => read(`${question} (det, du sætter ind, vises ikke) `, true),
    async askUntil(question, pattern, hint) {
      for (;;) {
        const answer = await ask(question)
        if (pattern.test(answer)) return answer
        say(hint)
      }
    },
    async confirm(question) {
      return /^ja?$/i.test(await ask(`${question} (ja/nej)`))
    },
    /** Waits for something that happens elsewhere. */
    async pause(text) {
      say(text)
      const answer = await ask('Tryk Enter, når det er gjort, eller skriv stop:')
      if (/^stop$/i.test(answer))
        throw new Stop('Stoppet. Kør scriptet igen, når du vil fortsætte. Det husker selv, hvad der er gjort.')
    },
    open: (url) => run('open', [url]),
    copy: (text) => run('pbcopy', [], { input: text }),
    paste: () => run('pbpaste', [], { encoding: 'utf8' }).stdout ?? '',
  }
}
