// Reads a shell command well enough to see which programs it starts and with which words. A commit message
// that mentions "git push" is then one word, and not a push. It never runs anything.
//
// parseShell(text) gives a flat list in the order things happen:
//   { type: 'command', words, assignments, redirects, input, isPiped, isAlone }
//   { type: 'enter' } and { type: 'leave' } around ( ), $( ) and ` `, where a cd or a variable stays inside
// A word is { start, parts }, and a part is { text } or { variable } or { source, isSubstitution } or { isUnknown }.

export class ShellError extends Error {}

const BLANK = /[ \t\r]/
const END_OF_WORD = /[\s;&|<>()]/
/** Words in front of a command that are part of the shell's own language. */
const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi', 'do', 'done', 'while', 'until', 'esac', '!', '{', '}'])
const ESCAPES = { n: '\n', t: '\t', r: '\r', 0: '\0', a: '\u0007', b: '\b', e: '\u001b' }

export const literal = (word) => word.parts.map((part) => part.text ?? '').join('')
const isLiteral = (word) => word.parts.every((part) => part.text !== undefined)

/** Adds to the text already there, so a word without variables is one part. */
function addText(parts, text) {
  const last = parts.at(-1)
  if (last?.text === undefined) parts.push({ text })
  else last.text += text
}

const newCommand = () => ({ type: 'command', words: [], assignments: [], redirects: [], isPiped: false, isAlone: true })

class Parser {
  constructor(text) {
    this.text = text
    this.at = 0
    this.found = []
    this.heredocs = []
    this.command = newCommand()
  }

  get letter() {
    return this.text[this.at]
  }

  follows(text) {
    return this.text.startsWith(text, this.at)
  }

  /** Everything up to `end`, which is left behind as read. */
  readUntil(end) {
    const stop = this.text.indexOf(end, this.at)
    if (stop < 0) throw new ShellError(`missing ${end}`)
    const content = this.text.slice(this.at, stop)
    this.at = stop + end.length
    return content
  }

  finish({ pipes = false, isAlone = true } = {}) {
    const { command } = this
    if (!isAlone) command.isAlone = false
    if (command.words.length + command.assignments.length + command.redirects.length > 0) this.found.push(command)
    this.command = newCommand()
    this.command.isPiped = pipes
  }

  /** Commands one after the other, until `end` or until there is no more text. */
  readCommands(end) {
    while (this.at < this.text.length) {
      if (this.letter === ')') {
        this.at += 1
        this.finish()
        if (end === ')') return
        // Otherwise it ends a pattern in "case".
      } else this.readNext()
    }
    this.finish()
    if (end) throw new ShellError(`missing ${end}`)
  }

  readNext() {
    const { letter } = this
    if (BLANK.test(letter)) this.at += 1
    else if (this.follows('\\\n')) this.at += 2
    else if (letter === '\n') this.readNewline()
    else if (letter === '#') this.skipComment()
    else if (letter === '(') this.readParenthesis()
    else if (this.isRedirect()) this.readRedirect()
    else if (/[;&|]/.test(letter)) this.readOperator()
    else this.addWord(this.readWord())
  }

  skipComment() {
    const stop = this.text.indexOf('\n', this.at)
    this.at = stop < 0 ? this.text.length : stop
  }

  readNewline() {
    this.at += 1
    const { heredocs } = this
    this.heredocs = []
    this.finish()
    heredocs.forEach((heredoc) => this.readHeredoc(heredoc))
  }

  readHeredoc({ command, end, isRaw, hasTabs }) {
    const lines = []
    while (this.at < this.text.length) {
      const stop = this.text.indexOf('\n', this.at)
      const line = this.text.slice(this.at, stop < 0 ? undefined : stop)
      this.at = stop < 0 ? this.text.length : stop + 1
      const content = hasTabs ? line.replace(/^\t+/, '') : line
      if (content === end) break
      lines.push(content)
    }
    command.input = lines.join('\n')
    if (!isRaw) this.readInside(command.input)
  }

