# 練習英文 · English Learning Game

<img src="icon.svg" alt="練習英文 icon" width="96" />

像玩遊戲一樣循序漸進練英文：為繁體中文使用者（CEFR A1 往 A2）設計的闖關式英文學習 App。原創吉祥物「芽芽」陪跑，彎曲地圖、一題一畫面、即時回饋——節奏借鑑 Duolingo，內容與呈現皆為原創。

A game-like English learning app for Traditional Chinese speakers (CEFR A1 → A2): a winding adventure map, one question per screen, instant feedback, and an original mascot. Duolingo-inspired rhythm, original content.

## 功能 Features

- **循序闖關地圖**：嚴格一關一關解鎖，每關最佳成績達三星才解鎖下一關；不用自己選要練什麼，系統排好路線。20 關後自動長出新單元（日常、食物、動物、太空、科技、心情、理財等 20 個主題輪替，約 160 關後才重複），永遠有下一關，舊單詞間隔複習混回後面的關卡。
- **先教再考**：新單詞／短句先一張一張教（中文意思＋自然美式發音＋慢速版），認識了才進小挑戰；只考教過的。題目中的英文單詞可點看意思並播放發音。
- **題型輪替**：看中文選英文、單詞配對、點字塊拼句子（可拖曳排序）、聽音選答、填空、限時挑戰、Boss 關。重玩同一關會換題目、題型與選項位置。
- **口說判斷**：跟讀時用瀏覽器語音辨識聽你唸，逐詞顯示唸對／沒聽到的單詞，寬鬆通過（口音辨識得出來就算過）；不支援或被拒絕時保留自己確認備案，不卡關。
- **情景對話**：每關先交代中文情景（在哪裡、對方是誰、要達成什麼），對方先說一句，你回一句合適的英文就自動完成結算、進下一關（AI 判定，見下方金鑰說明）。
- **安靜模式**：不方便聽聲音或說話時一鍵切換——聽力改看文字、跟讀改點選拼句、對話改打字，獎勵與解鎖照常。
- **錯題集／單詞練習本／單詞遊戲**：答錯自動收進錯題集可重新練習；教過的單詞累計成詞彙量，可搜尋、標記已掌握；用已學單詞玩選意思、配對、拼單詞。
- **每天有新知**：「新知」分頁每天一則簡單英文小知識（內建 32 則，不需 AI），讀完答一題，單字自動收進單詞練習本；過去的副本也能補讀。
- **每日副本與任務**：每天一份 AI 產生的課程（單字、短文、測驗），到期單字混入複習；每日任務完成自動入帳，不用手動領取。
- **獎勵**：XP、星星、連續天數、成就，全部自動入帳；進度存在伺服器，閒置、鎖屏、重新整理都回到原題。

## 快速開始 Quick start

需要 [Bun](https://bun.sh)（>= 1.1）。

```bash
bun install
bun run dev
```

打開 http://localhost:3000 就能玩。第一次啟動會在 `data/app.db` 建立空的 SQLite 資料庫（第 1 關、0 XP，沒有任何範例進度），之後進度都存在那裡；刪掉該檔案即回到全新狀態。

### AI 功能（選用）

闖關地圖、測驗、聽力跟讀、錯題集、單詞本都不需要金鑰。以下功能需要一個 OpenAI 相容的 chat API：

- 每日副本課程產生
- 情景對話判定與回覆
- 新增單字時自動補中文意思與例句

```bash
cp .env.example .env   # 填入 OPENAI_API_KEY（Bun 會自動載入 .env）
bun run dev
```

`OPENAI_BASE_URL` 與 `OPENAI_MODEL` 可換成任何 OpenAI 相容服務。沒有金鑰時這些功能會顯示清楚的提示，其餘照常運作。

### 其他指令

```bash
bun run build       # 只建置前端到 client/dist
bun run start       # 只啟動伺服器（需先 build）
bun run typecheck   # 前後端型別檢查
PORT=8080 bun run dev
```

## 專案結構 Project layout

```
client/src/          React 前端（手機優先）
  App.tsx            畫面切換、返回鍵、每日副本流程
  tabs.tsx           底部分頁：學習／新知／練習／我的
  game.tsx           關卡玩法（選答、配對、拼句、聽力、Boss…）
  practice.tsx       情景對話、每日副本
  speech.tsx         發音（TTS）、語音辨識、發音判斷、安靜模式
  wordbook.tsx       錯題集、單詞練習本、單詞遊戲
  data.ts            課程路線與題庫（20 關 + 無限延伸單元產生器）
  more-themes.ts     延伸單元的 12 個追加主題
  facts.ts           每日小知識內容
  persist.ts         進行中進度快照（localStorage）
  footer.tsx         固定底部繼續按鈕
server/src/
  actions.ts         所有後端動作（進度、XP、星星、任務、AI 課程／對話）
  schema.ts          Drizzle 資料表定義
  standalone.ts      獨立伺服器（靜態檔案 + /actions + SQLite + AI）
drizzle/             資料庫初始 schema（空狀態）
packages/space-sdk/  本機相容層，見下方說明
space.json           Muse 平台的空間 metadata
```

前後端共用同一份型別：前端 `client/src/api.ts` 直接 import 後端 `Actions` 型別，呼叫時 POST `{ action, args }` 到 `/actions`，伺服器以 zod 驗證請求與回應。獎勵（XP、星星、解鎖）全部在伺服器計算，前端不能自己設定。

## 關於 Muse 平台與相容層

這個 App 原本是 [Muse](https://muse.ai) 平台上的「空間」（web artifact）：在平台上，`@hatch/space-sdk` 提供 `defineAction`、`ctx.db`、`ctx.inference` 與型別化 RPC，進度存在平台的資料庫，AI 由平台提供。

為了讓 repo clone 下來就能獨立執行，`packages/space-sdk/` 放了一層**最小本機相容層**（同名套件，僅實作本 App 用到的 API 子集），`server/src/standalone.ts` 則補上平台原本負責的部分：靜態檔案伺服器、`/actions` 分派、SQLite 儲存、以及用你自己的 OpenAI 相容金鑰做 AI 推論。App 本身的程式碼與平台版相同（僅對話輸入框的長度限制改為直接寫在元件上）。

## 資料與隱私

- Repo 不含任何個人進度、帳號或密鑰；資料庫從空狀態開始。
- 進度只存在你自己的 `data/app.db`；安靜模式、進行中題目等存在瀏覽器 localStorage。
- 語音辨識與發音使用瀏覽器內建 API（`SpeechRecognition` / `speechSynthesis`），不經過本專案的伺服器。
- 只有在你設定 `OPENAI_API_KEY` 後，每日課程與對話內容才會送到你指定的 AI 服務。

## License

尚未指定授權條款。公開瀏覽與個人學習使用沒問題；如需再散布或商用，請先取得作者同意。
