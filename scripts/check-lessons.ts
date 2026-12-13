import { readFile, readdir } from 'node:fs/promises'
import ts from 'typescript'
import { inspectLessons } from '../src/lesson-contract/manifest'

const root = 'src/lessons'
const manifests: Record<string, string> = {}
const entries = new Set<string>()
const errors: string[] = []
for (const folder of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!folder.isDirectory() || folder.name.startsWith('.')) continue
  const dir = `${root}/${folder.name}`
  const paths = await readdir(dir)
  const manifest = `${dir}/lesson.json`
  if (paths.includes('lesson.json')) {
    try {
      manifests[manifest] = await readFile(manifest, 'utf8')
    } catch (error) {
      errors.push(`${manifest}：${String(error)}`)
    }
  } else if (!paths.includes('index.ts')) {
    errors.push(`${manifest}：缺少教材資料`, `${dir}/index.ts：缺少模組入口`)
  }
  if (paths.includes('index.ts')) {
    const entry = `${dir}/index.ts`
    entries.add(entry)
  }
}

const result = inspectLessons(manifests, entries)
errors.push(...result.errors)

if (entries.size) {
  const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, '.')
  const contractPath = 'src/lesson-contract/index.ts'
  const program = ts.createProgram([...entries, contractPath], options)
  const checker = program.getTypeChecker()
  const contract = program.getSourceFile(contractPath)!
  const contractModule = checker.getSymbolAtLocation(contract)!
  const mountContract = checker.getExportsOfModule(contractModule).find(symbol => symbol.name === 'MountLesson')!
  const expected = checker.getDeclaredTypeOfSymbol(mountContract)
  for (const entry of entries) {
    const source = program.getSourceFile(entry)
    const module = source && checker.getSymbolAtLocation(source)
    const mount = module && checker.getExportsOfModule(module).find(symbol => symbol.name === 'mountLesson')
    const actual = source && mount && checker.getTypeOfSymbolAtLocation(mount, source)
    if (!actual?.getCallSignatures().length || !checker.isTypeAssignableTo(actual, expected)) {
      errors.push(`${entry} › mountLesson：須匯出符合 MountLesson 規格的教材入口`)
    }
  }
}

if (errors.length || !result.lessons.length) {
  console.error(errors.length ? errors.join('\n') : `${root}：找不到教材`)
  process.exitCode = 1
} else {
  console.log(`教材資料與入口：${result.lessons.length} 份通過`)
}
