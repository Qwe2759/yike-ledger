/* ============================================================================
   yike-ledger · core.js (v5.0)
   纯底层数据与引擎层：IndexedDB 持久化、9 大分类 + 兴趣 3 小类（书/游戏/周边）、
   旧数据无感自动迁移、微信/支付宝/银行 PDF/ZIP 解析、原始指纹防复活去重、
   淘宝明细对碰、商户别名、AI 接口与 GitHub 同步。
   以后美化界面、换皮肤、改图表时完全不需要碰这个文件！
   ============================================================================ */

const CATEGORIES = [
  { id: '吃饭', label: '吃饭', icon: 'utensils', color: '#27272a', bg: '#f4f4f5' },
  { id: '零食', label: '零食', icon: 'cup-soda', color: '#d4a3b5', bg: '#f7f1f4' },
  { id: '护肤', label: '护肤', icon: 'flower-2', color: '#a87487', bg: '#f7f1f4' },
  { id: '服饰', label: '服饰', icon: 'shirt', color: '#52525b', bg: '#f4f4f5' },
  { id: '日用', label: '日用', icon: 'shopping-bag', color: '#71717a', bg: '#f4f4f5' },
  { id: '交通', label: '交通', icon: 'train-front', color: '#a1a1aa', bg: '#f4f4f5' },
  { id: '通信', label: '通信', icon: 'smartphone', color: '#b4b4bc', bg: '#f5f2f4' },
  { id: '兴趣', label: '兴趣', icon: 'sparkles', color: '#3f3f46', bg: '#f4f4f5' },
  { id: '娱乐', label: '娱乐', icon: 'film', color: '#c4c4cc', bg: '#f4f4f5' },
  { id: '待确认', label: '待确认', icon: 'circle-help', color: '#e4e4e7', bg: '#f4f4f5' }
];
const CAT_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));
const VALID_CATS = CATEGORIES.filter(c => c.id !== '待确认').map(c => c.id);
const VALID_7_CATS = VALID_CATS;

// 兴趣分类锁死 3 个专属小类（账单行自带专属小圆点提示）
const INTEREST_SUBTAGS = [
  { id: '书', label: '书', color: '#27272a' },
  { id: '游戏', label: '游戏', color: '#d4a3b5' },
  { id: '周边', label: '周边', color: '#9ca3af' }
];
const INTEREST_SUBTAG_MAP = Object.fromEntries(INTEREST_SUBTAGS.map(s => [s.id, s]));

function detectInterestSubTag(text) {
  const s = String(text || '');
  if (!s) return '';
  if (/书店|图书|微信读书|当当|kindle|杂志|漫画|小说|绘本|画集|设定集|实体书|买书|书籍|阅读/i.test(s)) return '书';
  if (/游戏|steam|switch|ps5|playstation|xbox|任天堂|米哈游|原神|星穹铁道|王者荣耀|和平精英|网易游戏|腾讯游戏|叠纸|恋与|光与夜|点卡|月卡|epic|战网/i.test(s)) return '游戏';
  if (/周边|谷子|吧唧|立牌|手办|盲盒|泡泡玛特|徽章|挂件|色纸|透卡|娃衣|棉花娃|扭蛋|景品|粘土人|一番赏|同人|痛包|小卡|拍立得/i.test(s)) return '周边';
  return '';
}

const GENERIC_ECOMMERCE_KEYWORDS = [
  '京东商户', '京东平台', '京东商城', '网银在线', '拼多多', '淘宝', '天猫',
  '抖音支付', '抖音电商', '唯品会', '得物', '财付通商户', '支付宝商户', '收钱吧', '汇付天下'
];

const INVALID_FLOW_KEYWORDS = [
  '信用卡还款', '花呗还款', '借呗还款', '白条还款', '美团月付还款', '抖音月付还款',
  '余额宝', '零钱通', '理财通', '基金申购', '基金赎回', '定期存款',
  '内部转账', '同名划转', '本人转账', '提现', '零钱提现',
  '银行卡转入', '充值零钱', '朝朝宝', '余利宝', '理财产品', '活期转定期', '定期转活期', '银联代付-提现'
];

const BANK_PASSTHROUGH_KEYWORDS = [
  '支付宝', '财付通', '微信支付', '网联', '银联快捷', '快捷支付', '美团支付', '抖音支付', '京东支付'
];

const ALIPAY_CATEGORY_MAP = {
  '餐饮美食': '吃饭', '交通出行': '交通', '服饰装扮': '服饰', '运动户外': '服饰',
  '美容美发': '护肤', '护肤彩妆': '护肤', '日用百货': '日用', '家居家装': '日用',
  '数码电器': '日用', '母婴亲子': '日用', '宠物': '日用', '生活服务': '日用',
  '充值缴费': '通信', '通讯物流': '通信', '文化休闲': '娱乐', '酒店旅游': '娱乐', '教育培训': '娱乐'
};

