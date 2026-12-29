// The app must work without AI: a language model costs money for every use, and adding one is a
// separate decision for the owner. Files for Claude itself and documents are not part of the app.
import { isDocument, listFiles, readText, searchFiles, lineOf } from '../lib/files.mjs'

const ADVICE = 'Appen må ikke bruge AI. Byg funktionen med almindelig kode, og skriv idéen i docs/flytteplan.md.'

const PACKAGE_NAMES = [
  '@ai-sdk/[\\w.-]+',
  '@anthropic-ai/[\\w.-]+',
  '@aws-sdk/client-bedrock[\\w-]*',
  '@azure/openai',
  '@azure-rest/ai-[\\w-]+',
  '@firebase/(?:ai|vertexai)',
  '@genkit-ai/[\\w.-]+',
  '@google-cloud/(?:vertexai|aiplatform)',
  '@google/(?:genai|generative-ai)',
  '@huggingface/[\\w.-]+',
  '@langchain/[\\w.-]+',
  '@llamaindex/[\\w.-]+',
  '@mediapipe/tasks-genai',
  '@mistralai/[\\w.-]+',
  '@mlc-ai/[\\w.-]+',
  '@openai/[\\w.-]+',
  '@openrouter/[\\w.-]+',
  '@xenova/transformers',
  'ai',
  'cohere-ai',
  'genkit',
  'groq-sdk',
  'langchain',
  'llamaindex',
  'ollama',
  'openai',
  'replicate',
  'together-ai',
].join('|')
const AI_PACKAGE = new RegExp(`^(?:${PACKAGE_NAMES})$`)
const DEPENDENCY_LISTS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides']

const imports = {
  pattern: new RegExp(
    `\\b(?:from|import|require)\\s*\\(?\\s*(?:/\\*[\\s\\S]*?\\*/\\s*)?(["'\`])((?:${PACKAGE_NAMES}|firebase/(?:ai|vertexai))(?:/[^"'\`]*)?)\\1`,
    'g',
  ),
  message: (match) => `Henter AI-pakken ${match[2]}. ${ADVICE}`,
}

const services = {
  pattern: new RegExp(
    [
      'api\\.(?:openai|anthropic|groq|deepseek|perplexity|mistral|cohere|together|x)\\.(?:com|ai|xyz)',
      '(?:generativelanguage|aiplatform|firebasevertexai|firebaseml)\\.googleapis\\.com',
      '[\\w-]+\\.openai\\.azure\\.com',
      'bedrock-runtime\\.[\\w-]+\\.amazonaws\\.com',
      'openrouter\\.ai',
      // Gateways that pass a question on to a model.
      'gateway\\.ai\\.cloudflare\\.com',
      'ai-gateway\\.vercel\\.sh',
      'api\\.portkey\\.ai',
      '[\\w-]+\\.helicone\\.ai',
      '(?:api-inference|router)\\.huggingface\\.co',
    ].join('|'),
    'gi',
  ),
  message: ([address]) => `Adressen ${address} hører til en AI-tjeneste. ${ADVICE}`,
}

const builtIntoBrowser = {
  pattern: /\b(?:LanguageModel|Summarizer|Writer|Rewriter)\s*\.\s*create\b|\bwindow\s*\.\s*ai\b/g,
  message: ([name]) => `${name} er browserens indbyggede sprogmodel. ${ADVICE}`,
}

const isApp = (file) => /^(src|public)\//.test(file) || /^(index\.html|firebase[\w.-]*\.json)$/.test(file)

async function checkDependencies(root) {
  const text = await readText(root, 'package.json')
  const manifest = JSON.parse(text)
  return DEPENDENCY_LISTS.flatMap((list) => Object.entries(manifest[list] ?? {}))
    .filter(([name, version]) => {
      // "helper": "npm:openai@5.0.0" installs openai under another name.
      const alias = /^npm:(@?[^@]+)/.exec(String(version))?.[1]
      return AI_PACKAGE.test(name) || AI_PACKAGE.test(alias ?? '')
    })
    .map(([name]) => ({
      file: 'package.json',
      line: lineOf(text, text.indexOf(`"${name}"`)),
      message: `Pakken ${name} er til AI. ${ADVICE}`,
    }))
}

export async function run({ root }) {
  const files = (await listFiles(root)).filter((file) => !isDocument(file))
  const found = await Promise.all([
    checkDependencies(root),
    searchFiles(root, files, [imports]),
    searchFiles(root, files.filter(isApp), [services, builtIntoBrowser]),
  ])
  return found.flat()
}
