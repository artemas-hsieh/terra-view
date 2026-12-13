import { describe, expect, it } from 'vitest'
import sample from '../lessons/diurnal-star-motion/lesson.json'
import { inspectLessons } from './manifest'

const folder = `src/lessons/${sample.id}`
const manifest = `${folder}/lesson.json`
const entry = `${folder}/index.ts`

describe('教材接入資料', () => {
  it('接受完整教材及相符的入口', () => {
    const result = inspectLessons({ [manifest]: JSON.stringify(sample) }, [entry])
    expect(result.errors).toEqual([])
    expect(result.lessons[0].manifest.id).toBe(sample.id)
  })

  it('經緯度的預設值須在範圍內，工具列至多一個快速動作', () => {
    const data = structuredClone(sample)
    const coordinates = data.controls.findIndex(control => control.id === 'coordinates')
    data.controls[coordinates].default = { latitude: 90.1, longitude: -181 }
    data.controls.push({ type: 'button', id: 'other-action', label: '另一個操作', presentation: 'quick-action' })
    const { errors } = inspectLessons({ [manifest]: JSON.stringify(data) }, [entry])
    expect(errors).toEqual([
      expect.stringContaining(`controls.${coordinates}.default.latitude`),
      expect.stringContaining(`controls.${coordinates}.default.longitude`),
      expect.stringContaining(`controls.${data.controls.length - 1}.presentation`),
    ])
  })

  it('指出遺失欄位、遺失入口或遺失教材資料', () => {
    const { errors } = inspectLessons({ [manifest]: JSON.stringify({ id: sample.id }) }, ['src/lessons/orphan/index.ts'])
    expect(errors).toEqual(expect.arrayContaining([
      expect.stringContaining(`${manifest} › title`),
      expect.stringContaining(`${entry}：缺少模組入口`),
      expect.stringContaining('src/lessons/orphan/lesson.json：缺少教材資料'),
    ]))
  })

  it('拒絕重複 ID 與目錄名稱不符', () => {
    const other = 'src/lessons/another'
    const json = JSON.stringify(sample)
    const { errors } = inspectLessons({ [manifest]: json, [`${other}/lesson.json`]: json }, [entry, `${other}/index.ts`])
    expect(errors).toHaveLength(2)
    expect(errors.join('\n')).toMatch(/重複[\s\S]*須與目錄名稱/)
  })

  it('指出重複控制項、表單預設值及無效的指引引用', () => {
    const data = structuredClone(sample)
    const view = data.controls.findIndex(control => control.id === 'view')
    const time = data.controls.findIndex(control => control.id === 'time')
    const duplicate = data.controls.length
    const step = data.quickStart.findIndex(item => item.controlId === 'time')
    const originalTime = { ...data.controls[time] }
    data.controls[view].default = 'unknown'
    data.controls[time].default = 0.1
    data.controls.push(originalTime)
    data.quickStart[step].controlId = 'unknown'
    const { errors } = inspectLessons({ [manifest]: JSON.stringify(data) }, [entry])
    expect(errors).toHaveLength(4)
    expect(errors).toEqual([
      expect.stringContaining(`controls.${view}.default`),
      expect.stringContaining(`controls.${time}.default`),
      expect.stringContaining(`controls.${duplicate}.id`),
      expect.stringContaining(`quickStart.${step}.controlId`),
    ])
  })

  it('接受既有靜態步驟，且重設步驟只能由共用的重設完成', () => {
    const { action, controlId, observe } = sample.quickStart.find(step => step.controlId === 'time')!
    const legacy = { ...sample, quickStart: [{ action, controlId, observe }] }
    expect(inspectLessons({ [manifest]: JSON.stringify(legacy) }, [entry]).errors).toEqual([])
    const badReset = { ...sample, quickStart: [{ action, observe, guide: { target: 'reset', event: 'other' } }] }
    const { errors } = inspectLessons({ [manifest]: JSON.stringify(badReset) }, [entry])
    expect(errors).toEqual([expect.stringContaining('quickStart.0.guide')])
  })

  it('保留其他教材，並指出哪個檔案的 JSON 無法解析', () => {
    const broken = 'src/lessons/broken'
    const { lessons, errors } = inspectLessons(
      { [manifest]: JSON.stringify(sample), [`${broken}/lesson.json`]: '{"id":' },
      [entry, `${broken}/index.ts`],
    )
    expect(lessons).toHaveLength(1)
    expect(errors).toEqual([expect.stringContaining(`${broken}/lesson.json：JSON 格式錯誤`)])
  })
})