// 顺序决定词库命中优先级：零食 / 兴趣 优先于 吃饭 / 娱乐
const BUILTIN_KEYWORD_GROUPS = {
  '零食': [
    '零食', '奶茶', '咖啡', '茶饮', '甜品', '蛋糕', '烘焙', '面包', '冰淇淋', '雪糕',
    '炸鸡', '汉堡', '鸡翅', '薯条', '德克士', '肯德基', '麦当劳', '金拱门', '必胜客',
    '塔斯汀', '华莱士', '瑞幸', '星巴克', '库迪', '喜茶', '奈雪', '霸王茶姬', '茶百道',
    '古茗', '一点点', '蜜雪冰城', '沪上阿姨', '书亦', '好利来', '鲍师傅', '良品铺子',
    '三只松鼠', '来伊份', '百草味', '辣条', '糖果', '巧克力', '布丁', '双皮奶', '芋圆', '烧仙草'
  ],
  '吃饭': [
    '餐饮', '美食', '面馆', '拉面', '米粉', '螺蛳粉', '酸辣粉', '麻辣烫', '火锅', '烧烤',
    '烤肉', '食堂', '快餐', '外卖', '美团外卖', '饿了么', '拉扎斯', '盒马', '叮咚买菜',
    '山姆', '生鲜', '水果', '便利店', '全家', '罗森', '7-11', '饭店', '餐厅', '小厨',
    '小吃', '饺子', '包子', '粥', '炒菜', '盖浇饭', '轻食', '沙拉', '盒饭', '早餐', '午餐', '晚餐', '夜宵'
  ],
  '兴趣': [
    '书店', '图书', '微信读书', '当当', '漫画', '画集', '设定集', '实体书',
    'Steam', 'Switch', '任天堂', '游戏', '米哈游', '叠纸', '原神', '王者荣耀',
    '周边', '谷子', '吧唧', '立牌', '手办', '盲盒', '泡泡玛特', '徽章', '娃衣', '棉花娃', '一番赏', '扭蛋'
  ],
  '娱乐': [
    '娱乐', '猫眼电影', '淘票票', '电影', '影院', '演出', '演唱会', '话剧', '脱口秀',
    '门票', '展览', '博物馆', '网易云音乐', 'QQ音乐', '哔哩哔哩', '爱奇艺', '腾讯视频',
    '优酷', '芒果TV', '健身', '瑜伽', '剧本杀', 'KTV', '旅游', '酒店', '民宿', '景点', '乐园'
  ],
  '服饰': [
    '服饰', '服装', '女装', '男装', '优衣库', 'ZARA', 'UR', '太平鸟', '森马', '波司登',
    '耐克', '阿迪', '安踏', '李宁', '斯凯奇', '蕉下', '外套', '羽绒服', '针织', '毛衣',
    '卫衣', '衬衫', 'T恤', '连衣裙', '半身裙', '牛仔裤', '阔腿裤', '内衣', '文胸', '袜子', '睡衣', '运动鞋', '皮鞋', '靴子', '包包'
  ],
  '护肤': [
    '护肤', '美妆', '化妆', '丝芙兰', '屈臣氏', '珀莱雅', '理肤泉', '雅诗兰黛', '兰蔻',
    '资生堂', '欧莱雅', '薇诺娜', '自然堂', '珂润', '彩棠', '毛戈平', '橘朵', '花西子',
    '面膜', '精华', '面霜', '乳液', '爽肤水', '防晒', '卸妆', '洁面', '洗面奶', '口红', '唇釉', '粉底', '气垫', '眼影', '眉笔', '散粉', '香水', '护手霜', '身体乳'
  ],
  '日用': [
    '日用', '百货', '名创优品', '无印良品', '网易严选', '京东超市', '天猫超市',
    '纸巾', '抽纸', '湿巾', '卫生纸', '洗衣液', '洗发水', '沐浴露', '护发素', '牙膏', '牙刷',
    '耳塞', '眼罩', '收纳', '家居', '家装', '水杯', '雨伞', '毛巾', '床单', '被套', '四件套', '拖鞋', '垃圾袋', '保鲜膜', '清洁剂', '文具', '电池', '数据线', '充电宝'
  ],
  '交通': [
    '交通', '出行', '地铁', '公交', '乘车码', '滴滴', '高德打车', '打车', '网约车', '出租车',
    '曹操出行', 'T3出行', '花小猪', '哈啰', '青桔', '单车', '铁路12306', '高铁', '火车票', '机票', '航空', '停车', '高速', 'ETC', '加油'
  ],
  '通信': ['通信', '通讯', '话费', '流量', '宽带', '中国移动', '中国联通', '中国电信', '广电', 'iCloud', '云空间']
};

const DEFAULT_PRESET_RULES = Object.entries(BUILTIN_KEYWORD_GROUPS).flatMap(([category, words]) =>
  words.map((keyword, idx) => ({ id: `pre_${category}_${idx}`, keyword, category, source: 'preset' }))
);

function getDefaultMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function createCleanState() {
  return {
    currentMonth: getDefaultMonth(),
    monthlyBudget: 4500,
    rules: JSON.parse(JSON.stringify(DEFAULT_PRESET_RULES)),
    savingsGoals: [],
    transactions: [],
    privacyKeywords: [],
    aliases: [],
    deletedHashes: [],
    lockedMonths: [],
    customImportSchemas: [],
    ghSync: { repo: '', file: 'ledger_backup.json', token: '' },
    themeMode: 'light',
    bgImage: '',
    bgOverlayOpacity: 25,
    cardOpacity: 84,
    customAvatar: '',
    activeThemeId: 'default',
    activeThemeCss: '',
    savedThemes: [],
    moodQuote: '把每一笔日常收好',
    printerLcd: '点击 OPEN 打印本月小票 ✦',
    receiptFooter: '每一笔日常，都有地方安放 ♥',
    aiConfig: { baseUrl: '', apiKey: '', model: 'gemini-2.5-flash', desensitize: true }
  };
}

// Keep DB_NAME identical to v2/v3/v4 so existing local bills migrate seamlessly!
const DB_NAME = 'LittleMomentsLedgerDB_v2';
const STORE_NAME = 'app_state';
const LS_KEY = 'little_moments_ledger_v2';
let storageEngine = '内存模式';
let storagePersisted = false;
let appState = createCleanState();

function isSnackText(text) {
  const lower = String(text || '').toLowerCase();
  return BUILTIN_KEYWORD_GROUPS['零食'].some(kw => lower.includes(kw.toLowerCase()));
}

function mapLegacyCategory(oldCat, contextText = '') {
  if (oldCat === '日用百货') return { category: '日用', subTag: '' };
  if (oldCat === '餐饮美食') {
    return { category: isSnackText(contextText) ? '零食' : '吃饭', subTag: '' };
  }
  if (oldCat === '文化娱乐') {
    const sub = detectInterestSubTag(contextText);
    return sub ? { category: '兴趣', subTag: sub } : { category: '娱乐', subTag: '' };
  }
  if (oldCat === '兴趣') {
    return { category: '兴趣', subTag: detectInterestSubTag(contextText) };
  }
  return { category: oldCat, subTag: '' };
}

