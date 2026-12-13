import { z } from 'zod'

const text = z.string().trim().min(1, '請填寫文字')
const id = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, '請使用小寫英文字母開頭、數字或連字號')
const field = { id, label: text }
export const coordinateLimits = { latitude: 90, longitude: 180 }
const coordinates = z.object({
  latitude: z.number().min(-coordinateLimits.latitude).max(coordinateLimits.latitude),
  longitude: z.number().min(-coordinateLimits.longitude).max(coordinateLimits.longitude),
})
const control = z.discriminatedUnion('type', [
  z.object({
    ...field, type: z.literal('button'),
    presentation: z.literal('quick-action').optional(),
  }),
  z.object({ ...field, type: z.literal('coordinates'), default: coordinates }),
  z.object({ ...field, type: z.literal('switch'), default: z.boolean() }),
  z.object({
    ...field, type: z.literal('range'), default: z.number(),
    min: z.number(), max: z.number(), step: z.number().positive(), unit: text,
  }),
  z.object({
    ...field, type: z.literal('select'), default: text,
    presentation: z.literal('segments').optional(),
    options: z.array(z.object({ value: text, label: text })).min(2, '請至少提供兩個選項'),
  }),
])

const manifest = z.object({
  id,
  title: text,
  category: text.optional(),
  learningGoal: text,
  viewStatusPlacement: z.enum(['stage', 'controls', 'hidden']).optional(),
  controls: z.array(control).min(1, '請至少提供一個控制項'),
  quickStart: z.array(z.object({
    action: text, observe: text, controlId: id.optional(),
    guide: z.object({ event: id, target: z.enum(['scene', 'reset']).optional() }).optional(),
  })).min(1, '請提供第一個動作'),
  reflection: text.optional(),
  legend: z.array(z.object({
    label: text, shape: z.enum(['diamond', 'ring', 'line', 'dash', 'arrow', 'band']),
    tone: z.enum(['target', 'reference', 'neutral']),
  })),
  modelNotes: z.object({
    assumptions: text,
    limitations: text,
    sources: z.array(z.object({
      label: text, url: z.url({ protocol: /^https?$/ }),
    })).min(1, '請提供至少一項查證來源'),
  }),
}).superRefine((data, context) => {
  const seen = new Set<string>()
  let quickAction = false
  data.controls.forEach((item, index) => {
    const issue = (field: string, message: string) =>
      context.addIssue({ code: 'custom', path: ['controls', index, field], message })
    if (seen.has(item.id)) issue('id', '控制項 ID 重複')
    seen.add(item.id)
    if (item.type === 'button' && item.presentation === 'quick-action') {
      if (quickAction) issue('presentation', '一份教材只可有一個快速動作')
      quickAction = true
    }
    if (item.type === 'range') {
      if (item.max <= item.min) issue('max', '必須大於最小值')
      const offset = (item.default - item.min) / item.step
      if (item.default < item.min || item.default > item.max || Math.abs(offset - Math.round(offset)) > 1e-7) {
        issue('default', '預設值須在範圍內並符合步進')
      }
    }
    if (item.type === 'select') {
      const values = new Set(item.options.map(option => option.value))
      if (values.size !== item.options.length) issue('options', '選項值不得重複')
      if (!values.has(item.default)) issue('default', '預設值必須是選項之一')
    }
  })
  data.quickStart.forEach((step, index) => {
    if (step.controlId ? !seen.has(step.controlId) : !step.guide?.target) {
      context.addIssue({
        code: 'custom', path: ['quickStart', index, 'controlId'], message: '找不到對應控制項',
      })
    }
    if (step.guide && (step.guide.target === 'reset') !== (step.guide.event === 'reset')) {
      context.addIssue({
        code: 'custom', path: ['quickStart', index, 'guide'], message: '重設步驟的目標與事件都須為 reset',
      })
    }
  })
})

export type LessonManifest = z.infer<typeof manifest>
export type Control = LessonManifest['controls'][number]
export type Coordinates = z.infer<typeof coordinates>

export function inspectLessons(
  manifests: Record<string, string>,
  entryPaths: Iterable<string>,
) {
  const entries = new Set(entryPaths)
  const declared = new Set<string>()
  const seen = new Set<string>()
  const lessons: { manifest: LessonManifest; directory: string }[] = []
  const errors: string[] = []
  for (const [path, json] of Object.entries(manifests)) {
    const directory = path.slice(0, path.lastIndexOf('/'))
    const folder = directory.split('/').at(-1)
    const entry = `${directory}/index.ts`
    declared.add(entry)
    if (!entries.has(entry)) errors.push(`${entry}：缺少模組入口`)

    let value: unknown
    try {
      value = JSON.parse(json)
    } catch (error) {
      errors.push(`${path}：JSON 格式錯誤（${String(error)}）`)
      continue
    }
    const result = manifest.safeParse(value)
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push(`${path}${issue.path.length ? ` › ${issue.path.join('.')}` : ''}：${issue.message}`)
      }
      continue
    }
    const { id } = result.data
    const duplicate = seen.has(id)
    seen.add(id)
    if (duplicate) errors.push(`${path} › id：教材 ID「${id}」重複`)
    if (id !== folder) errors.push(`${path} › id：須與目錄名稱「${folder}」相同`)
    if (id === folder && !duplicate) lessons.push({ manifest: result.data, directory })
  }
  for (const path of entries) {
    if (!declared.has(path)) errors.push(`${path.slice(0, path.lastIndexOf('/'))}/lesson.json：缺少教材資料`)
  }
  return { lessons, errors }
}