  /** Text where only $ and ` mean something. What is in $( ) runs, so it is found. */
  readInside(text) {
    const inner = new Parser(text)
    while (inner.at < text.length) inner.readExpanding([])
    this.found.push(...inner.found)
  }

  readOperator() {
    const [operator] = /^(\|\||&&|;;&?|;&|\|&|[;&|])/.exec(this.text.slice(this.at, this.at + 3))
    this.at += operator.length
    this.finish({ pipes: operator === '|' || operator === '|&', isAlone: false })
    this.command.isAlone = false
  }

  readParenthesis() {
    this.at += 1
    const isFunction = this.command.words.length > 0 && /^\s*\)/.test(this.text.slice(this.at))
    if (isFunction) {
      this.readUntil(')')
      this.command = newCommand()
      return
    }
    this.finish({ isAlone: false })
    this.readGroup(')')
    this.command.isAlone = false
  }

  /** The commands in ( ) or $( ). What is being read outside waits meanwhile. */
  readGroup(end) {
    const outer = { command: this.command, heredocs: this.heredocs }
    this.command = newCommand()
    this.heredocs = []
    this.found.push({ type: 'enter' })
    this.readCommands(end)
    this.found.push({ type: 'leave' })
    Object.assign(this, outer)
  }

  isRedirect() {
    return this.letter === '<' || this.letter === '>' || this.follows('&>')
  }

  readRedirect() {
    const isProcess = /^[<>]\(/.test(this.text.slice(this.at, this.at + 2))
    if (isProcess) {
      this.addWord(this.readWord())
      return
    }
    const [operator] = /^(&>>?|<<<|<<-?|<>|<&|<|>>|>&|>\||>)/.exec(this.text.slice(this.at, this.at + 3))
    this.at += operator.length
    while (this.letter && BLANK.test(this.letter)) this.at += 1
    const target = this.readWord()
    if (operator === '<<' || operator === '<<-') {
      const isRaw = /['"\\]/.test(this.text.slice(target.start, this.at))
      this.heredocs.push({ command: this.command, end: literal(target), isRaw, hasTabs: operator === '<<-' })
    } else if (operator === '<<<') this.command.input = literal(target)
    else this.command.redirects.push({ operator, target })
  }

  addWord(word) {
    const { command } = this
    // The number in 2>&1 belongs to the arrow.
    if (this.isRedirect() && isLiteral(word) && /^\d+$/.test(literal(word))) return
    if (command.words.length === 0) {
      const assignment = /^([A-Za-z_]\w*)\+?=/.exec(word.parts[0]?.text ?? '')
      if (assignment) {
        const [first, ...rest] = word.parts
        const value = { ...word, parts: [{ text: first.text.slice(assignment[0].length) }, ...rest] }
        command.assignments.push({ name: assignment[1], value })
        return
      }
      if (isLiteral(word) && KEYWORDS.has(literal(word))) return
    }
    command.words.push(word)
  }

  readWord() {
    const word = { start: this.at, parts: [] }
    while (this.at < this.text.length) {
      const { letter } = this
      if (/^[<>]\(/.test(this.text.slice(this.at, this.at + 2))) {
        this.at += 2
        this.readGroup(')')
        word.parts.push({ isUnknown: true })
      } else if (letter === '(' && /=$/.test(literal(word))) this.readArray(word)
      else if (END_OF_WORD.test(letter)) break
      else if (letter === "'") {
        this.at += 1
        addText(word.parts, this.readUntil("'"))
      } else if (letter === '"') this.readDoubleQuotes(word.parts)
      else if (this.follows("$'")) this.readEscapedQuotes(word.parts)
      else this.readExpanding(word.parts)
    }
    return word
  }

  /** names=(git push): the words are looked at as if they were a command, since they may become one. */
  readArray(word) {
    this.at += 1
    this.readGroup(')')
    word.parts.push({ isUnknown: true })
  }

  readDoubleQuotes(parts) {
    this.at += 1
    addText(parts, '')
    while (this.letter !== '"') {
      if (this.at >= this.text.length) throw new ShellError('missing "')
      const isEscape = this.letter === '\\' && !/["\\$`\n]/.test(this.text[this.at + 1] ?? '')
      if (isEscape) {
        addText(parts, '\\')
        this.at += 1
      } else this.readExpanding(parts)
    }
    this.at += 1
  }

  readEscapedQuotes(parts) {
    this.at += 2
    let text = ''
    while (this.letter !== "'") {
      if (this.at >= this.text.length) throw new ShellError("missing '")
      const code = /^\\(x[\da-f]{1,2}|u[\da-f]{1,4}|[0-7]{3})/i.exec(this.text.slice(this.at, this.at + 6))
      if (code) {
        const isOctal = /^\d/.test(code[1])
        text += String.fromCodePoint(Number.parseInt(isOctal ? code[1] : code[1].slice(1), isOctal ? 8 : 16))
        this.at += code[0].length
      } else if (this.letter === '\\') {
        const next = this.text[this.at + 1] ?? ''
        text += ESCAPES[next] ?? next
        this.at += 2
      } else {
        text += this.letter
        this.at += 1
      }
    }
    this.at += 1
    addText(parts, text)
  }

  /** One letter, or a whole $name, $( ) or ` `. */
  readExpanding(parts) {
    const { letter } = this
    if (letter === '\\') {
      const next = this.text[this.at + 1] ?? ''
      if (next !== '\n') addText(parts, next)
      this.at += 2
    } else if (letter === '`') this.readBackticks(parts)
    else if (letter === '$') this.readDollar(parts)
    else {
      addText(parts, letter)
      this.at += 1
    }
  }

  readBackticks(parts) {
    this.at += 1
    const [source] = /^(\\[\s\S]|[^`\\])*/.exec(this.text.slice(this.at))
    this.at += source.length
    if (this.letter !== '`') throw new ShellError('missing `')
    this.at += 1
    this.readSource(source.replace(/\\([`$\\])/g, '$1'))
    parts.push({ source: source.trim(), isSubstitution: true })
  }

  readSource(source) {
    const inner = new Parser(source)
    inner.readCommands()
    this.found.push({ type: 'enter' }, ...inner.found, { type: 'leave' })
  }

  readDollar(parts) {
    const rest = this.text.slice(this.at)
    if (rest.startsWith('$((')) this.readArithmetic(parts)
    else if (rest.startsWith('$(')) {
      this.at += 2
      const start = this.at
      this.readGroup(')')
      parts.push({ source: this.text.slice(start, this.at - 1).trim(), isSubstitution: true })
    } else if (rest.startsWith('${')) {
      this.at += 2
      const content = this.readUntil('}')
      if (/\$\(|`/.test(content)) this.readInside(content)
      parts.push(/^\w+$/.test(content) ? { variable: content } : { isUnknown: true })
    } else {
      const name = /^\$([A-Za-z_]\w*|[\d@*#?$!-])/.exec(rest)?.[1]
      if (name) parts.push({ variable: name })
      else addText(parts, '$')
      this.at += 1 + (name?.length ?? 0)
    }
  }

  readArithmetic(parts) {
    const start = this.at
    let depth = 0
    this.at += 1
    do {
      if (this.at >= this.text.length) throw new ShellError('missing ))')
      if (this.letter === '(') depth += 1
      if (this.letter === ')') depth -= 1
      this.at += 1
    } while (depth > 0)
    const source = this.text.slice(start + 3, this.at - 2)
    if (/\$\(|`/.test(source)) this.readInside(source)
    parts.push({ isUnknown: true })
  }
}

export function parseShell(text) {
  const parser = new Parser(text)
  parser.readCommands()
  return parser.found
}
