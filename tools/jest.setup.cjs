// Git runs a hook with its own variables set: GIT_DIR, GIT_INDEX_FILE and
// others, which point every git command at the repository being committed to,
// whatever directory the command is given. The pre-commit hook runs these
// tests, and some of them make a repository of their own in a temporary
// directory. With the variables left in place those tests would write to this
// repository's index and settings instead.
//
// This is Jest's globalSetup: it runs once, in Jest's own process, before any
// test or worker starts, so every one of them, and every command they start,
// is without the variables. The hook takes them away too.
module.exports = () => {
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('GIT_')) delete process.env[name]
  }
}
