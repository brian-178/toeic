# 多益 30 天訓練

每天 30 分鐘的多益互動訓練網頁，適合目前約 500–650 分、目標 700 分以上的學習者。操作介面與解析使用繁體中文，題目與選項使用英文。

內容包含 30 天、556 題每日題目、124 題弱點加強題、300 個商務單字，以及第 1、10、20、30 天的階段測驗。

## 功能

- 每日任務：單字、聽力、文法、閱讀、弱點加強、錯題複習，合計約 30 分鐘。第 1 天是程度檢測。
- 弱點加強：依各項目最近 12 題的正確率，從弱到強挑選題目。
- 錯題本：答錯自動收錄，可重新作答、查看解析、標記已掌握。
- 分析：各項技能正確率、每日趨勢、歷史作答紀錄。
- 聽力：預先產生的美式與英式語音，作答後顯示逐字稿與中文翻譯。
- 可安裝成手機 App（PWA），支援離線使用；學習紀錄可匯出、匯入。

## 使用方式

- 電腦：直接開啟 `index.html`，或用任何靜態網頁伺服器開啟（離線安裝功能需要伺服器）。
- 手機試用：手機和電腦連同一個 Wi-Fi，執行 `node tools/serve.mjs`，再用手機開啟畫面顯示的網址（不支援離線使用）。
- 網址：把整個資料夾放到 GitHub Pages 等靜態網站服務即可，不需要後端。
- iPhone / iPad：用 Safari 開啟網址，點「分享」，再選「加入主畫面」。

學習紀錄只存在瀏覽器的 localStorage，不會上傳。

## 新增題目

1. 在 `content/` 新增 `dayNN.mjs`（格式參考現有檔案）。可用 `content/helpers.mjs` 的簡寫。正確答案一律寫在第一個選項，建置時會依題號固定打散。
2. `node tools/build.mjs`：檢查內容並產生 `data/`。
3. `python tools/make_audio.py <模型資料夾>`：只產生新增或有變動的音檔。
4. `node tools/build.mjs --strict`：確認音檔與圖片齊全。

語音使用 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)，需要 `pip install kokoro-onnx soundfile`、ffmpeg，並從 [kokoro-onnx 發行頁](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) 下載 `kokoro-v1.0.onnx` 與 `voices-v1.0.bin`。

## 授權與聲明

- 照片來自 Wikimedia Commons，各有不同授權，詳見 `content/photos.json` 或網頁「更多」頁。使用時請保留出處。
- 題目皆為原創練習題，與 ETS 無關，也未經其認可。TOEIC 是 ETS 的註冊商標。