function migrateLegacyState(state) {
  let changed = false;
  if (Array.isArray(state.transactions)) {
    state.transactions.forEach(t => {
      if (t.type !== 'expense' || t.status === 'filtered') return;
      if (['日用百货', '餐饮美食', '文化娱乐'].includes(t.category)) {
        const mapped = mapLegacyCategory(t.category, `${t.rawMerchant || ''} ${t.merchant || ''}`);
        t.category = mapped.category;
        if (mapped.subTag && !t.subTag) t.subTag = mapped.subTag;
        changed = true;
      } else if (t.category === '兴趣' && !t.subTag) {
        const sub = detectInterestSubTag(`${t.rawMerchant || ''} ${t.merchant || ''}`);
        if (sub) { t.subTag = sub; changed = true; }
      }
    });
  }
  if (Array.isArray(state.rules)) {
    const userRules = state.rules.filter(r => r.source === 'user').map(r => {
      if (['日用百货', '餐饮美食', '文化娱乐'].includes(r.category)) {
        changed = true;
        return { ...r, category: mapLegacyCategory(r.category, r.keyword).category };
      }
      return r;
    });
    const hasLegacyPreset = state.rules.some(r => r.source !== 'user' && ['日用百货', '餐饮美食', '文化娱乐'].includes(r.category));
    const hasNewPreset = state.rules.some(r => r.source !== 'user' && r.category === '零食');
    if (hasLegacyPreset || !hasNewPreset) {
      const userKws = new Set(userRules.map(r => (r.keyword || '').toLowerCase()));
      const freshPresets = JSON.parse(JSON.stringify(DEFAULT_PRESET_RULES)).filter(r => !userKws.has(r.keyword.toLowerCase()));
      state.rules = [...userRules, ...freshPresets];
      changed = true;
    }
  }
  if (!Array.isArray(state.savedThemes)) { state.savedThemes = []; changed = true; }
  if (typeof state.customAvatar !== 'string') { state.customAvatar = ''; changed = true; }
  if (typeof state.activeThemeCss !== 'string') { state.activeThemeCss = ''; changed = true; }
  if (typeof state.activeThemeId !== 'string') { state.activeThemeId = 'default'; changed = true; }
  return changed;
}

function openLedgerDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('No IndexedDB')); return; }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) { reject(err); }
  });
}

async function loadState() {
  const base = createCleanState();
  try {
    const db = await openLedgerDB();
    const saved = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('main');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    storageEngine = 'IndexedDB';
    if (saved && Array.isArray(saved.transactions)) {
      appState = {
        ...base, ...saved,
        aiConfig: { ...base.aiConfig, ...(saved.aiConfig || {}) },
        ghSync: { ...base.ghSync, ...(saved.ghSync || {}) }
      };
      if (migrateLegacyState(appState)) await saveState();
      return;
    }
  } catch (_) {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        appState = {
          ...base, ...parsed,
          aiConfig: { ...base.aiConfig, ...(parsed.aiConfig || {}) },
          ghSync: { ...base.ghSync, ...(parsed.ghSync || {}) }
        };
        if (migrateLegacyState(appState)) await saveState();
      }
      storageEngine = 'LocalStorage';
    } catch (__) {
      storageEngine = '内存模式';
    }
  }
}

async function saveState() {
  try {
    const db = await openLedgerDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(appState, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    storageEngine = 'IndexedDB';
  } catch (_) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(appState));
      storageEngine = 'LocalStorage';
    } catch (__) {
      storageEngine = '内存模式';
    }
  }
}

// Helpers
function isGenericEcommerce(text) {
  const s = String(text || '');
  return GENERIC_ECOMMERCE_KEYWORDS.some(k => s.includes(k));
}

function isMonthLocked(ym) {
  return Array.isArray(appState.lockedMonths) && appState.lockedMonths.includes(ym);
}

function computeSyncFingerprint(str) {
  let h1 = 0x811c9dc5, h2 = 5381;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c; h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2, 33) ^ c;
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function cleanSafeTitleNoise(text) {
  return String(text || '')
    .replace(/【(?:自动发货|[^】]{1,10}代言|官方直发|官方旗舰)】/g, '')
    .replace(/外卖订单$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function applyMerchantAliases(rawName) {
  const list = appState.aliases || [];
  const lower = String(rawName || '').toLowerCase();
  for (const a of list) {
    if (a.keyword && lower.includes(a.keyword.toLowerCase())) return a.alias;
  }
  return null;
}

function extractPrivacyFromHeaderLines(lines) {
  const found = new Set(appState.privacyKeywords || []);
  const joined = lines.slice(0, 35).join('\n');
  const patterns = [
    /(?:姓名|户名|客户名称|账户名称)[：:\s]+([^\s,，;；\n]{2,12})/g,
    /(?:支付宝账户|账号|卡号|账户)[：:\s]+([^\s,，;；\n]{4,32})/g
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(joined)) !== null) {
      const val = (m[1] || '').replace(/[\[\]()（）"]/g, '').trim();
      if (val && val.length >= 2 && !['人民币', '中国', '明细', '账单'].includes(val)) found.add(val);
    }
  }
  appState.privacyKeywords = Array.from(found);
}

function desensitizeMerchant(merchant) {
  let s = String(merchant || '');
  const privList = (appState.privacyKeywords || []).filter(w => w && w.trim().length >= 2);
  for (const kw of privList) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(escaped, 'gi'), '[个人信息]');
  }
  s = s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[邮箱已脱敏]');
  s = s.replace(/1[3-9]\d\*{2,6}\d{2,4}/g, '[手机已脱敏]');
  s = s.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '[手机已脱敏]');
  s = s.replace(/\d{2,6}\*{3,12}\d{2,6}/g, '[卡号已脱敏]');
  s = s.replace(/\*{4,}\d{3,6}/g, '[卡号已脱敏]');
  s = s.replace(/(?:尾号|卡号|账号)[：:\s]*[\d*]{3,22}/g, '[卡号已脱敏]');
  s = s.replace(/(?<!\d)\d{12,22}(?!\d)/g, '[账号已脱敏]');
  s = s.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '');
  s = s.replace(/(?:订单号|商户单号|流水号|交易号)[：:\s]*\S+/g, '');
  s = s.replace(/\d{6,}/g, '***');
  return s.replace(/\s{2,}/g, ' ').trim();
}

