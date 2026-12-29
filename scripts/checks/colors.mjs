// Components use the colours in src/design/tokens.css and never fixed colour codes.
import { listFiles, readText, lineOf } from '../lib/files.mjs'

const NAMED = `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
  burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
  darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
  paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown
  royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow
  springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`
  .trim()
  .split(/\s+/)
  .join('|')

const HEX = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi
// The same characters can be a link to a place on the page or a character code such as &#160;
const BEFORE_OTHER_USE = [
  /[\w&]$/,
  /href=["']$/i,
  // Only on these two is "to" a place. On our own components it can be a colour.
  /<(?:Teleport|RouterLink|router-link)\s(?:[^<>"']|"[^"]*"|'[^']*')*\bto=["']$/i,
  /hash:\s*["']$/,
  /url\(["']?$/i,
  // querySelector<HTMLElement>('main #add')
  /(?:querySelector(?:All)?|closest|matches)\s*(?:<[^()]*>)?\(\s*["'`][^"'`]*$/,
]
// or the slot <template #add>, or #add="...", or the selector #add {
const AFTER_OTHER_USE = /^(?:=|\s*\/?>|\s*\{)/

const FUNCTION = /(?<![\w.-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|device-cmyk)\(/gi
const COLOR_FUNCTION = /(?<![\w.-])color\(\s*[a-z]/gi
// A word such as "red" can be many things, so it only counts as a value where CSS is written.
const NAME = `(?<![\\w-])(?:${NAMED})(?![\\w-])`
const DECLARATION = new RegExp(`(?<![\\w-])[\\w-]+\\s*:[^;{}]*?${NAME}`, 'gi')
const SVG_ATTRIBUTE = new RegExp(`\\s(?:fill|stroke|stop-color|flood-color|lighting-color)=["']${NAME}["']`, 'gi')

const COLOR_PROPERTY =
  /^(?:--|(?:background|border|outline|fill|stroke|filter|column-rule|text-decoration)\b|[\w-]*(?:color|shadow)\s*:)/i

const isHexColor = (text, { 0: code, index }) =>
  !BEFORE_OTHER_USE.some((pattern) => pattern.test(text.slice(Math.max(0, index - 400), index))) &&
  !AFTER_OTHER_USE.test(text.slice(index + code.length, index + code.length + 20))

// A text may contain /* or //, as in accept="image/*", so whole texts are stepped over.
const TEXT_OR_COMMENT = new RegExp(
  [
    /"(?:\\.|[^"\\\n])*"/,
    /'(?:\\.|[^'\\\n])*'/,
    /`(?:\\.|[^`\\])*`/,
    /\/\*[\s\S]*?\*\//,
    // Not the // in https:// or url(//...)
    /(?<![:\w(])\/\/[^\n]*/,
  ]
    .map(({ source }) => source)
    .join('|'),
  'g',
)
const STYLE_FILE = /\.(css|scss|less)$/i
const HTML_COMMENT = /<!--[\s\S]*?-->/g
const CODE_BLOCK = /(?<=<(script|style)\b[^>]*>)[\s\S]*?(?=<\/\1>)/gi

/** Blank space of the same size, so everything after it keeps its line. */
const blank = (text) => text.replace(/[^\n]/g, ' ')
// In CSS only /* */ is a comment. After // the browser still reads the rest of the line.
const TEXT_OR_CSS_COMMENT = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\//g
// In a mask, black and transparent say what is shown. They are never seen as colours.
// The selector .mask:hover { is not a mask.
const MASK = /(?<![\w.#-])(?:-webkit-)?mask(?:-[\w-]+)?\s*:[^;{}]*/gi

const blankComments = (pattern) => (code) =>
  code.replace(pattern, (part) => (part.startsWith('/') ? blank(part) : part))
const readableScript = blankComments(TEXT_OR_COMMENT)
const readableStyle = (css) => blankComments(TEXT_OR_CSS_COMMENT)(css).replace(MASK, blank)

/** Leaves out what cannot be a colour on the page: a number such as #123 in a comment, and masks. */
function readable(file, text) {
  if (STYLE_FILE.test(file)) return readableStyle(text)
  if (!/\.(vue|html|svg)$/i.test(file)) return readableScript(text)
  return text
    .replace(HTML_COMMENT, blank)
    .replace(CODE_BLOCK, (code, tag) => (tag.toLowerCase() === 'style' ? readableStyle(code) : readableScript(code)))
}

// :style="{ color: open ? 'red' : 'var(--ink)' }"
const BOUND_STYLE = /\s(?::|v-bind:)style(?:\.\w+)*\s*=\s*(["'])([\s\S]*?)\1/gi
const TEXT = /(["'`])(?:(?!\1)[\s\S])*\1/g
const COLOR_NAME = new RegExp(NAME, 'i')

function namesInBoundStyles(text) {
  return [...text.matchAll(BOUND_STYLE)].flatMap((style) =>
    [...style[2].matchAll(TEXT)]
      .filter(([value]) => COLOR_NAME.test(value))
      .map((match) => ({
        index: style.index + style[0].indexOf(style[2]) + match.index,
        color: match[0],
      })),
  )
}

/** The parts of a file where CSS is written, with the place each part starts. */
function cssParts(file, text) {
  if (STYLE_FILE.test(file)) return [{ css: text, start: 0 }]
  const blocks = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi), ...text.matchAll(/\sstyle="([^"]*)"/gi)]
  return blocks.map((match) => ({ css: match[1], start: match.index + match[0].indexOf(match[1]) }))
}

function findColors(file, text) {
  const codes = [...text.matchAll(HEX)].filter((match) => isHexColor(text, match))
  const others = [FUNCTION, COLOR_FUNCTION, SVG_ATTRIBUTE].flatMap((pattern) => [...text.matchAll(pattern)])
  const everywhere = [...codes, ...others].map((match) => ({ index: match.index, color: match[0].trim() }))
  const names = cssParts(file, text).flatMap(({ css, start }) =>
    [...css.matchAll(DECLARATION)]
      .filter((match) => COLOR_PROPERTY.test(match[0]))
      .map((match) => ({ index: start + match.index, color: match[0].trim() })),
  )
  return [...everywhere, ...names, ...namesInBoundStyles(text)]
}

export async function run({ root }) {
  const files = (await listFiles(root)).filter((file) => file.startsWith('src/components/'))
  const perFile = await Promise.all(
    files.map(async (file) => {
      const text = await readText(root, file)
      return findColors(file, readable(file, text)).map(({ index, color }) => ({
        file,
        line: lineOf(text, index),
        message: `Fast farve: ${color}. Brug en farve fra src/design/tokens.css, for eksempel var(--accent).`,
      }))
    }),
  )
  return perFile.flat()
}
