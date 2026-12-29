// A file in src/data/ may use Firebase but not pass it on. Otherwise a component could change the
// database without the functions in src/data/, and the rule about who may import Firebase would be empty.
const FIREBASE = /(^|node_modules\/)@?firebase(\/|$)/i

const isFirebase = (source) => typeof source?.value === 'string' && FIREBASE.test(source.value)

const WRAPPERS = ['ObjectExpression', 'ArrayExpression', 'SpreadElement', 'TSAsExpression', 'TSSatisfiesExpression']

/** Steps out of what only wraps a value: firestore.deleteDoc, { deleteDoc }, { ...firestore }, [deleteDoc], deleteDoc as X. */
function outermost(node) {
  const { parent } = node
  const wraps =
    (parent.type === 'MemberExpression' && parent.object === node) ||
    (parent.type === 'Property' && parent.value === node) ||
    WRAPPERS.includes(parent.type)
  return wraps ? outermost(parent) : node
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      reexport:
        'Filer i src/data/ må ikke sende Firebase videre. Lav en funktion, der gør det, komponenten har brug for.',
    },
  },
  create(context) {
    const report = (node) => context.report({ node, messageId: 'reexport' })
    const seen = new Set()

    function followVariable(variable) {
      if (seen.has(variable)) return
      seen.add(variable)
      variable.references.filter((reference) => reference.isRead()).forEach(({ identifier }) => followUse(identifier))
    }

    function followUse(identifier) {
      const value = outermost(identifier)
      const { parent } = value
      if (parent.type === 'ExportSpecifier' || parent.type === 'ExportDefaultDeclaration') report(value)
      if (parent.type !== 'VariableDeclarator' || parent.init !== value) return
      if (parent.parent.parent.type === 'ExportNamedDeclaration') report(value)
      else context.sourceCode.getDeclaredVariables(parent).forEach(followVariable)
    }

    const checkSource = (node) => {
      if (isFirebase(node.source)) report(node)
    }
    return {
      ExportAllDeclaration: checkSource,
      ExportNamedDeclaration: checkSource,
      ImportDeclaration(node) {
        if (isFirebase(node.source)) context.sourceCode.getDeclaredVariables(node).forEach(followVariable)
      },
    }
  },
}