function matchCategorySmart(fullText, rawAlipayCategory = '') {
  const text = String(fullText || '').toLowerCase();
  for (const r of appState.rules.filter(r => r.source === 'user')) {
    if (r.keyword && text.includes(r.keyword.toLowerCase())) {
      const subTag = r.category === '兴趣' ? detectInterestSubTag(fullText) : '';
      return { category: r.category, subTag, source: '用户规则', matchedRule: r };
    }
  }
  for (const r of appState.rules.filter(r => r.source !== 'user')) {
    if (r.keyword && text.includes(r.keyword.toLowerCase())) {
      const subTag = r.category === '兴趣' ? detectInterestSubTag(fullText) : '';
      return { category: r.category, subTag, source: '词库匹配', matchedRule: r };
    }
  }
  const rawCat = String(rawAlipayCategory || '').trim();
  if (rawCat && ALIPAY_CATEGORY_MAP[rawCat]) {
    let mapped = ALIPAY_CATEGORY_MAP[rawCat];
    let subTag = '';
    if (mapped === '吃饭' && isSnackText(fullText)) mapped = '零食';
    if (mapped === '娱乐') {
      const det = detectInterestSubTag(fullText);
      if (det) { mapped = '兴趣'; subTag = det; }
    }
    return { category: mapped, subTag, source: `支付宝:${rawCat}`, matchedRule: null };
  }
  return { category: '待确认', subTag: '', source: '', matchedRule: null };
}

function detectInvalidFlow(merchantText, rawTypeText, platform = '') {
  const combined = `${merchantText || ''} ${rawTypeText || ''}`;
  if (platform === '银行卡') {
    for (const pk of BANK_PASSTHROUGH_KEYWORDS) {
      if (combined.includes(pk)) return `银行代扣-${pk}（防重复）`;
    }
  }
  const selfWords = (appState.privacyKeywords || []).filter(w => w.length >= 2);
  if (selfWords.some(w => (merchantText || '').includes(w)) && /(转账|汇款|划转|入账|提现|存入|跨行|网银|手机银行)/.test(combined)) {
    return '本人同名互转（左手倒右手）';
  }
  for (const kw of INVALID_FLOW_KEYWORDS) {
    if (combined.includes(kw)) {
      if (kw.includes('还款')) return '信用/月付还款（非真实消费）';
      if (/(提现|转入|充值|互转|同名|本人)/.test(kw)) return '内部资金划转';
      return '理财/资金内部划转';
    }
  }
  if (rawTypeText && (rawTypeText.includes('不计收支') || rawTypeText.includes('资金转移'))) return '平台标记不计收支';
  return null;
}

// Parsing CSV / XLSX / PDF
function parseCsvLine(line) {
  const res = [];
  let cur = '', inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) { res.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  res.push(cur.trim());
  return res;
}

function decodeBufferAuto(uint8) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(uint8); }
  catch (_) {
    try { return new TextDecoder('gb18030').decode(uint8); }
    catch (__) { return new TextDecoder('utf-8').decode(uint8); }
  }
}

function parseCsvToRows(csvText) {
  return csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map(l => l.trim()).filter(Boolean).map(parseCsvLine);
}

function parseXlsxBytesToRows(uint8) {
  if (!window.XLSX) throw new Error('XLSX 解析组件尚未加载');
  const wb = XLSX.read(uint8, { type: 'array', cellDates: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' }).map(r => (Array.isArray(r) ? r.map(c => String(c ?? '').trim()) : []));
}

function normalizeBillDateTime(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}:\d{2}))?/);
  if (!m) return null;
  return { datePart: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, timePart: m[4] ? m[4].padStart(5, '0') : '12:00' };
}

