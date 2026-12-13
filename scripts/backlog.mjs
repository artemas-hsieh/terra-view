import { open, readFile, rename, unlink } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const path = fileURLToPath(new URL('../doc/backlog.md', import.meta.url))
const activeSectionNames = ['本版', '進行中', '待驗收']
const sectionNames = [...activeSectionNames, '候選', '已完成']
const searchPageSize = 10
const transitions = new Map([
  ['plan', { from: ['候選'], to: '本版' }],
  ['start', { from: ['本版', '待驗收'], to: '進行中' }],
  ['review', { from: ['本版', '進行中'], to: '待驗收', record: '改動摘要' }],
  ['done', { from: ['本版', '進行中', '待驗收'], to: '已完成', record: '驗收結果' }],
  ['defer', { from: ['本版', '進行中', '待驗收'], to: '候選' }],
  ['reopen', { from: ['已完成'], to: '候選', record: '重開原因' }],
])
const usage = `npm run backlog [-- list]
npm run backlog -- active
npm run backlog -- search ["關鍵字"] [--section 候選] [--page 2]
npm run backlog -- show TV-001
npm run backlog -- add "標題" "問題" "驗收條件"
npm run backlog -- plan TV-001
npm run backlog -- start TV-001
npm run backlog -- review TV-001 "改了什麼"
npm run backlog -- done TV-001 "驗收結果"
npm run backlog -- defer TV-001
npm run backlog -- reopen TV-001 "原驗收未達成的原因"

active 只列本版目標及本版、進行中、待驗收的任務標題。
search 比對任務全文，每頁 ${searchPageSize} 筆；省略關鍵字須指定段落。`

