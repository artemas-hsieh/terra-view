import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { link, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { promisify } from 'node:util'

const usage = '用法：node save-opencode-images.mjs <待辦檔案> [--message <訊息編號>] <任務:附件序號> ...'
const exec = promisify(execFile)
const desktopCli = '/Applications/OpenCode.app/Contents/Resources/opencode-cli'
const maxBytes = 20 * 1024 * 1024

async function readUserMessage(messageID) {
  const sessionID = process.env.OPENCODE_SESSION_ID
  if (!sessionID) throw new Error('目前沒有可讀取附件的 OpenCode 對話。')

  const args = ['api', messageID ? 'session.message.get' : 'session.message.list', '--param', `sessionID=${sessionID}`]
  if (messageID) {
    args.push('--param', `messageID=${messageID}`)
  } else {
    args.push('--param', 'type=user', '--param', 'limit=1', '--param', 'order=desc')
  }
  const options = { maxBuffer: 32 * 1024 * 1024, timeout: 15_000 }
  let response
  try {
    response = await exec('opencode', args, options).catch(error => {
      if (error.code === 'ENOENT' && process.platform === 'darwin') return exec(desktopCli, args, options)
      throw error
    })
  } catch {
    throw new Error('無法透過 OpenCode 取得這則訊息的附件。')
  }
  const { data } = JSON.parse(response.stdout)
  const message = messageID ? data : data?.[0]
  if (message?.type !== 'user') throw new Error('找不到指定的使用者訊息。')
  return message.files ?? []
}

function decodeImage(attachment) {
  const data = attachment?.data
  if (typeof data !== 'string' || data.length > Math.ceil(maxBytes / 3) * 4) {
    throw new Error('沒有可取得的圖片資料，或檔案超過大小上限。')
  }
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length > maxBytes || bytes.toString('base64') !== data) {
    throw new Error('附件資料不完整，或檔案超過大小上限。')
  }
  const header = bytes.subarray(0, 12).toString('hex')
  let extension
  if (header.startsWith('89504e470d0a1a0a')) extension = 'png'
  else if (header.startsWith('ffd8ff')) extension = 'jpg'
  else if (/^47494638(37|39)61/.test(header)) extension = 'gif'
  else if (/^52494646.{8}57454250/.test(header)) extension = 'webp'
  else throw new Error('附件不是可保存的 PNG、JPEG、GIF 或 WebP 圖片。')
  return { bytes, extension }
}

async function ensureDirectory(parent, name) {
  const path = join(parent, name)
  await mkdir(path).catch(error => {
    if (error.code !== 'EEXIST') throw error
  })
  if (!(await lstat(path)).isDirectory()) throw new Error('附件目錄不是一般資料夾。')
  return path
}

async function saveImage(board, task, attachment) {
  const { bytes, extension } = decodeImage(attachment)
  const stem = basename(attachment.name ?? '').replace(/\.[^.]+$/, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'image'
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  const assets = await ensureDirectory(dirname(board), 'backlog-assets')
  const directory = await ensureDirectory(assets, task)
  const destination = join(directory, `${stem}-${hash}.${extension}`)
  const temporary = join(directory, `.${randomUUID()}.tmp`)
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 })
    try {
      await link(temporary, destination)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      if (!(await lstat(destination)).isFile() || !(await readFile(destination)).equals(bytes)) {
        throw new Error('附件檔名已被其他內容使用。')
      }
    }
  } finally {
    await rm(temporary, { force: true })
  }
  return relative(dirname(board), destination).split(sep).join('/')
}

async function main([boardFile, ...args]) {
  if (boardFile === '--help') {
    console.log(usage)
    return
  }
  const messageID = args[0] === '--message' ? args.splice(0, 2)[1] : null
  const mappings = args.map(arg => /^([A-Z0-9][A-Z0-9_-]{0,47}):([1-9]\d{0,3})$/i.exec(arg))
  if (!boardFile || (messageID !== null && !/^msg_[A-Za-z0-9]+$/.test(messageID ?? '')) ||
      !mappings.length || mappings.some(mapping => !mapping)) {
    throw new Error(usage)
  }

  const root = await realpath(process.cwd())
  const board = await realpath(boardFile)
  const location = relative(root, board)
  if (isAbsolute(location) || location === '..' || location.startsWith(`..${sep}`) || !(await lstat(board)).isFile()) {
    throw new Error('待辦檔案必須位於目前專案內。')
  }
  const files = await readUserMessage(messageID)
  const results = []
  for (const [, task, number] of mappings) {
    const index = Number(number)
    try {
      const path = await saveImage(board, task, files[index - 1])
      results.push({ task, index, path })
    } catch (error) {
      results.push({ task, index, error: error.code ? '無法寫入待辦附件。' : error.message })
    }
  }
  console.log(JSON.stringify(results))
  if (results.some(result => result.error)) process.exitCode = 1
}

try {
  await main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof SyntaxError || error.code ? '無法讀取待辦檔案或 OpenCode 附件資料。' : error.message)
  process.exitCode = 1
}