function parseRowsWithSchema(rows, schema, platformName = '自定义表格') {
  const hIdx = Number(schema.headerRowIndex || 0);
  const imported = [];
  for (let i = hIdx + 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 2) continue;
    const dt = normalizeBillDateTime(cols[schema.dateCol]);
    if (!dt) continue;
    const mRaw = schema.merchantCol >= 0 ? String(cols[schema.merchantCol] || '').trim() : '';
    const iRaw = schema.itemCol >= 0 ? String(cols[schema.itemCol] || '').trim() : '';
    const rawCombined = iRaw && iRaw !== mRaw ? (mRaw ? `${mRaw} · ${iRaw}` : iRaw) : (mRaw || iRaw || '未命名商户');
    let amount = 0, type = 'expense';
    if (schema.expenseCol >= 0 && schema.incomeCol >= 0 && schema.expenseCol !== schema.incomeCol) {
      const expV = Math.abs(parseFloat(String(cols[schema.expenseCol] || '').replace(/[¥￥,\s]/g, '')));
      const incV = Math.abs(parseFloat(String(cols[schema.incomeCol] || '').replace(/[¥￥,\s]/g, '')));
      if (expV > 0) { amount = expV; type = 'expense'; } else if (incV > 0) { amount = incV; type = 'income'; }
    } else if (schema.amountCol >= 0) {
      const rawA = String(cols[schema.amountCol] || '').replace(/[¥￥,\s]/g, '');
      const v = parseFloat(rawA);
      if (!v || isNaN(v)) continue;
      amount = Math.abs(v);
      const inOut = schema.inOutCol >= 0 ? String(cols[schema.inOutCol] || '') : '';
      type = (inOut.includes('收入') || rawA.startsWith('+')) ? 'income' : 'expense';
    }
    if (!amount || isNaN(amount)) continue;
    const rawHash = computeSyncFingerprint(`${platformName}|${dt.datePart}|${dt.timePart}|${amount.toFixed(2)}|${rawCombined}`);
    const displayMerchant = applyMerchantAliases(rawCombined) || cleanSafeTitleNoise(rawCombined) || rawCombined;
    const inv = detectInvalidFlow(rawCombined, '', platformName);
    if (inv) {
      imported.push({ id: 'ai_f_' + Date.now() + '_' + i, date: dt.datePart, time: dt.timePart, type, amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawMerchant: rawCombined !== displayMerchant ? rawCombined : undefined, rawHash, category: '无效流水', platform: platformName, status: 'filtered', filterReason: inv });
    } else if (type === 'income') {
      imported.push({ id: 'ai_i_' + Date.now() + '_' + i, date: dt.datePart, time: dt.timePart, type: 'income', amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawHash, category: '收入', platform: platformName, status: 'active' });
    } else {
      const matched = matchCategorySmart(rawCombined);
      imported.push({ id: 'ai_e_' + Date.now() + '_' + i, date: dt.datePart, time: dt.timePart, type: 'expense', amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawMerchant: rawCombined !== displayMerchant ? rawCombined : undefined, rawHash, category: matched.category, subTag: matched.subTag || '', catSource: matched.source || 'AI表头', platform: platformName, status: 'active' });
    }
  }
  return { allImported: imported };
}

function parseAndCleanBillRows(rows, fallbackPlatform = '微信') {
  const headerLines = rows.slice(0, 35).map(r => r.join(' '));
  extractPrivacyFromHeaderLines(headerLines);
  const previewText = headerLines.join('\n');
  let platform = fallbackPlatform;
  if (previewText.includes('支付宝') || previewText.includes('交易分类')) platform = '支付宝';
  else if (previewText.includes('微信支付')) platform = '微信';

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 45); i++) {
    const joined = rows[i].join(',');
    if (joined.includes('交易时间') && (joined.includes('交易对方') || joined.includes('金额'))) { headerIdx = i; break; }
  }
  if (headerIdx === -1) {
    const headerSig = rows.slice(0, 5).map(r => r.join('|')).join('||');
    const savedSchema = (appState.customImportSchemas || []).find(sc => sc.signature && headerSig.includes(sc.signature));
    if (savedSchema) return parseRowsWithSchema(rows, savedSchema, savedSchema.platform || fallbackPlatform);
    return { error: 'UNKNOWN_HEADER', rawRows: rows, platformHint: fallbackPlatform };
  }

  const headers = rows[headerIdx].map(h => String(h || '').trim());
  const idxTime = headers.findIndex(h => h.includes('交易时间'));
  const idxMerchant = headers.findIndex(h => h.includes('交易对方'));
  const idxItem = headers.findIndex(h => h.includes('商品'));
  const idxInOut = headers.findIndex(h => h.includes('收/支') || h.includes('收支'));
  const idxAmount = headers.findIndex(h => h.includes('金额'));
  const idxStatus = headers.findIndex(h => h.includes('状态'));
  const idxAlipayCat = headers.findIndex(h => h.includes('交易分类'));
  const idxRawType = headers.findIndex(h => h.includes('交易类型') || h.includes('交易分类'));
  const idxOrderNo = headers.findIndex(h => h.includes('交易单号') || h.includes('交易订单号') || h.includes('流水号'));

  const parsedExpenses = [], parsedRefunds = [], parsedIncomes = [], parsedFiltered = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 4) continue;
    const dt = normalizeBillDateTime(cols[idxTime]);
    if (!dt) continue;
    const { datePart, timePart } = dt;

    const merchantRaw = (cols[idxMerchant] || '').trim();
    const itemRaw = idxItem >= 0 ? (cols[idxItem] || '').trim() : '';
    const cleanItem = itemRaw && itemRaw !== '/' && itemRaw !== '""' ? itemRaw : '';
    const rawCombined = cleanItem && !merchantRaw.includes(cleanItem)
      ? (merchantRaw ? `${merchantRaw} · ${cleanItem}` : cleanItem)
      : (merchantRaw || cleanItem || '未命名商户');
    const safeCleaned = cleanSafeTitleNoise(rawCombined) || rawCombined;
    const displayMerchant = applyMerchantAliases(rawCombined) || safeCleaned;

    const amtStr = (cols[idxAmount] || '0').replace(/[¥￥,\s]/g, '');
    const amount = Math.abs(parseFloat(amtStr));
    if (!amount || isNaN(amount)) continue;

    const inOut = idxInOut >= 0 ? (cols[idxInOut] || '') : '';
    const statusStr = idxStatus >= 0 ? (cols[idxStatus] || '') : '';
    const rawTypeStr = idxRawType >= 0 ? (cols[idxRawType] || '') : '';
    const alipayCat = idxAlipayCat >= 0 ? (cols[idxAlipayCat] || '').trim() : '';
    const externalOrderNo = idxOrderNo >= 0 ? String(cols[idxOrderNo] || '').trim() : '';
    const rawHash = computeSyncFingerprint(externalOrderNo ? `${platform}|ID|${externalOrderNo}` : `${platform}|${datePart}|${timePart}|${amount.toFixed(2)}|${rawCombined}`);

    if (statusStr.includes('交易关闭') || statusStr.includes('已取消')) continue;
    if (statusStr.includes('退款') || rawTypeStr.includes('退款') || rawCombined.includes('退款')) {
      parsedRefunds.push({ date: datePart, time: timePart, amount, merchant: merchantRaw || rawCombined, platform });
      continue;
    }

    const invalidReason = detectInvalidFlow(rawCombined, `${rawTypeStr} ${inOut}`, platform);
    if (invalidReason) {
      parsedFiltered.push({ id: 'imp_f_' + Date.now() + '_' + i, date: datePart, time: timePart, type: 'expense', amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawMerchant: rawCombined !== displayMerchant ? rawCombined : undefined, rawHash, category: '无效流水', platform, rawAlipayCat: alipayCat, status: 'filtered', filterReason: invalidReason });
      continue;
    }

    if (inOut.includes('收入')) {
      parsedIncomes.push({ id: 'imp_i_' + Date.now() + '_' + i, date: datePart, time: timePart, type: 'income', amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawHash, category: '收入', platform, rawAlipayCat: alipayCat, status: 'active' });
    } else {
      const matched = matchCategorySmart(rawCombined, alipayCat);
      parsedExpenses.push({ id: 'imp_e_' + Date.now() + '_' + i, date: datePart, time: timePart, type: 'expense', amount, originalAmount: amount, refundOffset: 0, merchant: displayMerchant, rawMerchant: rawCombined !== displayMerchant ? rawCombined : undefined, rawHash, category: matched.category, subTag: matched.subTag || '', catSource: matched.source, platform, rawAlipayCat: alipayCat, status: 'active' });
    }
  }

  for (const rf of parsedRefunds) {
    const key = rf.merchant.replace(/退款/g, '').trim().slice(0, 4);
    const match = parsedExpenses.find(ex => ex.amount >= rf.amount - 0.01 && (ex.merchant.includes(key) || (key && rf.merchant.includes(ex.merchant.slice(0, 4)))));
    if (match) {
      match.refundOffset = +(match.refundOffset + rf.amount).toFixed(2);
      match.amount = Math.max(0, +(match.amount - rf.amount).toFixed(2));
      if (!match.merchant.includes('已冲抵')) match.merchant += '（含退款冲抵）';
    }
  }

  return { allImported: [...parsedExpenses.filter(e => e.amount > 0), ...parsedIncomes, ...parsedFiltered] };
}

