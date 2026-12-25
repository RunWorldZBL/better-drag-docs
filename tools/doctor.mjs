import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const windows = process.platform === 'win32'
const mac = process.platform === 'darwin'
const root = new URL('../', import.meta.url)
const expectedNode = readFileSync(new URL('.nvmrc', root), 'utf8').trim().replace(/^v/, '')
const { packageManager } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const expectedPnpm = packageManager.split('+')[0]

// 只运行固定的版本查询命令。Windows 下的 npm 和 Corepack 是 .cmd 文件。
function query(command, ...args) {
  const batch = windows && ['npm', 'pnpm', 'corepack'].includes(command)
  const result = spawnSync(
    batch ? 'cmd.exe' : command,
    batch ? ['/d', '/c', command, ...args] : args,
    {
      cwd: root,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
      env: { ...process.env, COREPACK_ENABLE_NETWORK: '0', COCOAPODS_DISABLE_STATS: 'true' },
    },
  )
  if (result.status !== 0) return ''
  return (result.stdout || result.stderr).trim()
}

function required(label, value, valid = Boolean(value)) {
  console.log(`[${valid ? '通过' : '失败'}] ${label}  ${value || '未检测到'}`)
  if (!valid) process.exitCode = 1
}

function optional(label, value) {
  console.log(`[可选] ${label}  ${value || '未检测到'}`)
}

const pnpm =
  process.env.npm_config_user_agent?.match(/^pnpm\/([\d.]+)/)?.[1] ||
  query('corepack', 'pnpm', '--version') ||
  query('pnpm', '--version')
required(`Node.js ${expectedNode}`, process.versions.node, process.versions.node === expectedNode)
required(expectedPnpm, pnpm, `pnpm@${pnpm}` === expectedPnpm)
required('npm', query('npm', '--version'))
required('Git', query('git', '--version').split(' ').at(2))
optional('GitHub CLI', query('gh', '--version').split(' ').at(2))

function browser(app, linux, windowsPath) {
  if (mac) return existsSync(`/Applications/${app}.app`)
  if (windows) {
    return (
      windowsPath &&
      [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].some(
        (base) => base && existsSync(join(base, windowsPath)),
      )
    )
  }
  return linux && process.env.PATH?.split(':').some((dir) => existsSync(join(dir, linux)))
}

const browsers = [
  ['Google Chrome', 'google-chrome', 'Google/Chrome/Application/chrome.exe'],
  ['Chromium', 'chromium', 'Chromium/Application/chrome.exe'],
  ['Firefox', 'firefox', 'Mozilla Firefox/firefox.exe'],
  ['Microsoft Edge', 'microsoft-edge', 'Microsoft/Edge/Application/msedge.exe'],
  ['Safari'],
]
optional(
  '浏览器',
  browsers
    .filter((args) => browser(...args))
    .map(([name]) => name)
    .join(', '),
)

optional('Java', query('java', '-version').match(/version "([^"]+)"/)?.[1])
optional('javac', query('javac', '-version').match(/javac ([\d.]+)/)?.[1])
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
function installed(folder) {
  if (!sdk) return ''
  try {
    return readdirSync(join(sdk, folder))
      .filter((name) => !name.startsWith('.'))
      .sort()
      .join(', ')
  } catch {
    return ''
  }
}
for (const folder of ['platforms', 'build-tools', 'ndk', 'cmake']) {
  optional(`Android ${folder}`, installed(folder))
}
optional('adb', query('adb', 'version').match(/Version ([\d.-]+)/)?.[1])
optional(
  'Android Emulator',
  sdk && existsSync(join(sdk, 'emulator', windows ? 'emulator.exe' : 'emulator')) && '已安装',
)

if (mac) {
  optional('Xcode', query('xcodebuild', '-version').match(/Xcode ([\d.]+)/)?.[1])
  optional('iOS Simulator SDK', query('xcrun', '--sdk', 'iphonesimulator', '--show-sdk-version'))
  optional('CocoaPods', query('pod', '--version'))
}
if (process.exitCode) console.error('基础环境检查失败，请参阅 docs/environment.md。')
