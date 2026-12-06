// 網站內容：資料庫優先，資料庫還沒建立時使用預設內容
import { REST_BASE, ROOT, APP_URL } from './config.js';

const D0 = Date.UTC(2026, 10, 30, 4);
export const DEFAULTS = {
  site: {
    name: 'RMS智慧科技',
    slogan: '掌握0與1的人，終將掌握全世界',
    heroTitle: '掌握 0 與 1，\n就能掌握全世界。',
    heroSub: '從晶片與人工智慧出發，一路做到火箭、衛星與高階機器人。RMS智慧科技，用運算推動下一個時代。',
    about: '## 我們是誰\nRMS智慧科技是一家從高職校園起步的科技公司，核心專注在**晶片**與**人工智慧**。\n\n我們相信，所有複雜的系統最後都能拆解成 0 與 1。把最基礎的東西做到最好，才有能力挑戰最遠的地方。\n\n## 我們在做什麼\n- **晶片與 AI**：一切產品的運算核心\n- **火箭**：把載具送上天空\n- **衛星**：在軌道上看見世界\n- **高階機器人**：讓運算走進真實環境\n\n## 我們的信念\n> 掌握0與1的人，終將掌握全世界',
    contact: { email: '', phone: '', address: '', hours: '' },
    footerNote: ''
  },
  banners: {},
  store: {
    rackforge: { name: 'RackForge 永久授權', desc: '一次兌換，永久使用 RackForge 機架產生器（個人使用；企業另需企業授權）。', price: 1999, active: true, kind: 'item', icon: 'rack', order: 1 },
    rackforge_month: { name: 'RackForge 月租', desc: '每月 250 智慧幣，租用期間可使用 RackForge；可提前續租，到期日往後累加。', price: 250, active: true, kind: 'pass', grants: 'rackforge', icon: 'rack', order: 2 }
  },
  products: {
    p1: { order: 1, icon: 'chip', tag: '核心技術', name: '晶片與 AI', summary: '所有產品的運算心臟。從邏輯閘到神經網路，把 0 與 1 變成判斷力。', body: '## 運算的起點\nRMS 的每一項產品，都建立在晶片與人工智慧之上。\n\n- 以運算效率為優先的設計思維\n- 讓 AI 在邊緣裝置上即時運作\n- 與火箭、衛星、機器人共用同一套核心', link: '', linkText: '' },
    p2: { order: 2, icon: 'rocket', tag: '太空載具', name: '火箭', summary: '把運算送上天空。以精準控制為核心的發射載具。', body: '## 向上\n火箭是 RMS 走向太空的第一步，由自家運算核心負責姿態與導航控制。', link: '', linkText: '' },
    p3: { order: 3, icon: 'satellite', tag: '軌道系統', name: '衛星', summary: '在軌道上看見世界，把資料即時帶回地面。', body: '## 從軌道看世界\nRMS 衛星以低功耗運算平台為基礎，負責觀測、通訊與資料回傳。', link: '', linkText: '' },
    p4: { order: 4, icon: 'robot', tag: '智慧機器', name: '高階機器人', summary: '讓 AI 走進真實環境，感知、判斷並動手完成任務。', body: '## 走進真實世界\nRMS 高階機器人結合感測、運算與控制，讓人工智慧在實體世界裡工作。', link: '', linkText: '' },
    p5: { order: 5, icon: 'rack', tag: '付費工具', name: 'RackForge 機架產生器', summary: '在瀏覽器裡設計 3D 列印的模組化伺服器機架，一鍵下載列印檔。', body: '## 為你的設備量身打造機架\nRackForge 會依照尺寸、承重、散熱與走線空間自動排好機架，並產生可直接列印的 STL 檔與組裝說明。\n\n- 以智慧幣兌換授權（永久 1999／月租 250）；企業另需企業授權\n- 所有列印件都帶有 RMS 標誌', link: 'tools.html?t=rackforge', linkText: '開啟 RackForge' },
    p6: { order: 6, icon: 'ai', tag: 'AI 助理', name: 'RMS Cross World AI', summary: 'RMSAI 團隊打造的 AI 助理 Cross World 1.0。完整功能在 Android App，網頁版 Bot-lite 可免費文字試用。', body: '## 認識 Cross World 1.0\nRMS Cross World AI 是 RMSAI 團隊製作的 AI 助理 App，目前只提供 **Android** 版本。在 App 裡你可以：\n\n- 畫圖、做影片\n- 讀懂圖表與照片\n- 製作檔案\n- 語音對話\n- 搜尋網路取得最新資訊\n- 串接 LINE 與 Discord 機器人\n- 個人化回答，記住你的使用習慣\n\n## 方案\nApp 內以智慧幣月租 **Plus／Pro／Max** 方案，也有免費額度可以先體驗。\n\n## App 與網頁版 Bot-lite 比較\n| 功能 | Android App | 網頁版 Bot-lite |\n|---|---|---|\n| 文字聊天 | 有 | 有 |\n| 畫圖、做影片 | 有 | 沒有 |\n| 讀圖表與照片 | 有 | 沒有 |\n| 製作檔案 | 有 | 沒有 |\n| 語音 | 有 | 沒有 |\n| 搜尋網路 | 有 | 沒有 |\n| LINE／Discord 機器人 | 有 | 沒有 |\n| 個人化回答 | 有 | 沒有 |\n| 費用 | 免費額度＋智慧幣月租方案 | 完全免費，每天有則數上限 |\n\nBot-lite 是免費的精簡試用版，只能文字聊天，功能比 App 陽春很多；想體驗完整的 Cross World 1.0，請下載 App。\n\n[試用網頁版 Bot-lite](tools.html?t=bot)\n\n## 使用須知\n- 需年滿 18 歲\n- AI 的回答可能有錯，重要的醫療、法律、投資決定請詢問專業人士\n- 詳見[服務條款](terms.html)與[隱私權政策](privacy.html)', link: APP_URL, linkText: '下載 Android App' }
  },
  news: {
    n1: { title: 'RMS智慧科技官網正式上線', cat: 'notice', pinned: true, date: D0, summary: '新官網整合公司介紹、產品資訊、最新消息與 RMS 帳號服務。', body: '歡迎來到全新的 RMS智慧科技官網。\n\n註冊 **RMS 帳號** 之後，你可以：\n- 在 RackForge 儲存自己的機架設計\n- 透過聯絡表單直接留言給我們', img: '', author: 'RMS' },
    n2: { title: 'RackForge 機架產生器開放使用', cat: 'news', pinned: false, date: D0 - 864e5, summary: '以智慧幣兌換授權（永久 1999／月租 250）；企業另需企業授權。', body: 'RackForge 已經開放使用，登入 RMS 帳號後可以把設計存到雲端，隨時回來修改。\n\n[立即開啟 RackForge](tools.html?t=rackforge)', img: '', author: 'RMS' },
    n3: { title: 'RMS Cross World AI 登場，網頁版 Bot-lite 免費試用', cat: 'notice', pinned: false, date: Date.UTC(2026, 11, 5), summary: 'RMSAI 團隊的 Cross World 1.0 推出 Android App；網頁版 Cross World Bot-lite 可免費文字試用。', body: 'RMS Cross World AI 是 RMSAI 團隊製作的 AI 助理，完整功能在 **Android App**：畫圖、做影片、讀圖表與照片、做檔案、語音、搜尋網路、LINE／Discord 機器人、個人化回答。\n\n網頁版 **Cross World Bot-lite** 是免費的精簡試用版，只能文字聊天，功能比 App 陽春，登入 RMS 帳號即可使用（每人每天有則數上限）。\n\n[試用 Bot-lite](tools.html?t=bot)\n\n[認識 RMS Cross World AI](products.html?id=p6)', img: '', author: 'RMS' }
  }
};
export const CATS = { notice: '公告', news: '消息', event: '活動' };