async function parseBankPdfToTransactions(uint8, password) {
  if (!window.pdfjsLib) throw new Error('PDF 解析组件尚未加载');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: uint8, password: password || undefined }).promise;
  const allLines = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const byY = [];
    for (const item of tc.items) {
      const str = String(item.str || '').trim();
      if (!str) continue;
      const x = item.transform[4], y = item.transform[5];
      let row = byY.find(r => Math.abs(r.y - y) < 4);
      if (!row) { row = { y, cells: [] }; byY.push(row); }
      row.cells.push({ x, str });
    }
    byY.sort((a, b) => b.y - a.y);
    for (const r of byY) {
      r.cells.sort((a, b) => a.x - b.x);
      allLines.push(r.cells.map(c => c.str).join(' '));
    }
  }
  if (allLines.length === 0) return { error: '该 PDF 可能是纯图片扫描件（无文字层），建议导出 Excel/CSV。' };
  extractPrivacyFromHeaderLines(allLines);

  const imported = [];
  for (let i = 0; i < allLines.length; i++) {
    const line = allLines[i];
    const dm = line.match(/(20\d{2})[-/.]?(\d{2})[-/.]?(\d{2})/);
    if (!dm) continue;
    const mm = Number(dm[2]), dd = Number(dm[3]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) continue;
    const datePart = `${dm[1]}-${dm[2]}-${dm[3]}`;
    const rest = line.slice(dm.index + dm[0].length).trim();
    const tm = rest.match(/\b(\d{1,2}:\d{2})(?::\d{2})?\b/);
    const timePart = tm ? tm[1].padStart(5, '0') : '';
    const amtTokens = [...rest.matchAll(/([+-]?\d{1,3}(?:,\d{3})*\.\d{2}|[+-]?\d+\.\d{2})/g)];
    if (amtTokens.length === 0) continue;
    const rawAmtStr = amtTokens[0][1].replace(/,/g, '');
    const amount = Math.abs(parseFloat(rawAmtStr));
    if (!amount || isNaN(amount)) continue;

    const isIncome = rawAmtStr.startsWith('+') || /(转入|工资|代发|利息|退款|收入|贷方)/.test(rest);
    const rawSummary = rest.replace(/([+-]?\d{1,3}(?:,\d{3})*\.\d{2}|[+-]?\d+\.\d{2})/g, ' ').replace(/\b(CNY|RMB|人民币)\b/gi, ' ').replace(/\s+/g, ' ').trim() || '银行卡交易';
    const scrubbedSummary = desensitizeMerchant(rawSummary);
    const rawHash = computeSyncFingerprint(`银行卡|${datePart}|${timePart}|${amount.toFixed(2)}|${rawSummary}`);
    const invalidReason = detectInvalidFlow(rawSummary, '', '银行卡');

    if (invalidReason) {
      imported.push({ id: 'pdf_f_' + Date.now() + '_' + i, date: datePart, time: timePart, type: isIncome ? 'income' : 'expense', amount, originalAmount: amount, refundOffset: 0, merchant: scrubbedSummary, rawHash, category: '无效流水', platform: '银行卡', status: 'filtered', filterReason: invalidReason });
    } else if (isIncome) {
      imported.push({ id: 'pdf_i_' + Date.now() + '_' + i, date: datePart, time: timePart, type: 'income', amount, originalAmount: amount, refundOffset: 0, merchant: scrubbedSummary, rawHash, category: '收入', catSource: '银行流水', platform: '银行卡', status: 'active' });
    } else {
      const m = matchCategorySmart(scrubbedSummary);
      imported.push({ id: 'pdf_e_' + Date.now() + '_' + i, date: datePart, time: timePart, type: 'expense', amount, originalAmount: amount, refundOffset: 0, merchant: scrubbedSummary, rawHash, category: m.category, subTag: m.subTag || '', catSource: m.source || '银行流水', platform: '银行卡', status: 'active' });
    }
  }
  if (imported.length === 0) return { error: '已读取 PDF 文字，但未识别到标准日期+金额流水行。' };
  return { allImported: imported };
}

