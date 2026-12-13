// Conventional Commits, unmodified, plus one project rule. The root's
// commitlint.config.js is this file: the shared configuration resolves from
// here, where it is installed.
//
// The type list is deliberately the stock one. A repository-specific vocabulary
// means a contributor who has worked on another Druxt repository guesses wrong,
// and the value of the convention is that it is the same everywhere.
//
// no-ai-attribution: the work is the author's. A co-author trailer naming a
// coding assistant, a generated-with footer or a session link hands ownership
// to a tool. .gitlab/scripts/check-attribution.sh runs the same check over the
// merge request range and every tracked file in CI; this is the local half,
// run by the commit-msg hook. The pattern is assembled from pieces so that this
// file passes its own scan.
const tools =
  'claude|anthropic|copilot|chatgpt|openai|gemini|codex|cursor|aider|devin|windsurf|opencode|glm'
// Of those, the ones a co-author trailer names as a whole word. Two are also
// people's given names, so a trailer has to give the assistant itself: the
// name alone, or followed by a product or model word, and not a surname.
const makers = 'anthropic|copilot|chatgpt|openai|gemini|codex|cursor|aider|windsurf|opencode|glm'
const given = 'claude|devin'
const model = 'code|ai|opus|sonnet|haiku|fable|mythos|[0-9][0-9.]*'
const attribution = new RegExp(
  [
    'co-authored' +
      `-by:(.*\\b(${makers})\\b|\\s*(${given})([\\s-]+(${model}))*\\s*(<|$)|.*devin-ai)`,
    `generated (with|by).*(${tools}|\\bai\\b)`,
    'claude-' + 'session:',
    'claude\\.ai/code/session',
    'noreply' + '@anthropic\\.com',
  ].join('|'),
  'im'
)

// The messages commitlint leaves unchecked by default: a merge, a revert, a
// fixup and the like. Its own list is turned off below, because it is applied
// before any rule runs, and an ignored message would carry an attribution
// past the hook. These are ignored only when they have none.
const unchecked = [
  /^(Merge|Merged|Automatic merge|Auto-merged) /,
  /^(R|r)evert /,
  /^(fixup|squash|amend)!/,
  /^Initial commit/,
  /^v?\d+\.\d+\.\d+/,
]

module.exports = {
  extends: [require.resolve('@commitlint/config-conventional')],
  defaultIgnores: false,
  ignores: [
    (message) => unchecked.some((shape) => shape.test(message)) && !attribution.test(message),
  ],
  plugins: [
    {
      rules: {
        'no-ai-attribution': ({ raw }) => {
          const hit = raw.match(attribution)
          return [
            !hit,
            hit
              ? `AI attribution is not allowed: "${hit[0].trim()}". The work is the author's.`
              : '',
          ]
        },
      },
    },
  ],
  rules: {
    'no-ai-attribution': [2, 'always'],
  },
}
