/**
 * JP 日文特訓. In-arcade quiz only.
 * Lv.1–3: Hiragana / Katakana / Mixed ↔ romaji.
 * Lv.4–5: N5 & Travel vocab; choices are Japanese or Chinese only (never romaji).
 * 基本教學 speaks tapped kana (ja-JP). Quizzes do not auto-speak.
 * 「聽正解」 speaks on tap. isMuted() blocks TTS. Never calls playBgm.
 */
import { isMuted, playSfx, stopBgm } from "./audioEngine.js";
import { showToast } from "./toast.js";

export const WRONG_KEY = "my-helper.arcade.jp-wrong.v1";
export const STATS_KEY = "my-helper.arcade.jp-stats.v1";
const ROUND = 10;
const LATIN = /[A-Za-z]/;
const ADVANCE_MS = 750;

/** 46 Hiragana seion. */
const SEION = [
  ["あ", "a"], ["い", "i"], ["う", "u"], ["え", "e"], ["お", "o"],
  ["か", "ka"], ["き", "ki"], ["く", "ku"], ["け", "ke"], ["こ", "ko"],
  ["さ", "sa"], ["し", "shi"], ["す", "su"], ["せ", "se"], ["そ", "so"],
  ["た", "ta"], ["ち", "chi"], ["つ", "tsu"], ["て", "te"], ["と", "to"],
  ["な", "na"], ["に", "ni"], ["ぬ", "nu"], ["ね", "ne"], ["の", "no"],
  ["は", "ha"], ["ひ", "hi"], ["ふ", "fu"], ["へ", "he"], ["ほ", "ho"],
  ["ま", "ma"], ["み", "mi"], ["む", "mu"], ["め", "me"], ["も", "mo"],
  ["や", "ya"], ["ゆ", "yu"], ["よ", "yo"],
  ["ら", "ra"], ["り", "ri"], ["る", "ru"], ["れ", "re"], ["ろ", "ro"],
  ["わ", "wa"], ["を", "wo"], ["ん", "n"],
];

/** 25 Hiragana dakuten + handakuten. */
const DAKUON = [
  ["が", "ga"], ["ぎ", "gi"], ["ぐ", "gu"], ["げ", "ge"], ["ご", "go"],
  ["ざ", "za"], ["じ", "ji"], ["ず", "zu"], ["ぜ", "ze"], ["ぞ", "zo"],
  ["だ", "da"], ["ぢ", "di"], ["づ", "du"], ["で", "de"], ["ど", "do"],
  ["ば", "ba"], ["び", "bi"], ["ぶ", "bu"], ["べ", "be"], ["ぼ", "bo"],
  ["ぱ", "pa"], ["ぴ", "pi"], ["ぷ", "pu"], ["ぺ", "pe"], ["ぽ", "po"],
];

/** 33 Hiragana youon. */
const YOUON = [
  ["きゃ", "kya"], ["きゅ", "kyu"], ["きょ", "kyo"],
  ["しゃ", "sha"], ["しゅ", "shu"], ["しょ", "sho"],
  ["ちゃ", "cha"], ["ちゅ", "chu"], ["ちょ", "cho"],
  ["にゃ", "nya"], ["にゅ", "nyu"], ["にょ", "nyo"],
  ["ひゃ", "hya"], ["ひゅ", "hyu"], ["ひょ", "hyo"],
  ["みゃ", "mya"], ["みゅ", "myu"], ["みょ", "myo"],
  ["りゃ", "rya"], ["りゅ", "ryu"], ["りょ", "ryo"],
  ["ぎゃ", "gya"], ["ぎゅ", "gyu"], ["ぎょ", "gyo"],
  ["じゃ", "ja"], ["じゅ", "ju"], ["じょ", "jo"],
  ["びゃ", "bya"], ["びゅ", "byu"], ["びょ", "byo"],
  ["ぴゃ", "pya"], ["ぴゅ", "pyu"], ["ぴょ", "pyo"],
];

function hiraToKata(str) {
  return String(str).replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60)
  );
}

const KATA_SEION = SEION.map(([k, r]) => [hiraToKata(k), r]);
const KATA_DAKUON = DAKUON.map(([k, r]) => [hiraToKata(k), r]);
const KATA_YOUON = YOUON.map(([k, r]) => [hiraToKata(k), r]);

/** N5 words: [japanese with furigana, Chinese gloss, romaji]. */
const VOCAB = [
  ["水（みず）", "食水", "mizu"], ["火（ひ）", "火焰", "hi"], ["人（ひと）", "人", "hito"],
  ["今日（きょう）", "今天", "kyou"], ["明日（あした）", "明天", "ashita"], ["昨日（きのう）", "昨天", "kinou"],
  ["今（いま）", "而家", "ima"], ["時間（じかん）", "時間", "jikan"], ["私（わたし）", "我", "watashi"],
  ["学生（がくせい）", "學生", "gakusei"], ["先生（せんせい）", "老師", "sensei"], ["学校（がっこう）", "學校", "gakkou"],
  ["友達（ともだち）", "朋友", "tomodachi"], ["家族（かぞく）", "家人", "kazoku"], ["父（ちち）", "爸爸", "chichi"],
  ["母（はは）", "媽媽", "haha"], ["食べる（たべる）", "食", "taberu"], ["飲む（のむ）", "飲", "nomu"],
  ["見る（みる）", "睇", "miru"], ["聞く（きく）", "聽", "kiku"], ["行く（いく）", "去", "iku"],
  ["来る（くる）", "嚟", "kuru"], ["帰る（かえる）", "返屋企", "kaeru"], ["買う（かう）", "買嘢", "kau"],
  ["読む（よむ）", "睇書", "yomu"], ["書く（かく）", "寫字", "kaku"], ["話す（はなす）", "講嘢", "hanasu"],
  ["大きい（おおきい）", "大", "ookii"], ["小さい（ちいさい）", "細", "chiisai"], ["新しい（あたらしい）", "新", "atarashii"],
  ["古い（ふるい）", "舊", "furui"], ["高い（たかい）", "貴", "takai"], ["安い（やすい）", "平", "yasui"],
  ["電車（でんしゃ）", "火車", "densha"], ["車（くるま）", "汽車", "kuruma"], ["駅（えき）", "車站", "eki"],
  ["本（ほん）", "書", "hon"], ["名前（なまえ）", "名字", "namae"], ["猫（ねこ）", "貓", "neko"], ["犬（いぬ）", "狗", "inu"],
  ["朝（あさ）", "朝早", "asa"], ["夜（よる）", "夜晚", "yoru"], ["午前（ごぜん）", "上晝", "gozen"],
  ["午後（ごご）", "下晝", "gogo"], ["毎日（まいにち）", "每日", "mainichi"], ["今週（こんしゅう）", "今個星期", "konshuu"],
  ["来週（らいしゅう）", "下星期", "raishuu"], ["山（やま）", "山", "yama"], ["川（かわ）", "河", "kawa"],
  ["海（うみ）", "海", "umi"], ["空（そら）", "天空", "sora"], ["雨（あめ）", "落雨", "ame"],
  ["雪（ゆき）", "落雪", "yuki"], ["花（はな）", "花朵", "hana"], ["木（き）", "樹", "ki"],
  ["魚（さかな）", "鮮魚", "sakana"], ["鳥（とり）", "雀", "tori"], ["目（め）", "眼", "me"],
  ["耳（みみ）", "耳仔", "mimi"], ["口（くち）", "嘴巴", "kuchi"], ["手（て）", "隻手", "te"],
  ["足（あし）", "腳", "ashi"], ["ご飯（ごはん）", "白飯", "gohan"], ["お茶（おちゃ）", "茶", "ocha"],
  ["牛乳（ぎゅうにゅう）", "牛奶", "gyuunyuu"], ["卵（たまご）", "蛋", "tamago"], ["肉（にく）", "肉餸", "niku"],
  ["野菜（やさい）", "蔬菜", "yasai"], ["果物（くだもの）", "生果", "kudamono"], ["家（いえ）", "一間屋", "ie"],
  ["部屋（へや）", "房間", "heya"], ["窓（まど）", "窗", "mado"], ["椅子（いす）", "椅", "isu"],
  ["机（つくえ）", "書桌", "tsukue"], ["電話（でんわ）", "話機", "denwa"], ["映画（えいが）", "電影", "eiga"],
  ["音楽（おんがく）", "音樂", "ongaku"], ["写真（しゃしん）", "相片", "shashin"], ["医者（いしゃ）", "醫生", "isha"],
  ["病院（びょういん）", "醫院", "byouin"], ["会社（かいしゃ）", "公司", "kaisha"], ["仕事（しごと）", "工作", "shigoto"],
  ["銀行（ぎんこう）", "銀行", "ginkou"], ["図書館（としょかん）", "圖書館", "toshokan"], ["上（うえ）", "上面", "ue"],
  ["下（した）", "下面", "shita"], ["左（ひだり）", "左邊", "hidari"], ["右（みぎ）", "右邊", "migi"],
  ["前（まえ）", "前面", "mae"], ["後ろ（うしろ）", "後面", "ushiro"], ["中（なか）", "中間", "naka"],
  ["外（そと）", "外面", "soto"], ["近い（ちかい）", "近", "chikai"], ["遠い（とおい）", "遠", "tooi"],
  ["暑い（あつい）", "天氣熱", "atsui"], ["寒い（さむい）", "凍", "samui"], ["難しい（むずかしい）", "難", "muzukashii"],
  ["好き（すき）", "鍾意", "suki"], ["嫌い（きらい）", "唔鍾意", "kirai"], ["少し（すこし）", "少少", "sukoshi"],
];