// Strict Deduplication (Pre-rule rawHash + Deleted anti-resurrection + Exact Date & HH:MM & Amount)
function isSameDateTimeAndAmount(a, b) {
  if (!a.date || !b.date || a.date !== b.date) return false;
  if (!a.time || !b.time || a.time !== b.time) return false;
  return Math.abs(Number(a.amount) - Number(b.amount)) < 0.01;
}

function markDuplicateAgainstExisting(tx, existingList) {
  if (tx.status !== 'active') return false;
  if (tx.rawHash && Array.isArray(appState.deletedHashes) && appState.deletedHashes.includes(tx.rawHash)) {
    tx.status = 'filtered'; tx.category = '无效流水'; tx.filterReason = '已删除指纹拦截（防复活）';
    return true;
  }
  if (tx.rawHash && existingList.some(ex => ex.rawHash && ex.rawHash === tx.rawHash)) {
    tx.status = 'filtered'; tx.category = '无效流水'; tx.filterReason = '原始指纹去重';
    return true;
  }
  const exact = existingList.find(ex => ex.status !== 'deleted' && isSameDateTimeAndAmount(ex, tx) && ex.platform === tx.platform && ex.merchant === tx.merchant);
  if (exact) {
    tx.status = 'filtered'; tx.category = '无效流水'; tx.filterReason = '重复导入（同日同时分同额）';
    return true;
  }
  if (tx.type === 'expense' && tx.time) {
    const cross = existingList.find(ex => ex.status === 'active' && ex.type === 'expense' && ex.platform !== tx.platform && isSameDateTimeAndAmount(ex, tx));
    if (cross) {
      if (tx.platform === '银行卡') {
        tx.status = 'filtered'; tx.category = '无效流水'; tx.filterReason = `跨渠道重复（${tx.time} 与${cross.platform}重叠）`;
        return true;
      } else if (cross.platform === '银行卡') {
        cross.status = 'filtered'; cross.category = '无效流水'; cross.filterReason = `跨渠道重复（保留${tx.platform}明细）`;
      } else {
        tx.status = 'filtered'; tx.category = '无效流水'; tx.filterReason = `同日同时分同额重复（${tx.time}）`;
        return true;
      }
    }
  }
  return false;
}

function runRetroactiveCrossDedupe() {
  let count = 0;
  const actives = appState.transactions.filter(t => t.status === 'active');
  for (let i = 0; i < actives.length; i++) {
    const a = actives[i];
    if (a.status !== 'active') continue;
    const inv = detectInvalidFlow(a.merchant, a.rawAlipayCat || '', a.platform);
    if (inv) { a.status = 'filtered'; a.category = '无效流水'; a.filterReason = inv; count++; continue; }
    if (a.type === 'expense' && a.time) {
      const match = actives.find((b, j) => j !== i && b.status === 'active' && b.type === 'expense' && isSameDateTimeAndAmount(a, b));
      if (match) {
        if (a.platform === '银行卡' && match.platform !== '银行卡') {
          a.status = 'filtered'; a.category = '无效流水'; a.filterReason = `跨渠道重复（${a.time} 与${match.platform}重叠）`; count++;
        } else if (a.platform !== '银行卡' && match.platform === '银行卡') {
          match.status = 'filtered'; match.category = '无效流水'; match.filterReason = `跨渠道重复（保留${a.platform}明细）`; count++;
        } else if (i > actives.indexOf(match)) {
          a.status = 'filtered'; a.category = '无效流水'; a.filterReason = `同日同时分同额重复（${a.time}）`; count++;
        }
      }
    }
  }
  return count;
}

function softDeleteTransaction(txId) {
  const tx = appState.transactions.find(t => t.id === txId);
  if (!tx) return { ok: false, reason: '未找到记录' };
  if (tx.date && isMonthLocked(tx.date.slice(0, 7))) return { ok: false, reason: '该月已开启对账锁，请先解锁再删除' };
  tx.status = 'deleted';
  tx.deletedAt = new Date().toISOString();
  if (tx.rawHash) {
    if (!Array.isArray(appState.deletedHashes)) appState.deletedHashes = [];
    if (!appState.deletedHashes.includes(tx.rawHash)) appState.deletedHashes.push(tx.rawHash);
  }
  return { ok: true };
}

function rescanPendingTransactions() {
  let count = 0;
  appState.transactions.forEach(t => {
    if (t.status === 'active' && t.type === 'expense' && t.category === '待确认') {
      const inv = detectInvalidFlow(t.rawMerchant || t.merchant, t.rawAlipayCat || '', t.platform);
      if (inv) { t.status = 'filtered'; t.category = '无效流水'; t.filterReason = inv; count++; return; }
      const m = matchCategorySmart(t.rawMerchant || t.merchant, t.rawAlipayCat);
      if (m.category !== '待确认') {
        t.category = m.category;
        if (m.subTag) t.subTag = m.subTag;
        t.catSource = m.source;
        count++;
      }
    }
  });
  return count;
}

// Summaries
function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthCN(ym) {
  const [y, m] = ym.split('-');
  return `${y}年${parseInt(m, 10)}月`;
}