let cache;
const withT = (p, ms) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error('timeout')), ms))]);
// 公開內容用 REST 一次讀取（不開長連線）；失敗時改用每日自動產生的快照 data/content.json；再失敗用內建預設
async function rest(k) {
  const r = await withT(fetch(`${REST_BASE}/${ROOT}/${k}.json`, { cache: 'no-store' }), 7000);
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}
const live = (o, now = Date.now()) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => (!v.date || v.date <= now) && (!v.expireAt || v.expireAt > now)));
function shape(site, news, products, banners, src) {
  if (!site) return { ...structuredClone(DEFAULTS), seeded: false, src };
  return { site: { ...DEFAULTS.site, ...site, contact: { ...DEFAULTS.site.contact, ...(site.contact || {}) } }, news: live(news), products: products || {}, banners: banners || {}, seeded: true, src };
}
export async function loadContent() {
  if (cache) return cache;
  cache = (async () => {
    try { const [a, b, c, d] = await Promise.all(['site', 'news', 'products', 'banners'].map(rest)); return shape(a, b, c, d, 'live'); }
    catch (e) {
      try { const j = await withT(fetch(new URL('data/content.json', document.baseURI)).then(r => r.ok ? r.json() : Promise.reject()), 5000); return shape(j.site, j.news, j.products, j.banners, 'snapshot'); }
      catch { return { ...structuredClone(DEFAULTS), seeded: false, offline: true, src: 'default' }; }
    }
  })();
  return cache;
}
export const list = (o) => Object.entries(o || {}).map(([id, v]) => ({ id, ...v }));
export const newsSorted = (o) => list(o).sort((a, b) => ((!!b.pinned) - (!!a.pinned)) || (b.date - a.date));
export const prodSorted = (o) => list(o).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