/** Practical travel vocabulary (Katakana & daily travel terms). */
const TRAVEL_VOCAB = [
  ["ラーメン", "拉麵", "raamen"],
  ["コーヒー", "咖啡", "koohii"],
  ["タクシー", "的士", "takushii"],
  ["トイレ", "洗手間", "toire"],
  ["コンビニ", "便利店", "konbini"],
  ["ホテル", "酒店", "hoteru"],
  ["チケット", "車票／門票", "chiketto"],
  ["メニュー", "餐牌", "menyuu"],
  ["クレジットカード", "信用卡", "kurejitto kaado"],
  ["レシート", "收據", "reshiito"],
  ["免税（めんぜい）", "免稅", "menzei"],
  ["会計（かいけい）", "埋單／結帳", "kaikei"],
  ["おすすめ", "推介／招牌", "osusume"],
  ["領収書（りょうしゅうしょ）", "正式單據", "ryoushuusho"],
  ["出口（でぐち）", "出口", "deguchi"],
  ["入口（いりぐち）", "入口", "iriguchi"],
  ["乗り換え（のりかえ）", "轉車", "norikae"],
  ["空港（くうこう）", "機場", "kuukou"],
  ["予約（よやく）", "預約", "yoyaku"],
  ["両替（りょうがえ）", "兌換外幣", "ryougae"],
  ["割引（わりびき）", "折扣", "waribiki"],
  ["いくら", "幾多錢", "ikura"],
  ["大丈夫（だいじょうぶ）", "唔緊要／冇問題", "daijoubu"],
  ["すみません", "唔該／對唔住", "sumimasen"],
  ["ありがとう", "多謝", "arigatou"],
  ["お願いします（おねがいします）", "唔該幫手／要呢個", "onegaishimasu"],
  ["持ち帰り（もちかえり）", "外賣", "mochikaeri"],
  ["店内（てんない）", "堂食", "tennai"],
  ["税込（ぜいこみ）", "連稅價", "zeikomi"],
  ["税抜（ぜいぬき）", "未連稅", "zeinuki"],
  ["営業時間（えいぎょうじかん）", "營業時間", "eigyou jikan"],
  ["満席（まんせき）", "滿座", "manseki"],
  ["禁煙（きんえん）", "禁煙", "kinen"],
  ["荷物（にもつ）", "行李", "nimotsu"],
  ["切符（きっぷ）", "車飛", "kippu"],
  ["地図（ちず）", "地圖", "chizu"],
];

/** Numbers, clock times, and days of the week. */
export const NUM_TIME_VOCAB = [
  ["一（いち）", "一", "ichi"],
  ["二（に）", "二", "ni"],
  ["三（さん）", "三", "san"],
  ["四（よん）", "四", "yon"],
  ["五（ご）", "五", "go"],
  ["六（ろく）", "六", "roku"],
  ["七（なな）", "七", "nana"],
  ["八（はち）", "八", "hachi"],
  ["九（きゅう）", "九", "kyuu"],
  ["十（じゅう）", "十", "juu"],
  ["百（ひゃく）", "一百", "hyaku"],
  ["千（せん）", "一千", "sen"],
  ["万（まん）", "一萬", "man"],
  ["一時（いちじ）", "一點鐘", "ichiji"],
  ["四時（よじ）", "四點鐘", "yoji"],
  ["七時（しちじ）", "七點鐘", "shichiji"],
  ["九時（くじ）", "九點鐘", "kuji"],
  ["半（はん）", "半（三十份）", "han"],
  ["五分（ごふん）", "五分鐘", "gofun"],
  ["十分（じゅっぷん）", "十分鐘", "juppun"],
  ["月曜日（げつようび）", "星期一", "getsuyoubi"],
  ["火曜日（かようび）", "星期二", "kayoubi"],
  ["水曜日（すいようび）", "星期三", "suiyoubi"],
  ["木曜日（もくようび）", "星期四", "mokuyoubi"],
  ["金曜日（きんようび）", "星期五", "kinyoubi"],
  ["土曜日（どようび）", "星期六", "doyoubi"],
  ["日曜日（にちようび）", "星期日", "nichiyoubi"],
  ["先週（せんしゅう）", "上星期", "senshuu"],
  ["今月（こんげつ）", "今個月", "kongetsu"],
  ["来月（らいげつ）", "下個月", "raigetsu"],
  ["今年（ことし）", "今年", "kotoshi"],
  ["来年（らいねん）", "下年", "rainen"],
  ["去年（きょねん）", "上年", "kyonen"],
  ["夕方（ゆうがた）", "黃昏", "yuugata"],
];

