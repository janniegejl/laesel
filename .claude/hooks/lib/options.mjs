// Splits the words of a command into options and the rest, the way most programs read them.

/** Marks a part of a word that is only known when the command runs, such as an unknown $name. */
export const UNKNOWN = '\0'

/**
 * `valued`: options where the next word is a value, such as -m and --message.
 * `attached`: short options where the rest of the same word is a value, such as -u in -uno.
 */
export function readOptions(words, { valued = [], attached = [] } = {}) {
  const flags = []
  const rest = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]
    const next = () => {
      index += 1
      return words[index]
    }
    if (word === '--') {
      rest.push(...words.slice(index + 1))
      break
    }
    if (word.startsWith('--')) {
      const [, name, value] = /^(--[^=]*)(?:=([\s\S]*))?$/.exec(word)
      flags.push({ name, value: value ?? (valued.includes(name) ? next() : undefined) })
    } else if (/^-[^-]/.test(word)) readShort(word, flags, { valued, attached, next })
    else rest.push(word)
  }
  return { flags, rest, has: (...names) => flags.some(({ name }) => names.includes(name)) }
}

/** -anm "text" is -a, -n and -m with a value. */
function readShort(word, flags, { valued, attached, next }) {
  for (let at = 1; at < word.length; at += 1) {
    const name = `-${word[at]}`
    const others = word.slice(at + 1)
    if (valued.includes(name)) {
      flags.push({ name, value: others === '' ? next() : others.replace(/^=/, '') })
      return
    }
    if (attached.includes(name)) {
      flags.push({ name, value: others })
      return
    }
    flags.push({ name })
  }
}

/** The name of a program, however its path is written. A Mac also finds GIT. */
export const programName = (word) => word.split('/').at(-1).toLowerCase()
