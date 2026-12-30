// Firebase's web key is public by design: every visitor's browser receives it, and the access rules
// protect the data. This is sonarjs' rule about secrets, except that it accepts a key of that kind.
import sonarjs from 'eslint-plugin-sonarjs'

const WEB_KEY = /^AIza[\w-]{35}$/
const rule = sonarjs.rules['no-hardcoded-secrets']

const isWebKey = (node) => WEB_KEY.test((node?.type === 'Property' ? node.value : node)?.value)

export default {
  ...rule,
  create: (context) =>
    rule.create(
      Object.create(context, {
        report: {
          value(problem) {
            if (!isWebKey(problem.node)) context.report(problem)
          },
        },
      }),
    ),
}