/** JLPT N4 common verbs, adjectives, and daily nouns. */
export const N4_VOCAB = [
  ["決める（きめる）", "決定", "kimeru"],
  ["調べる（しらべる）", "查察／搜尋", "shiraberu"],
  ["準備する（じゅんびする）", "準備", "junbi suru"],
  ["忘れる（わすれる）", "唔記得", "wasureru"],
  ["思い出す（おもいだす）", "諗返起", "omoidasu"],
  ["届く（とどく）", "送達／收到", "todoku"],
  ["間に合う（まにあう）", "趕得切", "maniau"],
  ["手伝う（てつだう）", "幫手", "tetsudau"],
  ["説明する（せつめいする）", "解釋", "setsumei suru"],
  ["相談する（そうだんする）", "商量", "soudan suru"],
  ["利用する（りようする）", "使用／乘搭", "riyou suru"],
  ["確認する（かくにんする）", "確認", "kakunin suru"],
  ["約束（やくそく）", "約定", "yakusoku"],
  ["経験（けいけん）", "經驗", "keiken"],
  ["習慣（しゅうかん）", "習慣", "shuukan"],
  ["意味（いみ）", "意思", "imi"],
  ["理由（りゆう）", "理由", "riyuu"],
  ["方法（ほうほう）", "方法", "houhou"],
  ["便利（べんり）", "方便", "benri"],
  ["安全（あんぜん）", "安全", "anzen"],
  ["危険（きけん）", "危險", "kiken"],
  ["丁寧（ていねい）", "有禮／細心", "teinei"],
  ["特別（とくべつ）", "特別", "tokubetsu"],
  ["必要（ひつよう）", "需要／必要", "hitsuyou"],
  ["自由（じゆう）", "自由", "jiyuu"],
  ["簡単（かんたん）", "簡單", "kantan"],
  ["複雑（ふくざつ）", "複雜", "fukuzatsu"],
  ["最近（さいきん）", "最近", "saikin"],
  ["必ず（かならず）", "一定", "kanarazu"],
  ["たぶん", "大概／可能", "tabun"],
  ["もちろん", "當然", "mochiron"],
  ["ほとんど", "幾乎／大多數", "hotondo"],
  ["もし", "如果", "moshi"],
  ["変える（かえる）", "改變", "kaeru"],
  ["続ける（つづける）", "繼續", "tsuzukeru"],
  ["見つける（みつける）", "搵到", "mitsukeru"],
  ["送る（おくる）", "寄出／送行", "okuru"],
  ["迎える（むかえる）", "迎接", "mukaeru"],
  ["込む（こむ）", "擠迫", "komu"],
  ["故障（こしょう）", "壞機／故障", "koshou"],
];

/** Basic particle fill-in-the-blank deck (zero romaji in choices). */
export const PARTICLE_QUIZ = [
  ["私（わたし）＿＿ 学生（がくせい）です。", "は", ["は", "を", "に", "で"], "提示主題用「は」", "わたしはがくせいです"],
  ["毎日（まいにち） 電車（でんしゃ）＿＿ 行（い）きます。", "で", ["で", "を", "が", "は"], "交通工具方法用「で」", "まいにちでんしゃでいきます"],
  ["駅（えき）＿＿ 友達（ともだち）に 会（あ）いました。", "で", ["で", "を", "へ", "が"], "動作發生嘅地點用「で」", "えきでともだちにあいました"],
  ["朝（あさ） パン＿＿ 食べます（たべます）。", "を", ["を", "に", "で", "は"], "直接賓語動作對象用「を」", "あさパンをたべます"],
  ["七時（しちじ）＿＿ 起（お）きます。", "に", ["に", "で", "を", "が"], "具體時間點用「に」", "しちじにおきます"],
  ["日本（にほん）＿＿ 行（い）きたいです。", "へ", ["へ", "を", "で", "の"], "移動方向／目的地用「へ」或「に」", "にほんへいきたいです"],
  ["コーヒー＿＿ 紅茶（こうちゃ）、どちらがいいですか。", "と", ["と", "を", "に", "で"], "並列連接名詞（「和」）用「と」", "コーヒーとこうちゃ、どちらがいいですか"],
  ["これ＿＿ 私（わたし）＿＿ 本（ほん）です。", "の", ["の", "を", "に", "で"], "所屬關係（「的」）用「の」", "これはわたしのほんです"],
  ["猫（ねこ）＿＿ います。", "が", ["が", "を", "で", "へ"], "存在句「〜がいます／あります」用「が」", "ねこがいます"],
  ["九時（くじ）＿＿ 五時（ごじ）まで 働きます（はたらきます）。", "から", ["から", "まで", "を", "で"], "起點（「從…」）用「から」", "くじからごじまではたらきます"],
  ["家（いえ）から 駅（えき）＿＿ 歩（ある）きます。", "まで", ["まで", "から", "を", "の"], "終點（「到…」）用「まで」", "いえからえきまであるきます"],
  ["日本語（にほんご）＿＿ 上手（じょうず）ですね。", "が", ["が", "を", "に", "で"], "「上手・好き・わかる」對象多用「が」", "にほんごがじょうずですね"],
  ["図書館（としょかん）＿＿ 本（ほん）を 借（か）ります。", "で", ["で", "へ", "を", "が"], "做動作嘅場所用「で」", "としょかんでほんをかります"],
  ["昨日（きのう） 映画（えいが）＿＿ 見（み）ました。", "を", ["を", "が", "に", "へ"], "睇戲動詞受詞用「を」", "きのうえいがをみました"],
  ["来年（らいねん） 東京（とうきょう）＿＿ 住（す）みます。", "に", ["に", "を", "で", "と"], "居住地點「住む」前用「に」", "らいねんとうきょうにすみます"],
  ["家族（かぞく）＿＿ 旅行（りょこう）しました。", "と", ["と", "を", "が", "の"], "一齊去做嘅同伴用「と」", "かぞくとりょこうしました"],
  ["机（つくえ）の 上（うえ）＿＿ 鍵（かぎ）が あります。", "に", ["に", "を", "で", "と"], "物品所在位置用「に」", "つくえのうえにかぎがあります"],
  ["銀行（ぎんこう）＿＿ お金（かね）を 下（お）ろします。", "で", ["で", "へ", "を", "と"], "提款行為地點用「で」", "ぎんこうでおかねをおろします"],
  ["水（みず）＿＿ 飲（の）みたいです。", "が", ["が", "に", "で", "へ"], "「〜たい」表達想飲嘅對象常用「が」或「を」", "みずがのみたいです"],
  ["傘（かさ）＿＿ 忘（わす）れました。", "を", ["を", "に", "が", "で"], "忘記某物品用「を忘れる」", "かさをわすれました"],
  ["日曜日（にちようび） どこ＿＿ 行（い）きませんでした。", "にも", ["にも", "を", "で", "の"], "疑問詞配否定「哪裡都沒去」用「にも」", "にちようびどこにもいきませんでした"],
  ["日本語（にほんご）＿＿ 書（か）いて ください。", "で", ["で", "を", "に", "が"], "用某種語言工具寫用「で」", "にほんごでかいてください"],
  ["駅（えき）＿＿ 前（まえ）に コンビニが あります。", "の", ["の", "に", "を", "で"], "名詞修飾位置名詞（「站的前面」）用「の」", "えきのまえにコンビニがあります"],
  ["バス＿＿ 降（お）ります。", "を", ["を", "に", "で", "へ"], "離開交通工具（落車）用「を降りる」", "バスをおります"],
];

