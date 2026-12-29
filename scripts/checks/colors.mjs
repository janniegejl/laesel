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
const BEFORE_OTHER_USE = /(?:href=["']|url\(["']?|[\w&])$/i
// or the slot <template #add>, or #add="...", or the selector #add {
const AFTER_OTHER_USE = /^(?:=|\s*\/?>|\s*\{)/

const FUNCTION = /(?<![\w.-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|device-cmyk)\(/gi
const COLOR_FUNCTION = /(?<![\w.-])color\(\s*[a-z]/gi
// A word such as "red" can be many things, so it only counts as a value where CSS is written.
const NAME = `(?<![\\w-])(?:${NAMED})(?![\\w-])`
const DECLARATION = new RegExp(`(?<![\\w-])[\\w-]+\\s*:[^;{}]*?${NAME}`, 'gi')
const SVG_ATTRIBUTE = new RegExp(`\\s(?:fill|stroke|stop-color|flood-color|lighting-color)=["']${NAME}["']`, 'gi')

const COLOR_PROPERTY =
  /^(?:--|(?:background|border|mask|outline|fill|stroke|filter|column-rule|text-decoration)\b|[\w-]*(?:color|shadow)\s*:)/i

const isHexColor = (text, { 0: code, index }) =>
  !BEFORE_OTHER_USE.test(text.slice(Math.max(0, index - 10), index)) &&
  !AFTER_OTHER_USE.test(text.slice(index + code.length, index + code.length + 20))

/** The parts of a file where CSS is written, with the place each part starts. */
function cssParts(file, text) {
  if (/\.(css|scss|less)$/i.test(file)) return [{ css: text, start: 0 }]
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
  return [...everywhere, ...names]
}

export async function run({ root }) {
  const files = (await listFiles(root)).filter((file) => file.startsWith('src/components/'))
  const perFile = await Promise.all(
    files.map(async (file) => {
      const text = await readText(root, file)
      return findColors(file, text).map(({ index, color }) => ({
        file,
        line: lineOf(text, index),
        message: `Fast farve: ${color}. Brug en farve fra src/design/tokens.css, for eksempel var(--accent).`,
      }))
    }),
  )
  return perFile.flat()
}
