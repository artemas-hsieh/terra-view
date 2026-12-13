# 地球視界

地球視界是給高中地球科學教師的互動教材開發套件。老師可讓自己的 AI 開發工具讀取這個儲存庫、討論教學需求，並試用 AI 新做的教材。

試用後請 AI 整理問題，就會存入[開發待辦](doc/backlog.md)。在同一專案開新對話時，說「請進行下一步開發」，AI 會先提議本輪範圍，等你確認後再做。其他專案可沿用[待辦 Skill](.agents/skills/manage-development-backlog/SKILL.md)。各版本紀錄見 [CHANGELOG.md](CHANGELOG.md)。

## 在本機開啟

使用 Node.js 22.12 以上版本。開啟終端機，在本專案目錄執行：

```sh
npm ci
npm run dev
```

開啟終端機顯示的網址（預設 `http://localhost:5173/`）。清單可開啟「恆星周日視運動」和「太陽高度角與受光」。前者的 3D 畫面需要瀏覽器可使用 WebGL 2；如果無法繪製，仍可查看操作指引與模型說明。（[Vite，無日期](https://v7.vite.dev/guide/)；[three.js，無日期](https://threejs.org/docs/#WebGLRenderer)）

若啟動或操作失敗，提供 AI 終端機錯誤、教材網址、瀏覽器版本和發生前的操作。若看到「無法繪製」，也記下其他教材是否能正常開啟。

## 請 AI 製作教材

用能讀寫本機專案的 AI 工具開啟這個目錄，描述想教的概念、學生可能卡住的地方及希望他們觀察的現象。例如：「我想讓學生操作一個變因，分辨振幅大小與波的傳播速率。開始寫之前，請先跟我確認可操作的變因和如何看出差異。」

AI 開始時應讀取[教材開發 Skill](.agents/skills/create-terra-view-lesson/SKILL.md)。若工具沒有自動讀取，直接請它讀取 `.agents/skills/create-terra-view-lesson/SKILL.md`。

- [教材接入規格](doc/lesson-contract.md)：教材目錄、資料欄位、執行入口與控制事件。
- [Design System](doc/design-system.md)：共用版面、操作用語、科學標記與上手指引。
- [恆星周日視運動](src/lessons/diurnal-star-motion/)：3D 模型與連續視角切換範本。
- [太陽高度角與受光](src/lessons/solar-incidence/)：同一入口接入的獨立 2D 範例。

## 自檢和試用

```sh
npm run check
npm run build
```

`check` 檢查教材資料、目錄與入口、TypeScript 型別及單元測試；`build` 產出 `dist/`。本機瀏覽器再驗證雙向切換、重設、鍵盤與繪圖失敗。

首版自檢使用 macOS、Node.js 24.22.3、Playwright CLI 0.1.26 與 Chrome 159。在乾淨副本安裝後通過 16 項單元測試；開發預覽檢查兩份教材的操作、窄視窗版面、鍵盤、減少動態效果、載入及 WebGL 失敗畫面；打包後再確認兩份教材可操作，教材清單不會先載入 3D 引擎。

教師流程驗收：在新 AI 對話只提供儲存庫與教學需求，記錄它能否找到 Skill、釐清並確認目標、只新增教材目錄，以及通過檢查與預覽。另以直接指定 Skill 路徑的方式驗證備用入口，記錄 AI 工具和瀏覽器版本。

上手驗收：請未看過教材的人依畫面分別做出兩份教材的第一個操作，指出哪裡改變，最後自行重設。記下實際需要口頭提示的步驟。這兩輪試用與程式自檢分開記錄。
