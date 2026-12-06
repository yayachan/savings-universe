我的存錢小宇宙 V1.0 安裝教學
1. 解壓縮 ZIP。登入 github.com，建立全新 repository，例如 savings-universe（不要覆蓋收藏小宇宙）。選 Public，Create repository。
2. Add file > Upload files，把解壓後的所有檔案上傳到 repository 根目錄（不要把 ZIP 或外層資料夾直接上傳）。Commit changes。
3. Settings > Pages > Build and deployment > Source: Deploy from a branch > Branch: main / (root) > Save。
4. 等待部署完成，在 Pages 頁面點 Visit site。
5. Android Chrome：開啟網站，右上角三點 > 安裝應用程式或新增至主畫面。iPad Safari：分享 > 加入主畫面。第一次須連網，之後可離線使用。
6. 更新時先在設定匯出 JSON，再覆蓋同一 repository 的程式檔案。保持網址不變。不要上傳財務 JSON 備份到 GitHub。
使用順序：預算頁填收入、固定支出、分期，設定存錢比例，分配信封；存款頁可建立帳戶及目標；記帳頁按需要記錄。預算收入與實際記帳不會自動互相新增，避免重複計算。存錢罐只是資金用途標記，實際帳戶轉帳需另記。固定支出已繳標記不會自動新增交易。
限制：本機資料無同步、無加密鎖；CSV 是 Excel 可開啟的交易明細，非原生 XLSX；匯率手動更新。上月帶入的是預算額，不是未花餘額。固定支出及分期規則編輯會影響適用月份的預算。初始匯率僅為示例。請定期備份。此版未匯入舊 Excel 資料。