/** JLPT N3 high-frequency vocabulary. */
export const N3_VOCAB = [
  ["影響（えいきょう）", "影響", "eikyou"],
  ["解決（かいけつ）", "解決", "kaiketsu"],
  ["関係（かんけい）", "關係", "kankei"],
  ["気分（きぶん）", "心情／身體感覺", "kibun"],
  ["機会（きかい）", "機會", "kikai"],
  ["期待（きたい）", "期待", "kitai"],
  ["協力（きょうりょく）", "合作／協助", "kyouryoku"],
  ["結果（けっか）", "結果", "kekka"],
  ["現実（げんじつ）", "現實", "genjitsu"],
  ["効果（こうか）", "效果", "kouka"],
  ["想像（そうぞう）", "想像", "souzou"],
  ["態度（たいど）", "態度", "taido"],
  ["注意（ちゅうい）", "注意／小心", "chuui"],
  ["調子（ちょうし）", "狀態／節奏", "choushi"],
  ["都合（つごう）", "方便與否／日程安排", "tsugou"],
  ["努力（どりょく）", "努力", "doryoku"],
  ["比較（ひかく）", "比較", "hikaku"],
  ["表現（ひょうげん）", "表達／表現", "hyougen"],
  ["不満（ふまん）", "不滿", "fuman"],
  ["目的（もくてき）", "目的", "mokuteki"],
  ["余裕（よゆう）", "餘裕／充裕", "yoyuu"],
  ["連絡（れんらく）", "聯絡", "renraku"],
  ["話題（わだい）", "話題", "wadai"],
  ["あきらめる", "放棄", "akirameru"],
  ["比べる（くらべる）", "比較", "kuraberu"],
  ["信じる（しんじる）", "相信", "shinjiru"],
  ["増える（ふえる）", "增加", "fueru"],
  ["減る（へる）", "減少", "heru"],
  ["迷う（まよう）", "迷路／猶豫", "mayou"],
  ["許す（ゆるす）", "原諒／允許", "yurusu"],
  ["分ける（わける）", "分開／分配", "wakeru"],
  ["確か（たしか）", "確實／大概記得", "tashika"],
  ["突然（とつぜん）", "突然", "totsuzen"],
  ["ずっと", "一直／遠遠（更）", "zutto"],
  ["せっかく", "難得／特登", "sekkaku"],
  ["やはり", "果然／始終都係", "yahari"],
];

const KANA_POOLS = [SEION, DAKUON, YOUON, KATA_SEION, KATA_DAKUON, KATA_YOUON];
const ALL_VOCAB = [...VOCAB, ...TRAVEL_VOCAB, ...NUM_TIME_VOCAB, ...N4_VOCAB, ...N3_VOCAB];

function buildRows(seionPool) {
  return [
    ["あ行 / ア行", seionPool.slice(0, 5)],
    ["か行 / カ行", seionPool.slice(5, 10)],
    ["さ行 / サ行", seionPool.slice(10, 15)],
    ["た行 / タ行", seionPool.slice(15, 20)],
    ["な行 / ナ行", seionPool.slice(20, 25)],
    ["は行 / ハ行", seionPool.slice(25, 30)],
    ["ま行 / マ行", seionPool.slice(30, 35)],
    ["や行 / ヤ行", seionPool.slice(35, 38)],
    ["ら行 / ラ行", seionPool.slice(38, 43)],
    ["わ行 / ワ行", seionPool.slice(43, 46)],
  ];
}

function buildDakuRows(dakuPool) {
  return [
    ["が行 / ガ行", dakuPool.slice(0, 5)],
    ["ざ行 / ザ行", dakuPool.slice(5, 10)],
    ["だ行 / ダ行", dakuPool.slice(10, 15)],
    ["ば行 / バ行", dakuPool.slice(15, 20)],
    ["ぱ行 / パ行（半濁音）", dakuPool.slice(20, 25)],
  ];
}

function buildYouonRows(youonPool) {
  const labels = ["き", "し", "ち", "に", "ひ", "み", "り", "ぎ", "じ", "び", "ぴ"];
  return labels.map((lbl, i) => [`${lbl}ゃ・ゅ・ょ`, youonPool.slice(i * 3, i * 3 + 3)]);
}

const SCRIPT_MODES = [
  { id: "hira", label: "平假名" },
  { id: "kata", label: "片假名" },
  { id: "mix", label: "平片混合" },
];

const VOCAB_MODES = [
  { id: "std", label: "標準" },
  { id: "kana", label: "純假名" },
  { id: "reading", label: "漢字考讀音" },
];

const QUIZ_MODES = [
  { id: "text", label: "文字出題" },
  { id: "listen", label: "🔊 聽力測驗" },
];

const LEVELS = [
  { id: 1, title: "Lv.1 清音", mode: "kana", hira: SEION, kata: KATA_SEION },
  { id: 2, title: "Lv.2 濁音・半濁音", mode: "kana", hira: DAKUON, kata: KATA_DAKUON },
  { id: 3, title: "Lv.3 拗音", mode: "kana", hira: YOUON, kata: KATA_YOUON },
  { id: 4, title: "Lv.4 N5 詞彙", mode: "vocab", pool: VOCAB },
  { id: 5, title: "Lv.5 旅遊實用詞", mode: "vocab", pool: TRAVEL_VOCAB },
  { id: 6, title: "Lv.6 數字・時間・星期", mode: "vocab", pool: NUM_TIME_VOCAB },
  { id: 7, title: "Lv.7 N4 常用詞", mode: "vocab", pool: N4_VOCAB },
  { id: 8, title: "Lv.8 基礎助詞填詞", mode: "particle", pool: PARTICLE_QUIZ },
  { id: 9, title: "Lv.9 N3 核心詞彙", mode: "vocab", pool: N3_VOCAB },
];

function todayKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yesterdayKey(now = new Date()) {
  const prev = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return todayKey(prev);
}

export function loadJpStats(now = new Date()) {
  const today = todayKey(now);
  const yest = yesterdayKey(now);
  const empty = { lastDate: "", todayCount: 0, streakDays: 0, totalAnswered: 0, bestByLevel: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    const lastDate = typeof parsed.lastDate === "string" ? parsed.lastDate : "";
    const todayCount = lastDate === today ? Math.max(0, Number(parsed.todayCount) || 0) : 0;
    const streakDays =
      lastDate === today || lastDate === yest ? Math.max(0, Number(parsed.streakDays) || 0) : 0;
    const bestByLevel =
      parsed.bestByLevel && typeof parsed.bestByLevel === "object" && !Array.isArray(parsed.bestByLevel)
        ? { ...parsed.bestByLevel }
        : {};
    return {
      lastDate,
      todayCount,
      streakDays,
      totalAnswered: Math.max(0, Number(parsed.totalAnswered) || 0),
      bestByLevel,
    };
  } catch {
    return empty;
  }
}

