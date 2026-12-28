import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const title =
  /^(feat|fix|perf|refactor|docs|test|build|ci|chore|style|revert)(\([^()\s]+\))?!?: \S/u

export function validTitle(message: string) {
  return title.test(message)
}

function check(label: string, message: string) {
  if (!validTitle(message)) {
    console.error(`${label} needs a type and a subject, e.g. "fix(web): keep pointer capture".`)
    console.error('See docs/agents/git-commits.md for allowed prefixes and merge examples.')
    process.exitCode = 1
  }
}

type PullRequest = { title: string; base: { sha: string }; head: { sha: string } }
type Event = { pull_request: PullRequest } | { before: string; after: string }

function checkEvent(event: Event) {
  // Use the real PR head. Actions checks out an additional synthetic merge commit.
  if ('pull_request' in event) {
    const { title, base, head } = event.pull_request
    check('PR title', title)
    checkRange(base.sha, head.sha)
  } else {
    checkRange(event.before, event.after)
  }
}

function checkRange(base: string, head: string) {
  if (![base, head].every((id) => /^[a-f0-9]{40}$/.test(id))) throw Error('Invalid Git range')
  const range = /^0+$/.test(base) ? head : `${base}..${head}`
  // %s joins the first paragraph. Read the raw message so a second line cannot supply a title.
  const data = execFileSync('git', ['log', '--no-notes', '-z', '--format=%H%x00%B', range, '--'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  const fields = data.split('\0')
  for (let i = 0; i < fields.length - 1; i += 2) check(`Commit ${fields[i]}`, fields[i + 1] ?? '')
  console.log(`Checked ${(fields.length - 1) / 2} commit titles.`)
}

if (import.meta.main) {
  const [arg, file] = process.argv.slice(2)
  if (arg === '--event' && file) checkEvent(JSON.parse(readFileSync(file, 'utf8')))
  else if (arg && !file) check('Commit title', readFileSync(arg, 'utf8'))
  else throw Error('Usage: node tools/commit-title.ts <message-file> | --event <event-file>')
}
