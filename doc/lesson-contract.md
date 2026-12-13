# 教材接入規格

每份教材在 `src/lessons/<id>/`，包含 `lesson.json`、`index.ts` 以及教材自己的模型、視圖、測試和素材。預覽自動找出教材，`/?lesson=<id>` 可直接開啟。可參考[恆星](../src/lessons/diurnal-star-motion/lesson.json)及[太陽](../src/lessons/solar-incidence/lesson.json)的資料。

## 教材封面

清單使用從實際教材觀察區擷取的 5:2 `cover.png`，保留教材的背景、模型與科學標識原色。沒有截圖時顯示灰階底紋；舊的手繪 `cover.svg` 不再作為封面來源。新增教材，或改動模型造型、科學標識、配色或初始構圖時，重新截圖並一併更新封面；交付前從清單開啟教材，比對背景、模型和標識。必要的教材資訊須能從標題或教材內容取得。

啟動 `npm run dev`，使用本機安裝的 Playwright CLI 與 Chrome 從實際教材更新封面。可一次指定多個教材 ID：

```sh
npm run covers -- http://localhost:5173/ diurnal-star-motion solar-incidence
```

## `lesson.json`

| 欄位 | 格式 |
| --- | --- |
| `id` | 以小寫英文字母開頭，可用小寫英文字母、數字及單一連字號，須與目錄名稱相同且全站唯一。 |
| `title`、`learningGoal` | 教材名稱及一句可驗證的學習目標。 |
| `category` | 選填。教材清單的主題標籤；新教材請沿用地球的歷史、天文、地質、大氣、海洋、自然災害。 |
| `viewStatusPlacement` | 選填。`output.view()` 預設顯示於觀察資訊區（`"stage"`）；用 `"controls"` 移到操作面板，或用 `"hidden"` 略去重複狀態。 |
| `reflection` | 選填。完整指引末尾的思考問題。 |
| `controls` | 非空陣列。每項都有 `id`、`label` 和 `type`，依下表加上對應欄位。 |
| `quickStart` | 至少一項 `{ action, controlId, observe }`，通常引用既有控制項，可加 `guide` 啟用逐步引導。全部步驟都顯示於「怎麼操作」；未啟用逐步引導時，第一項亦顯示於操作面板。 |
| `legend` | `{ label, shape, tone }` 陣列，可為空。看 [Design System](design-system.md) 選擇標記。 |
| `modelNotes` | `{ assumptions, limitations, sources }`；`sources` 至少一筆 `{ label, url }`，網址為 HTTP 或 HTTPS。 |

| `type` | 額外欄位 | `handleControl` 接收值 |
| --- | --- | --- |
| `button` | 選填 `presentation: "quick-action"`；每份教材至多一項，收合操作面板時仍顯示。 | `undefined` |
| `coordinates` | `default: { latitude, longitude }`，以度為單位，緯度 −90 至 90、經度 −180 至 180，接受小數。欄位直接顯示在操作面板；按 Enter 或離開整組欄位時檢核並套用。 | `{ latitude, longitude }` |
| `switch` | `default`：布林值 | 布林值 |
| `range` | `default`、`min`、`max`、`step` 為有限數值；`unit` 為可讀單位。預設值須符合範圍及步進。 | 數值 |
| `select` | `options` 至少兩項 `{ value, label }`，值不可重複；`default` 必須是其中之一。`presentation: "segments"` 可改用橫列選項。 | 選項值字串 |

## `index.ts`

```ts
import type { MountLesson } from '../../lesson-contract'

export const mountLesson: MountLesson = (viewport, output) => {
  // 在 viewport 放置教材畫面；教材自己持有模擬狀態。
  output.view('觀察視角或畫面的名稱')
  output.summary('一行可讀的觀察結果。')
  return {
    handleControl(id, value) { /* 更新模型及畫面 */ },
    reset() { /* 取消動畫，復原模型、視圖及控制項 */ },
    dispose() { /* 釋放事件、動畫、繪圖資源及自建的節點 */ },
  }
}
```

`output.control(id, { value, disabled, label })` 以選填欄位更新共用控制項。`label` 用於按鈕切換動詞，例如「播放時間」和「暫停時間」。重設後由教材回報實際狀態；不要直接尋找或修改控制區 DOM。用 `output.fail(text)` 回報無法繪製等狀況，共用頁面會停用操作並保留說明與返回入口。無法繪圖時也應讓 `dispose()` 可安全呼叫。資料與正式型別位於 [`src/lesson-contract/`](../src/lesson-contract/)。

經緯度可用 `output.control(id, { status: '已更新觀察位置' })` 就地回報結果；由其他操作改變位置或重設時才回傳 `value`，避免動畫覆蓋正在編輯的輸入。相依操作可先呼叫 `output.commitControl?.(id)` 檢核並套用輸入；若回傳 `false`，停止該操作並回報原有選取狀態。例如選「地表視角」前，先確認當前座標有效。

使用 `output.sceneBackground?.('#RRGGBB')` 設定場景主底色並自動切換共用介面的深淺。背景若由模型自行繪製，也應在主要色調確實改變時回報代表色。窄或低高度視窗的場景會隨控制面板開合調整大小，教材須依實際容器尺寸繪製。（[Design System](design-system.md#教材版型與互動)）

在 `quickStart` 步驟加 `guide: { event }`，共用頁面會在「怎麼操作」視窗頂端提供引導入口，啟動後高亮該步的 `controlId`。若要高亮觀察區，加 `target: "scene"`，此時可省略 `controlId`。在指定操作確實生效後呼叫 `output.guideEvent?.(event)`；例如從太空選點要等鏡頭抵達才回報。共用「重設」用 `guide: { target: "reset", event: "reset" }`，不用由教材回報。開始逐步引導會關閉說明並呼叫 `reset({ forGuide: true })`；若教材預設自動播放，可在引導開始時改為暫停。未設定 `guide` 的步驟仍可在完整說明中閱讀。

預覽時只用本機資源與已安裝依賴。把科學計算寫成無 DOM 的函式，隨教材放入至少一個 `*.test.ts`，再執行 `npm run check`。