export function recordJpRound({ levelKey, correct, total }, now = new Date()) {
  const stats = loadJpStats(now);
  const today = todayKey(now);
  const yest = yesterdayKey(now);
  let streakDays = stats.streakDays;
  if (stats.lastDate !== today) {
    streakDays = stats.lastDate === yest ? streakDays + 1 : 1;
  }
  const prevBest = Number(stats.bestByLevel[levelKey] || 0);
  const isNewBest = levelKey && total > 0 && correct > prevBest;
  const bestByLevel = { ...stats.bestByLevel };
  if (levelKey && correct > prevBest) bestByLevel[levelKey] = correct;
  const next = {
    lastDate: today,
    todayCount: stats.todayCount + Math.max(0, Number(total) || 0),
    streakDays,
    totalAnswered: stats.totalAnswered + Math.max(0, Number(total) || 0),
    bestByLevel,
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  return { stats: next, isNewBest };
}

export function getJpSummary(now = new Date()) {
  const stats = loadJpStats(now);
  const book = loadBook();
  return {
    todayCount: stats.todayCount,
    streakDays: stats.streakDays,
    wrongCount: book.length,
    totalAnswered: stats.totalAnswered,
  };
}

let speakGen = 0;

function hush() {
  speakGen += 1;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no speech engine */
  }
}

/** Tap-only ja-JP speech. Mute wins over any in-flight utterance. */
function speakJa(text) {
  if (isMuted()) return "muted";
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance !== "function") return "unsupported";
  if (!text) return "empty";
  const gen = ++speakGen;
  try {
    synth.cancel();
  } catch {
    return "unsupported";
  }
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ja-JP";
  utter.rate = 0.92;
  if (gen !== speakGen || isMuted()) return "muted";
  try {
    synth.speak(utter);
    return "ok";
  } catch {
    return "unsupported";
  }
}

function furigana(jp) {
  const match = String(jp).match(/（([^）]+)）/);
  return match ? match[1] : jp;
}

function stripFurigana(jp) {
  return String(jp).replace(/（[^）]+）/g, "").trim();
}

function hasFurigana(jp) {
  return /（[^）]+）/.test(String(jp));
}

function shuffle(list) {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function loadBook() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WRONG_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => row && typeof row.kana === "string" && typeof row.romaji === "string");
  } catch {
    return [];
  }
}

function saveBook(book) {
  try {
    localStorage.setItem(WRONG_KEY, JSON.stringify(book.slice(0, 200)));
  } catch {
    /* the round still finishes */
  }
}

function rememberWrong(kana, gloss) {
  const book = loadBook();
  const found = book.find((row) => row.kana === kana);
  if (found) found.misses = Number(found.misses || 0) + 1;
  else book.push({ kana, romaji: gloss, misses: 1 });
  saveBook(book);
}

function forgetWrong(kana) {
  saveBook(loadBook().filter((row) => row.kana !== kana));
}

function questionFromKana(pool, [kana, romaji], forceAskKana = null) {
  const askKana = typeof forceAskKana === "boolean" ? forceAskKana : Math.random() < 0.5;
  const distractors = shuffle(pool.filter(([k, r]) => k !== kana && r !== romaji)).slice(0, 3);
  const choices = shuffle([[kana, romaji], ...distractors]).map(([k, r]) => (askKana ? r : k));
  return {
    kana,
    romaji,
    reading: "",
    speak: kana,
    prompt: askKana ? kana : romaji,
    answer: askKana ? romaji : kana,
    choices,
    vocab: false,
  };
}

function questionFromVocab(pool, [jp, zh, reading], vocabMode = "std", forceAskJp = null) {
  if (vocabMode === "reading" && hasFurigana(jp)) {
    const kanjiOnly = stripFurigana(jp);
    const readKana = furigana(jp);
    const readPool = pool.filter(([word]) => word !== jp && hasFurigana(word) && furigana(word) !== readKana);
    const fallbackPool = ALL_VOCAB.filter(([word]) => word !== jp && hasFurigana(word) && furigana(word) !== readKana);
    const source = readPool.length >= 3 ? readPool : fallbackPool;
    const distractors = shuffle(source).slice(0, 3).map(([word]) => furigana(word));
    const choices = shuffle([readKana, ...distractors]);
    return {
      kana: jp,
      romaji: zh,
      reading: `${zh} · ${reading}`,
      speak: readKana,
      prompt: kanjiOnly,
      answer: readKana,
      choices,
      vocab: true,
    };
  }

  const displayJp = vocabMode === "kana" ? furigana(jp) : jp;
  const askJp = typeof forceAskJp === "boolean" ? forceAskJp : Math.random() < 0.5;
  const distractors = shuffle(pool.filter(([word, gloss]) => word !== jp && gloss !== zh)).slice(0, 3);
  const choices = shuffle([[displayJp, zh], ...distractors.map(([w, g]) => [vocabMode === "kana" ? furigana(w) : w, g])]).map(
    ([word, gloss]) => (askJp ? gloss : word)
  );
  return {
    kana: jp,
    romaji: zh,
    reading: `${jp} · ${reading}`,
    speak: furigana(jp),
    prompt: askJp ? displayJp : zh,
    answer: askJp ? zh : displayJp,
    choices,
    vocab: true,
  };
}

function questionFromParticle([sentence, answer, choices4, explainTc, fullSpeak], listen = false) {
  return {
    kana: sentence,
    romaji: `${answer} · ${explainTc}`,
    reading: `${fullSpeak} · ${explainTc}`,
    speak: fullSpeak,
    prompt: sentence,
    answer,
    choices: shuffle(choices4),
    vocab: true,
    particle: true,
    listen,
  };
}

function questionFromBook(row) {
  for (const pool of KANA_POOLS) {
    const hit = pool.find(([kana]) => kana === row.kana);
    if (hit) return questionFromKana(pool, hit);
  }
  const hit = ALL_VOCAB.find(([jp]) => jp === row.kana);
  if (hit) return questionFromVocab(ALL_VOCAB, hit, "std");
  const pHit = PARTICLE_QUIZ.find(([sentence]) => sentence === row.kana);
  if (pHit) return questionFromParticle(pHit, false);
  return null;
}

export function makeKanaRound(pool, count = ROUND) {
  return shuffle(pool).slice(0, count).map((pair) => questionFromKana(pool, pair));
}

export function makeVocabRound(pool = VOCAB, vocabMode = "std", count = ROUND) {
  const eligible = vocabMode === "reading" ? pool.filter(([jp]) => hasFurigana(jp)) : pool;
  const usePool = eligible.length >= 4 ? eligible : pool;
  return shuffle(usePool).slice(0, count).map((row) => questionFromVocab(usePool, row, vocabMode));
}

export function makeListenRound(pool, isVocab = false, count = ROUND) {
  if (isVocab) {
    return shuffle(pool).slice(0, count).map((row) => ({
      ...questionFromVocab(pool, row, "std", true),
      listen: true,
    }));
  }
  return shuffle(pool).slice(0, count).map((pair) => ({
    ...questionFromKana(pool, pair, false),
    listen: true,
  }));
}

export function makeParticleRound(pool = PARTICLE_QUIZ, listen = false, count = ROUND) {
  return shuffle(pool).slice(0, count).map((row) => questionFromParticle(row, listen));
}