function parse(markdown) {
  const [intro, ...blocks] = markdown.replaceAll('\r\n', '\n').split(/^## /m)
  const sections = blocks.map(block => {
    const [name, ...lines] = block.split('\n')
    const [note, ...cards] = `\n${lines.join('\n')}`.split(/(?=^### TV-\d{3,} .+$)/m)
    return {
      name,
      note: note.trim(),
      items: cards.map(card => ({ id: card.split(' ')[1], text: card.trim() })),
    }
  })
  const names = new Set(sections.map(section => section.name))
  if (sections.length !== sectionNames.length || !sectionNames.every(name => names.has(name))) {
    throw new Error(`doc/backlog.md 必須各有一個以下段落：${sectionNames.join('、')}。`)
  }
  const items = sections.flatMap(section => section.items)
  if (new Set(items.map(item => item.id)).size !== items.length) {
    throw new Error('doc/backlog.md 有重複的待辦編號。')
  }
  return { intro: intro.trimEnd(), sections, items }
}

function format({ intro, sections }) {
  const blocks = sections.map(({ name, note, items }) => (
    [`## ${name}`, note, ...items.map(item => item.text)].filter(Boolean).join('\n\n')
  ))
  return `${[intro, ...blocks].join('\n\n')}\n`
}

function taskHeading({ text }) {
  return text.split('\n', 1)[0].slice(4)
}

function list(sections) {
  return sections.map(({ name, note, items }) => {
    const heading = `${name}（${items.length}）`
    const goal = name === '本版' && note ? [note] : []
    const titles = items.map(item => `  ${taskHeading(item)}`)
    return [heading, ...goal, ...titles].join('\n')
  }).join('\n\n')
}

function show(sections, rawId) {
  const id = rawId.trim().toUpperCase()
  for (const { name, items } of sections) {
    const task = items.find(item => item.id === id)
    if (task) return `狀態：${name}\n\n${task.text}`
  }
  throw new Error(`找不到 ${id}。`)
}

function search(sections, args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { section: { type: 'string' }, page: { type: 'string' } },
  })
  const keyword = (positionals[0] ?? '').trim().toLowerCase()
  const { section, page: rawPage = '1' } = values
  if (positionals.length > 1 || (!keyword && !section)) {
    throw new Error(`請提供一個關鍵字，或用 --section 指定段落。\n${usage}`)
  }
  if (section !== undefined && !sectionNames.includes(section)) {
    throw new Error(`--section 必須是：${sectionNames.join('、')}。`)
  }
  const page = Number(rawPage)
  if (!/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(page)) {
    throw new Error('--page 必須是正整數。')
  }

  const selected = section ? sections.filter(candidate => candidate.name === section) : sections
  const matches = selected.flatMap(({ name, items }) => (
    items.filter(item => item.text.toLowerCase().includes(keyword))
      .map(item => ({ name, item }))
  ))
  if (matches.length === 0) return '沒有符合的任務（0 筆）。'
  const pages = Math.ceil(matches.length / searchPageSize)
  if (page > pages) throw new Error(`找不到第 ${page} 頁：共 ${matches.length} 筆、${pages} 頁。`)

  const start = (page - 1) * searchPageSize
  const rows = matches.slice(start, start + searchPageSize)
    .map(({ name, item }) => `  [${name}] ${taskHeading(item)}`)
  const nextPage = page < pages ? [`下一頁：加上 --page ${page + 1}`] : []
  return [`共 ${matches.length} 筆（第 ${page}／${pages} 頁）`, ...rows, ...nextPage].join('\n')
}

function edit(backlog, command, args) {
  const { sections, items } = backlog
  if (command === 'add') {
    const [title, problem, acceptance] = args
    const lastNumber = Math.max(0, ...items.map(item => Number(item.id.slice(3))))
    const id = `TV-${String(lastNumber + 1).padStart(3, '0')}`
    sections.find(section => section.name === '候選').items.push({
      id,
      text: `### ${id} ${title}\n\n- **問題**：${problem}\n- **驗收**：${acceptance}`,
    })
    return { changed: true, message: `${id} 已新增至候選。` }
  }

  const [rawId, result] = args
  const id = rawId.toUpperCase()
  const source = sections.find(section => section.items.some(item => item.id === id))
  if (!source) throw new Error(`找不到 ${id}。`)
  const transition = transitions.get(command)
  const destination = sections.find(section => section.name === transition.to)
  if (source === destination) {
    return { changed: false, message: `${id} 已在「${destination.name}」。` }
  }
  if (!transition.from.includes(source.name)) {
    throw new Error(`${id} 目前在「${source.name}」，無法用 ${command} 移到「${destination.name}」。`)
  }
  const index = source.items.findIndex(item => item.id === id)
  const [item] = source.items.splice(index, 1)
  if (transition.record) item.text += `\n- **${transition.record}**：${result}`
  destination.items.push(item)
  return { changed: true, message: `${id} 已移至「${destination.name}」。` }
}

async function update(command, args) {
  const draftPath = `${path}.tmp`
  const draft = await open(draftPath, 'wx').catch(error => {
    if (error.code === 'EEXIST') throw new Error('doc/backlog.md 正在更新，請稍後再試。')
    throw error
  })
  let saved = false
  try {
    const original = await readFile(path, 'utf8')
    const backlog = parse(original)
    const { changed, message } = edit(backlog, command, args)
    if (changed) {
      const text = format(backlog)
      await draft.writeFile(original.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text)
      await draft.close()
      if (await readFile(path, 'utf8') !== original) {
        throw new Error('doc/backlog.md 已被修改，請重新執行指令。')
      }
      await rename(draftPath, path)
      saved = true
    }
    return message
  } finally {
    if (!saved) {
      await draft.close()
      await unlink(draftPath)
    }
  }
}

async function main([command = 'list', ...args]) {
  if (command === '--help' || command === 'help') return usage
  if (command === 'search') {
    return search(parse(await readFile(path, 'utf8')).sections, args)
  }
  if (command === 'show' && args.length === 1 && /^TV-\d{3,}$/i.test(args[0].trim())) {
    return show(parse(await readFile(path, 'utf8')).sections, args[0])
  }
  if ((command === 'list' || command === 'active') && !args.length) {
    const { sections } = parse(await readFile(path, 'utf8'))
    return list(command === 'active' ? sections.filter(({ name }) => activeSectionNames.includes(name)) : sections)
  }

  const transition = transitions.get(command)
  if (command !== 'add' && !transition) throw new Error(usage)
  const expected = command === 'add' ? 3 : transition.record ? 2 : 1
  const values = args.map(value => value.trim())
  if (values.length !== expected || values.some(value => !value || /[\r\n]/.test(value))) {
    throw new Error(`請提供 ${expected} 個非空白的單行參數。\n${usage}`)
  }
  return update(command, values)
}

try {
  console.log(await main(process.argv.slice(2)))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