function getMonthSummary(ym) {
  const list = appState.transactions.filter(t => t.status !== 'deleted' && t.date && t.date.startsWith(ym));
  const active = list.filter(t => t.status === 'active');
  const filtered = list.filter(t => t.status === 'filtered');
  const expenses = active.filter(t => t.type === 'expense');
  const incomes = active.filter(t => t.type === 'income');
  const netExpense = +expenses.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2);
  const income = +incomes.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2);
  const refundCount = expenses.filter(t => Number(t.refundOffset || 0) > 0).length;
  const refundTotal = +expenses.reduce((s, t) => s + Number(t.refundOffset || 0), 0).toFixed(2);
  const pendingCount = expenses.filter(t => t.category === '待确认').length;
  const byCategory = {};
  CATEGORIES.forEach(c => { byCategory[c.id] = 0; });
  expenses.forEach(t => {
    const key = byCategory[t.category] !== undefined ? t.category : '待确认';
    byCategory[key] += Number(t.amount || 0);
  });
  return { list, active, filtered, expenses, incomes, netExpense, income, balance: +(income - netExpense).toFixed(2), refundCount, refundTotal, pendingCount, byCategory };
}

function getYearSummary(year) {
  const prefix = `${year}-`;
  const active = appState.transactions.filter(t => t.status === 'active' && t.date && t.date.startsWith(prefix));
  const expenses = active.filter(t => t.type === 'expense');
  const incomes = active.filter(t => t.type === 'income');
  const netExpense = +expenses.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2);
  const income = +incomes.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2);
  const byCategory = {};
  CATEGORIES.forEach(c => { byCategory[c.id] = 0; });
  expenses.forEach(t => {
    const k = byCategory[t.category] !== undefined ? t.category : '待确认';
    byCategory[k] += Number(t.amount || 0);
  });
  return {
    expenses, incomes, netExpense, income,
    balance: +(income - netExpense).toFixed(2),
    byCategory,
    activeMonths: new Set(expenses.map(t => t.date.slice(0, 7))).size,
    incomeMonths: new Set(incomes.map(t => t.date.slice(0, 7))).size,
    txCount: expenses.length
  };
}

// E-Commerce Order Matching (All active bills, 0 ~ +1 day tolerance)
function isOrderIdOrBlackbox(tx) {
  const m = String(tx.merchant || '');
  return tx.category === '待确认' || isGenericEcommerce(m) || /小红书订单|订单[:：\s]*[A-Za-z0-9_-]{6,}/.test(m);
}

function applyOrderItemsToLedger(orderItems) {
  const candidates = appState.transactions.filter(t => t.status === 'active' && t.type === 'expense');
  let matchedCount = 0, reclassifiedCount = 0;
  const dayDelta = (billDate, orderDate) => (!billDate || !orderDate) ? 999 : Math.round((new Date(billDate) - new Date(orderDate)) / 86400000);

  for (const item of orderItems) {
    const amt = Number(item.amount || 0);
    const title = cleanSafeTitleNoise(item.title || '');
    if (!amt || amt <= 0 || !title) continue;
    const itemDate = item.date || null;
    const sameAmt = candidates.filter(t => !t.__matchedNow && Math.abs(t.amount - amt) < 0.02);
    const target =
      sameAmt.find(t => isOrderIdOrBlackbox(t) && itemDate && dayDelta(t.date, itemDate) === 0) ||
      sameAmt.find(t => itemDate && dayDelta(t.date, itemDate) === 0) ||
      sameAmt.find(t => isOrderIdOrBlackbox(t) && itemDate && dayDelta(t.date, itemDate) === 1) ||
      sameAmt.find(t => itemDate && dayDelta(t.date, itemDate) === 1) ||
      sameAmt.find(t => itemDate && Math.abs(dayDelta(t.date, itemDate)) <= 1) ||
      sameAmt.find(t => isOrderIdOrBlackbox(t)) ||
      sameAmt[0];

    if (target) {
      target.__matchedNow = true;
      if (!target.rawMerchant) target.rawMerchant = target.merchant;
      target.merchant = title;
      if (item.category && VALID_CATS.includes(item.category)) {
        target.category = item.category;
        target.subTag = item.category === '兴趣' ? (INTEREST_SUBTAG_MAP[item.subTag] ? item.subTag : detectInterestSubTag(title)) : '';
        target.catSource = '订单对碰';
        reclassifiedCount++;
      } else {
        const re = matchCategorySmart(`${item.shop || ''} ${title}`, target.rawAlipayCat);
        if (re.category !== '待确认') {
          target.category = re.category;
          target.subTag = re.subTag || '';
          target.catSource = '订单对碰';
          reclassifiedCount++;
        }
      }
      matchedCount++;
    }
  }
  candidates.forEach(t => delete t.__matchedNow);
  return { matchedCount, reclassifiedCount };
}

// AI API Client (OpenAI-compatible + Gemini models/ prefix auto-strip)
function buildChatCompletionsUrl(baseUrl) {
  let url = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!url) return '';
  if (!url.endsWith('/chat/completions')) url += '/chat/completions';
  return url;
}

function getLiveAiConfig() {
  const urlEl = document.getElementById('aiBaseUrlInput');
  const keyEl = document.getElementById('aiApiKeyInput');
  const modEl = document.getElementById('aiModelInput');
  const baseUrl = (urlEl && urlEl.value.trim()) || (appState.aiConfig && appState.aiConfig.baseUrl) || '';
  const apiKey = (keyEl && keyEl.value.trim()) || (appState.aiConfig && appState.aiConfig.apiKey) || '';
  const rawModel = (modEl && modEl.value.trim()) || (appState.aiConfig && appState.aiConfig.model) || 'gemini-2.5-flash';
  return { baseUrl, apiKey, model: rawModel.replace(/^models\//i, '') };
}

async function callUserAiApi(systemPrompt, userPrompt) {
  const cfg = getLiveAiConfig();
  const endpoint = buildChatCompletionsUrl(cfg.baseUrl);
  if (!endpoint || !cfg.apiKey) throw new Error('请先填写 API 地址和 API Key');
  if (!endpoint.startsWith('https://')) throw new Error('API 地址必须以 https:// 开头');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey.trim()}` },
    body: JSON.stringify({ model: cfg.model, temperature: 0.1, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }] })
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`接口返回 ${res.status}：${errText.slice(0, 120)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('AI 未返回有效文本');
  return content;
}