function makeReviewRound() {
  const sorted = shuffle(loadBook()).sort((a, b) => Number(b.misses || 1) - Number(a.misses || 1));
  const questions = [];
  for (const row of sorted) {
    const question = questionFromBook(row);
    if (!question) continue;
    questions.push(question);
    if (questions.length >= ROUND) break;
  }
  return questions;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function kanaCell(kana, romaji, onTap) {
  const cell = el("button", "jp-kana");
  cell.type = "button";
  cell.setAttribute("aria-label", `讀 ${kana}`);
  cell.append(
    el("span", "jp-kana-char", kana),
    el("span", "jp-kana-read", romaji),
    el("span", "jp-kana-say", "讀"),
  );
  cell.addEventListener("click", () => {
    const res = speakJa(kana);
    onTap?.(res, kana);
  });
  return cell;
}

export function mountJpQuiz(root, { onBack, bindMute }) {
  stopBgm();
  hush();
  let timer = 0;
  let scriptMode = "hira";
  let vocabMode = "std";
  let quizMode = "text";
  let teachScript = "hira";
  let keyHandler = null;

  const clearKeys = () => {
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
  };

  const clearTimer = () => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
  };

  const leave = () => {
    clearTimer();
    clearKeys();
    hush();
    stopBgm();
    onBack();
  };

  const header = (title) => {
    const head = el("div", "arcade-head");
    head.append(el("h2", "", title));
    const mute = el("button", "arcade-sfx");
    mute.type = "button";
    bindMute(mute);
    mute.addEventListener("click", () => {
      if (isMuted()) hush();
    });
    head.append(mute);
    return head;
  };

  const kanaPoolForLevel = (level) => {
    if (scriptMode === "kata") return level.kata;
    if (scriptMode === "mix") return [...level.hira, ...level.kata];
    return level.hira;
  };

  const levelDetailText = (level) => {
    if (level.mode === "particle") {
      return `${quizMode === "listen" ? "聽整句填助詞" : "例句填助詞"} · ${level.pool.length} 題`;
    }
    if (quizMode === "listen") {
      if (level.mode === "kana") {
        const tag = scriptMode === "kata" ? "片假名" : scriptMode === "mix" ? "平片混合" : "平假名";
        return `聽音揀 ${tag} · ${kanaPoolForLevel(level).length} 音`;
      }
      return `聽日文揀意思 · ${level.pool.length} 詞`;
    }
    if (level.mode === "kana") {
      const tag = scriptMode === "kata" ? "片假名" : scriptMode === "mix" ? "平片混合" : "平假名";
      return `${tag} ↔ 羅馬字 · ${kanaPoolForLevel(level).length} 音`;
    }
    const modeLabel = VOCAB_MODES.find((m) => m.id === vocabMode)?.label || "標準";
    return `${level.pool.length} 個詞 · ${modeLabel}模式 · 選項冇羅馬字`;
  };

  const levelStatsKey = (level) => {
    const qPrefix = quizMode === "listen" ? "listen-" : "";
    if (level.mode === "kana") return `${qPrefix}lv${level.id}-${scriptMode}`;
    if (level.mode === "vocab") return `${qPrefix}lv${level.id}-${quizMode === "listen" ? "std" : vocabMode}`;
    if (level.mode === "particle") return `${qPrefix}lv${level.id}`;
    return String(level.id);
  };

  const paintLevels = () => {
    clearTimer();
    clearKeys();
    hush();
    stopBgm();
    root.replaceChildren();
    const page = el("div", "arcade-page jp-page");
    const back = el("button", "arcade-text-btn", "← 返回 Arcade");
    back.type = "button";
    back.addEventListener("click", leave);

    const stats = loadJpStats();
    const book = loadBook();
    const statsBar = el("div", "jp-stats-bar");
    statsBar.append(
      el("span", "jp-stat-pill", `今日 ${stats.todayCount} 題`),
      el("span", "jp-stat-pill", `連續 ${stats.streakDays} 日`),
      el("span", "jp-stat-pill", `錯題 ${book.length} 項`),
    );

    const note = el(
      "p",
      "muted arcade-intro",
      "撳關卡即開始 10 題；支援平假名／片假名／混合、聽力測驗同 N5/N4 旅遊詞。電腦可用鍵盤 1–4 揀答案。",
    );

    const teach = el("button", "jp-level jp-teach-open", "📖 基本教學（完整假名表）");
    teach.type = "button";
    teach.append(el("span", "jp-level-detail", "平假名／片假名 · 全部清音、濁音、半濁音、拗音點按發聲"));
    teach.addEventListener("click", paintTeach);

    const quizRow = el("div", "jp-seg-row");
    quizRow.append(el("span", "jp-seg-label", "出題方式"));
    for (const opt of QUIZ_MODES) {
      const btn = el("button", "jp-seg-btn", opt.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", quizMode === opt.id ? "true" : "false");
      btn.addEventListener("click", () => {
        quizMode = opt.id;
        paintLevels();
      });
      quizRow.append(btn);
    }

    const scriptRow = el("div", "jp-seg-row");
    scriptRow.append(el("span", "jp-seg-label", "假名模式"));
    for (const opt of SCRIPT_MODES) {
      const btn = el("button", "jp-seg-btn", opt.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", scriptMode === opt.id ? "true" : "false");
      btn.addEventListener("click", () => {
        scriptMode = opt.id;
        paintLevels();
      });
      scriptRow.append(btn);
    }

    const vocabRow = el("div", "jp-seg-row");
    vocabRow.append(el("span", "jp-seg-label", "詞彙模式"));
    for (const opt of VOCAB_MODES) {
      const btn = el("button", "jp-seg-btn", opt.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", vocabMode === opt.id ? "true" : "false");
      btn.addEventListener("click", () => {
        vocabMode = opt.id;
        paintLevels();
      });
      vocabRow.append(btn);
    }

    const list = el("div", "jp-levels");
    for (const level of LEVELS) {
      const btn = el("button", "jp-level");
      btn.type = "button";
      btn.dataset.level = String(level.id);
      const best = stats.bestByLevel[levelStatsKey(level)];
      const titleRow = el("span", "jp-level-title", level.title);
      const detail = el(
        "span",
        "jp-level-detail",
        best != null ? `${levelDetailText(level)} · 最高 ${best}/${ROUND}` : levelDetailText(level)
      );
      btn.append(titleRow, detail);
      btn.addEventListener("click", () => paintRound(level));
      list.append(btn);
    }

    const playable = book.some((row) => questionFromBook(row));
    const reviewBtn = el("button", "jp-level jp-review-open", "🔁 重溫錯題");
    reviewBtn.type = "button";
    reviewBtn.disabled = !playable;
    reviewBtn.append(el("span", "jp-level-detail", playable ? `${book.length} 項（錯得最多優先）` : "未有錯題"));
    reviewBtn.addEventListener("click", () => {
      const questions = makeReviewRound();
      if (!questions.length) return;
      paintRound({ id: "review", title: "重溫錯題", review: true }, questions);
    });

    const review = el("div", "jp-review");
    const revHead = el("div", "jp-review-head");
    revHead.append(el("p", "jp-review-title", book.length ? `錯題本（${book.length} 項）` : "錯題本仲係空的"));
    if (book.length) {
      const clearBtn = el("button", "arcade-text-btn jp-clear-book", "清空錯題本");
      clearBtn.type = "button";
      clearBtn.addEventListener("click", () => {
        const snapshot = loadBook();
        saveBook([]);
        paintLevels();
        showToast("已清空錯題本", {
          onAction: () => {
            saveBook(snapshot);
            paintLevels();
          },
        });
      });
      revHead.append(clearBtn);
    }
    review.append(revHead);

    const sortedBook = book.slice().sort((a, b) => Number(b.misses || 1) - Number(a.misses || 1));
    sortedBook.forEach((row) => {
      const item = el("div", "jp-review-item");
      const meta = el("span", "jp-review-row", `${row.kana} · ${row.romaji}`);
      const badge = el("span", "jp-miss-badge", `錯 ${Math.max(1, Number(row.misses) || 1)} 次`);
      const sayBtn = el("button", "jp-mini-btn", "🔊");
      sayBtn.type = "button";
      sayBtn.setAttribute("aria-label", `讀 ${row.kana}`);
      const pHit = PARTICLE_QUIZ.find(([sentence]) => sentence === row.kana);
      sayBtn.addEventListener("click", () => speakJa(pHit ? pHit[4] : furigana(row.kana)));
      const delBtn = el("button", "jp-mini-btn", "✕");
      delBtn.type = "button";
      delBtn.setAttribute("aria-label", `移除 ${row.kana}`);
      delBtn.addEventListener("click", () => {
        const snapshot = loadBook();
        forgetWrong(row.kana);
        paintLevels();
        showToast(`已移除 ${row.kana}`, {
          onAction: () => {
            saveBook(snapshot);
            paintLevels();
          },
        });
      });
      item.append(meta, badge, sayBtn, delBtn);
      review.append(item);
    });

    page.append(header("JP 日文特訓"), back, statsBar, note, teach, quizRow, scriptRow, vocabRow, list, reviewBtn, review);
    root.append(page);
  };

  const paintTeach = () => {
    clearTimer();
    clearKeys();
    hush();
    stopBgm();
    root.replaceChildren();
    const page = el("div", "arcade-page jp-page");
    const back = el("button", "arcade-text-btn", "← 返回關卡");
    back.type = "button";
    back.addEventListener("click", paintLevels);

    const tabRow = el("div", "jp-seg-row");
    for (const [id, label] of [
      ["hira", "平假名（ひらがな）"],
      ["kata", "片假名（カタカナ）"],
    ]) {
      const btn = el("button", "jp-seg-btn", label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", teachScript === id ? "true" : "false");
      btn.addEventListener("click", () => {
        teachScript = id;
        paintTeach();
      });
      tabRow.append(btn);
    }

    const teachStatus = el("p", "arcade-status");
    teachStatus.setAttribute("role", "status");
    teachStatus.setAttribute("aria-live", "polite");
    const onTap = (res) => {
      if (res === "muted") teachStatus.textContent = "已靜音：先喺右上角開返聲";
      else if (res === "unsupported") teachStatus.textContent = "此裝置／瀏覽器唔支援日文語音朗讀";
      else teachStatus.textContent = "";
    };

    const seionPool = teachScript === "kata" ? KATA_SEION : SEION;
    const dakuPool = teachScript === "kata" ? KATA_DAKUON : DAKUON;
    const youonPool = teachScript === "kata" ? KATA_YOUON : YOUON;

    const scroller = el("div", "jp-teach-flow");
    scroller.append(el("h3", "jp-teach-h", teachScript === "kata" ? "五十音（片假名 ア～ン）" : "五十音（平假名 あ～ん）"));
    scroller.append(el("p", "jp-teach-p", "撳任何一格即時發聲；片假名喺日本餐牌、車站同外來語最常用。"));
    for (const [name, items] of buildRows(seionPool)) {
      scroller.append(el("p", "jp-teach-label", name));
      const row = el("div", "jp-kana-row");
      items.forEach(([kana, romaji]) => row.append(kanaCell(kana, romaji, onTap)));
      scroller.append(row);
    }

    scroller.append(el("h3", "jp-teach-h", "全部濁音・半濁音（25 音）"));
    scroller.append(el("p", "jp-teach-p", "清音右上加兩點（濁音）或圓圈（は行半濁音讀 p）。"));
    for (const [name, items] of buildDakuRows(dakuPool)) {
      scroller.append(el("p", "jp-teach-label", name));
      const row = el("div", "jp-kana-row");
      items.forEach(([kana, romaji]) => row.append(kanaCell(kana, romaji, onTap)));
      scroller.append(row);
    }

    scroller.append(el("h3", "jp-teach-h", "全部拗音（33 音）"));
    scroller.append(el("p", "jp-teach-p", "い段假名加細寫 ゃ・ゅ・ょ（ャ・ュ・ョ）合成一個音節。"));
    for (const [name, items] of buildYouonRows(youonPool)) {
      scroller.append(el("p", "jp-teach-label", name));
      const row = el("div", "jp-kana-row jp-kana-row-3");
      items.forEach(([kana, romaji]) => row.append(kanaCell(kana, romaji, onTap)));
      scroller.append(row);
    }

    page.append(header("基本教學"), back, tabRow, teachStatus, scroller);
    root.append(page);
  };

  const paintRound = (level, preset) => {
    stopBgm();
    hush();
    const useListen = !preset && quizMode === "listen";
    const questions =
      preset ||
      (level.mode === "particle"
        ? makeParticleRound(level.pool, useListen)
        : useListen
          ? makeListenRound(
              level.mode === "vocab" ? level.pool : kanaPoolForLevel(level),
              level.mode === "vocab",
            )
          : level.mode === "vocab"
            ? makeVocabRound(level.pool, vocabMode)
            : makeKanaRound(kanaPoolForLevel(level)));
    let index = 0;
    let correct = 0;
    let streak = 0;
    const roundMisses = [];

    let paintQuestion;
    const advance = () => {
      clearTimer();
      clearKeys();
      hush();
      index += 1;
      if (index < questions.length) paintQuestion({ autoSpeak: true });
      else paintResult();
    };

    paintQuestion = ({ autoSpeak = false } = {}) => {
      clearTimer();
      clearKeys();
      const q = questions[index];
      let locked = false;
      let canNext = false;
      root.replaceChildren();
      const page = el("div", "arcade-page jp-page");

      const progress = el("div", "jp-progress");
      const fill = el("div", "jp-progress-fill");
      fill.style.width = `${Math.round(((index + 1) / questions.length) * 100)}%`;
      progress.append(fill);

      const metaRow = el("div", "jp-meta-row");
      const meta = el("p", "jp-meta", `第 ${index + 1} / ${questions.length} 題`);
      meta.dataset.roundLength = String(questions.length);
      meta.dataset.level = String(level.id);
      metaRow.append(meta);
      if (streak >= 2) {
        metaRow.append(el("span", "jp-streak", `🔥 連對 ${streak}`));
      }

      const status = el("p", "arcade-status");
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");

      const playVoice = () => {
        const res = speakJa(q.speak);
        if (res === "muted") status.textContent = "已靜音：先喺右上角開返聲";
        else if (res === "unsupported") status.textContent = "此瀏覽器唔支援語音朗讀，建議切返「文字出題」";
      };

      const promptNodes = [];
      if (q.listen) {
        const listenBtn = el("button", "jp-listen-btn", q.particle ? "🔊 播放整句 (R)" : "🔊 播放讀音 (R)");
        listenBtn.type = "button";
        listenBtn.addEventListener("click", playVoice);
        promptNodes.push(listenBtn);
      }
      if (!q.listen || q.particle) {
        const promptEl = el("p", "jp-prompt", q.prompt);
        promptEl.dataset.prompt = q.prompt;
        if (q.prompt.length > 4) promptEl.classList.add("is-long");
        promptNodes.push(promptEl);
      }

      const choices = el("div", "jp-choices");
      const reveal = el("div", "jp-reveal");
      const actions = el("div", "jp-actions");

      const answer = (choice) => {
        if (locked) return;
        locked = true;
        const hit = choice === q.answer;
        buttons.forEach((btn) => {
          btn.disabled = true;
          if (btn.dataset.choice === q.answer) btn.classList.add("is-ok");
          else if (btn.dataset.choice === choice) btn.classList.add("is-ng");
        });
        if (hit) {
          correct += 1;
          streak += 1;
          playSfx("ok");
          forgetWrong(q.kana);
          if (q.listen) {
            canNext = true;
            status.textContent = q.particle ? `啱 · ${q.romaji}` : q.vocab ? `啱 · ${q.kana} · ${q.romaji}` : `啱 · ${q.kana} ${q.romaji}`;
            if (q.vocab && q.reading) reveal.append(el("p", "jp-reading", q.reading));
            const hear = el("button", "arcade-text-btn jp-hear", "🔊 再聽一次 (R)");
            hear.type = "button";
            hear.addEventListener("click", playVoice);
            const next = el("button", "jp-level jp-next", "下一題 ↵");
            next.type = "button";
            next.addEventListener("click", advance);
            actions.append(hear, next);
            return;
          }
          status.textContent = q.vocab && q.reading ? `啱 · ${q.reading}` : "啱";
          timer = window.setTimeout(advance, ADVANCE_MS);
          return;
        }
        streak = 0;
        canNext = true;
        roundMisses.push(q);
        rememberWrong(q.kana, q.romaji);
        playSfx("ng");
        status.textContent = q.listen
          ? q.particle
            ? `唔啱 · 正解：${q.answer}`
            : q.vocab
              ? `唔啱 · 正解：${q.kana}（${q.answer}）`
              : `唔啱 · ${q.kana} ${q.romaji}`
          : q.vocab
            ? `唔啱 · 正解：${q.answer}`
            : `唔啱 · ${q.kana} ${q.romaji}`;
        if (q.vocab && q.reading) reveal.append(el("p", "jp-reading", q.reading));
        const hear = el("button", "arcade-text-btn jp-hear", "🔊 聽正解 (R)");
        hear.type = "button";
        hear.addEventListener("click", playVoice);
        const next = el("button", "jp-level jp-next", "下一題 ↵");
        next.type = "button";
        next.addEventListener("click", advance);
        actions.append(hear, next);
      };

      const buttons = q.choices.map((choice, idx) => {
        const btn = el("button", "jp-choice");
        btn.type = "button";
        btn.dataset.choice = choice;
        if (q.vocab) btn.dataset.noReading = LATIN.test(choice) ? "fail" : "ok";
        btn.append(el("span", "jp-choice-key", String(idx + 1)), el("span", "jp-choice-text", choice));
        btn.addEventListener("click", () => answer(choice));
        choices.append(btn);
        return btn;
      });

      keyHandler = (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (!locked && ["1", "2", "3", "4"].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (buttons[idx]) {
            e.preventDefault();
            answer(q.choices[idx]);
          }
          return;
        }
        if ((e.key === "r" || e.key === "R") && (q.listen || canNext)) {
          e.preventDefault();
          playVoice();
          return;
        }
        if (canNext && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          advance();
        }
      };
      window.addEventListener("keydown", keyHandler);

      const quit = el("button", "arcade-text-btn", "← 返回關卡");
      quit.type = "button";
      quit.addEventListener("click", paintLevels);
      page.append(header(level.title), progress, metaRow, ...promptNodes, choices, status, reveal, actions, quit);
      root.append(page);

      if (q.listen && autoSpeak) playVoice();
    };

    const paintResult = () => {
      clearTimer();
      clearKeys();
      hush();
      stopBgm();
      const { isNewBest } = recordJpRound({
        levelKey: levelStatsKey(level),
        correct,
        total: questions.length,
      });

      root.replaceChildren();
      const page = el("div", "arcade-page jp-page");
      page.append(header(level.title));
      page.append(el("h2", "jp-prompt", `${correct} / ${questions.length}${isNewBest ? " 🏆" : ""}`));
      page.append(
        el(
          "p",
          "muted arcade-intro",
          isNewBest ? "破紀錄！答啱嘅已經喺錯題本刪走。" : "呢輪完。答啱嘅會喺錯題本刪走。",
        ),
      );

      if (roundMisses.length) {
        const missBox = el("div", "jp-miss-box");
        missBox.append(el("p", "jp-review-title", `今輪錯題檢討（${roundMisses.length} 題）`));
        const list = el("div", "jp-miss-list");
        for (const m of roundMisses) {
          const row = el("div", "jp-miss-item");
          const detail = m.vocab ? `${m.prompt} → ${m.answer}（${m.reading}）` : `${m.kana} ↔ ${m.romaji}`;
          row.append(el("span", "jp-miss-text", detail));
          const say = el("button", "jp-mini-btn", "🔊");
          say.type = "button";
          say.setAttribute("aria-label", `聽 ${m.speak}`);
          say.addEventListener("click", () => speakJa(m.speak));
          row.append(say);
          list.append(row);
        }
        missBox.append(list);
        page.append(missBox);

        const retryMiss = el("button", "jp-level jp-retry-miss", `🔁 即刻重練今輪 ${roundMisses.length} 題錯題`);
        retryMiss.type = "button";
        retryMiss.addEventListener("click", () => {
          paintRound({ id: "round-miss", title: "重練今輪錯題", review: true }, shuffle(roundMisses));
        });
        page.append(retryMiss);
      }

      const again = el("button", "jp-level", level.review ? "再重溫一次" : `再練一輪 ${level.title}`);
      again.type = "button";
      again.addEventListener("click", () => {
        if (!level.review) {
          paintRound(level);
          return;
        }
        const next = makeReviewRound();
        if (!next.length) paintLevels();
        else paintRound(level, next);
      });
      const back = el("button", "arcade-text-btn", "← 返回關卡");
      back.type = "button";
      back.addEventListener("click", paintLevels);
      const hub = el("button", "arcade-text-btn", "← 返回 Arcade");
      hub.type = "button";
      hub.addEventListener("click", leave);
      page.append(again, back, hub);
      root.append(page);
    };

    paintQuestion({ autoSpeak: useListen });
  };

  paintLevels();
}
