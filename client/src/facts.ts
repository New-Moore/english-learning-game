// 今日小知識: short, well-established facts in A1–A2 English. Bundled with
// the app so there is something new to read every day even without AI.

export interface Fact {
  id: string;
  emoji: string;
  topicZh: string;
  titleZh: string;
  lines: { en: string; zh: string }[];
  /** The one word to take away; asked right after reading. */
  word: { en: string; zh: string };
}

type Row = [string, string, string, string, [string, string][], [string, string]];

const ROWS: Row[] = [
  ["octopus", "🐙", "動物", "章魚有三顆心臟", [["An octopus has three hearts.", "章魚有三顆心臟。"], ["Its blood is blue, not red.", "牠的血是藍色的，不是紅色。"]], ["blood", "血"]],
  ["sunlight", "☀️", "太空", "陽光要走八分鐘", [["Light from the Sun takes about eight minutes to reach us.", "太陽光大約要八分鐘才到我們這裡。"], ["So we see the Sun as it was eight minutes ago.", "所以我們看到的是八分鐘前的太陽。"]], ["reach", "到達"]],
  ["bubble-tea", "🧋", "台灣", "珍珠奶茶來自台灣", [["Bubble tea started in Taiwan in the 1980s.", "珍珠奶茶在 1980 年代從台灣開始。"], ["Today, people drink it all over the world.", "今天，全世界的人都在喝。"]], ["world", "世界"]],
  ["banana", "🍌", "食物", "香蕉其實是漿果", [["In science, a banana is a berry.", "在科學上，香蕉是漿果。"], ["But a strawberry is not a berry!", "但草莓不是漿果！"]], ["science", "科學"]],
  ["whale", "🐋", "動物", "史上最大的動物", [["The blue whale is the largest animal we know.", "藍鯨是我們所知最大的動物。"], ["It can be about thirty meters long.", "牠可以長到大約三十公尺。"]], ["animal", "動物"]],
  ["venus", "🪐", "太空", "金星的一天比一年長", [["Venus turns very slowly.", "金星轉得非常慢。"], ["One day there is longer than one year!", "那裡的一天比一年還長！"]], ["year", "年"]],
  ["mountains", "⛰️", "台灣", "台灣有兩百多座高山", [["Taiwan is a small island with many high mountains.", "台灣是個小島，卻有很多高山。"], ["More than 200 of them are over 3,000 meters.", "其中超過兩百座高於三千公尺。"]], ["island", "島"]],
  ["first-call", "📱", "科技", "第一通手機電話", [["The first mobile phone call was in 1973.", "第一通手機電話是在 1973 年。"], ["The phone was big and weighed about one kilogram.", "那支手機很大，重約一公斤。"]], ["mobile", "可移動的"]],
  ["desert", "🐧", "地理", "最大的沙漠在南極", [["A desert is a very dry place.", "沙漠是非常乾燥的地方。"], ["The largest desert is Antarctica, and it is cold!", "最大的沙漠是南極洲，而且很冷！"]], ["dry", "乾燥的"]],
  ["bones", "🦴", "人體", "寶寶的骨頭比大人多", [["An adult has 206 bones.", "大人有 206 塊骨頭。"], ["A baby has more, because some bones join later.", "寶寶更多，因為有些骨頭之後會接合。"]], ["bone", "骨頭"]],
  ["at-sign", "✉️", "科技", "電子郵件的 @", [["Ray Tomlinson sent an early email in 1971.", "Ray Tomlinson 在 1971 年寄出早期的電子郵件。"], ["He chose the @ sign for email addresses.", "他選了 @ 符號來寫電子郵件地址。"]], ["address", "地址"]],
  ["butterfly", "🦋", "動物", "蝴蝶用腳嚐味道", [["Butterflies can taste with their feet.", "蝴蝶可以用腳嚐味道。"], ["This helps them find the right plant.", "這幫助牠們找到對的植物。"]], ["taste", "品嚐／味道"]],
  ["pangram", "🔤", "英文", "用到全部 26 個字母的句子", [["The quick brown fox jumps over the lazy dog.", "敏捷的棕色狐狸跳過懶惰的狗。"], ["This sentence uses every letter in English.", "這個句子用到英文的每一個字母。"]], ["letter", "字母／信"]],
  ["lightning", "⚡", "自然", "閃電比太陽表面還熱", [["Lightning is very, very hot.", "閃電非常非常熱。"], ["It can be hotter than the surface of the Sun.", "它可以比太陽表面還熱。"]], ["surface", "表面"]],
  ["eiffel", "🗼", "地理", "夏天會長高的鐵塔", [["The Eiffel Tower is made of iron.", "艾菲爾鐵塔是鐵做的。"], ["Iron grows a little in the heat, so the tower is taller in summer.", "鐵遇熱會稍微變長，所以夏天鐵塔比較高。"]], ["heat", "熱"]],
  ["koala", "🐨", "動物", "很會睡的無尾熊", [["Koalas can sleep up to twenty hours a day.", "無尾熊一天最多可以睡二十個小時。"], ["Their food gives them very little energy.", "牠們的食物提供的能量很少。"]], ["energy", "能量／精力"]],
  ["water", "🌊", "地理", "地球大多是海水", [["Water covers about 70% of the Earth.", "水覆蓋了地球大約七成。"], ["Most of it is salty, so we cannot drink it.", "大部分是鹹的，所以我們不能喝。"]], ["salty", "鹹的"]],
  ["website", "🌐", "科技", "世界上第一個網站", [["The first website went online in 1991.", "第一個網站在 1991 年上線。"], ["It explained what the World Wide Web was.", "它說明了什麼是全球資訊網。"]], ["explain", "說明"]],
  ["hummingbird", "🐦", "動物", "會倒著飛的鳥", [["A hummingbird is a very small bird.", "蜂鳥是非常小的鳥。"], ["It can fly backward and stay in one place in the air.", "牠可以倒著飛，也能停在空中。"]], ["backward", "向後"]],
  ["jupiter", "🪐", "太空", "一天只有十小時的行星", [["Jupiter is the biggest planet in our solar system.", "木星是太陽系裡最大的行星。"], ["One day there is only about ten hours.", "那裡的一天只有大約十小時。"]], ["planet", "行星"]],
  ["heart", "❤️", "人體", "心臟一天跳十萬下", [["Your heart beats about 100,000 times a day.", "你的心臟一天大約跳十萬下。"], ["It never takes a holiday!", "它從來不放假！"]], ["beat", "跳動／打敗"]],
  ["russia", "🕰️", "地理", "有十一個時區的國家", [["Russia is the largest country in the world.", "俄羅斯是世界上最大的國家。"], ["It has eleven time zones.", "它有十一個時區。"]], ["country", "國家"]],
  ["chocolate", "🍫", "食物", "巧克力以前是飲料", [["Long ago, people in Mexico drank chocolate.", "很久以前，墨西哥的人喝巧克力。"], ["It was bitter, not sweet.", "它是苦的，不是甜的。"]], ["bitter", "苦的"]],
  ["footprints", "🌕", "太空", "月球上的腳印", [["There is no wind on the Moon.", "月球上沒有風。"], ["So footprints there can stay for a very long time.", "所以那裡的腳印可以留很久很久。"]], ["stay", "停留"]],
  ["redwood", "🌲", "自然", "世界上最高的樹", [["The tallest trees live in California.", "最高的樹長在加州。"], ["One of them is over 115 meters tall.", "其中一棵超過 115 公尺高。"]], ["tall", "高的"]],
  ["lakes", "🏞️", "地理", "湖泊最多的國家", [["Canada has more lakes than any other country.", "加拿大的湖比任何國家都多。"], ["Some are as big as a small sea.", "有些大得像小型的海。"]], ["lake", "湖"]],
  ["tittle", "ℹ️", "英文", "i 上面那一點有名字", [["Look at the small dot on the letter i.", "看看字母 i 上面的小點。"], ["It has a name: a tittle.", "它有名字，叫做 tittle。"]], ["dot", "點"]],
  ["rings", "🏅", "文化", "奧運五環的意思", [["The Olympic flag has five rings.", "奧運旗上有五個環。"], ["They show people from five parts of the world coming together.", "代表世界五大洲的人聚在一起。"]], ["together", "一起"]],
  ["penguin", "🐧", "動物", "企鵝不會遇到北極熊", [["Polar bears live in the north.", "北極熊住在北方。"], ["Most penguins live in the south, so they never meet.", "多數企鵝住在南方，所以牠們不會相遇。"]], ["north", "北方"]],
  ["wall", "🧱", "文化", "太空看得到長城嗎？", [["Many people say you can see the Great Wall from the Moon.", "很多人說從月球看得到長城。"], ["That is not true. It is long but too narrow.", "那不是真的。它很長，但是太窄了。"]], ["narrow", "窄的"]],
  ["everest", "🏔️", "地理", "還在長高的聖母峰", [["Mount Everest is the highest mountain in the world.", "聖母峰是世界最高的山。"], ["It still grows a few millimeters every year.", "它每年還會長高幾公釐。"]], ["grow", "成長／生長"]],
  ["honey", "🍯", "食物", "蜂蜜為什麼放很久", [["Honey has very little water in it.", "蜂蜜裡的水分很少。"], ["Germs cannot grow easily, so it keeps for a long time.", "細菌不容易生長，所以可以放很久。"]], ["honey", "蜂蜜"]],
];

export const FACTS: Fact[] = ROWS.map(([id, emoji, topicZh, titleZh, lines, word]) => ({
  id,
  emoji,
  topicZh,
  titleZh,
  lines: lines.map(([en, zh]) => ({ en, zh })),
  word: { en: word[0], zh: word[1] },
}));

/** Index of the fact for a YYYY-MM-DD date; everyone moves one per day. */
export function factIndexFor(date: string): number {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  return Number.isFinite(day) ? day % FACTS.length : 0;
}
