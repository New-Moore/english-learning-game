// Extra themes for the endless route, in compact rows. Each theme has eight
// words (word, meaning, example), six sentences (sentence, meaning, key
// word — always one of the eight) and five phrases.
import type { ThemePool } from "./data";

type Pair = [string, string];
type Triple = [string, string, string];

function theme(
  id: string,
  titleZh: string,
  titleEn: string,
  emoji: string,
  color: string,
  words: Triple[],
  sentences: Triple[],
  phrases: Pair[],
): ThemePool {
  return {
    id, titleZh, titleEn, emoji, color,
    words: words.map(([en, zh, example]) => ({ en, zh, example })),
    sentences: sentences.map(([en, zh, blankWord]) => ({ en, zh, blankWord })),
    phrases: phrases.map(([en, zh]) => ({ en, zh })),
  };
}

export const MORE_THEMES: ThemePool[] = [
  theme("animals", "動物世界", "Animals", "🐾", "#8a6d3b", [
    ["dog", "狗", "My dog is friendly."], ["cat", "貓", "The cat is sleeping."],
    ["bird", "鳥", "A bird can fly."], ["wild", "野生的", "Wild animals live here."],
    ["fly", "飛", "Penguins cannot fly."], ["swim", "游泳", "Ducks can swim."],
    ["tail", "尾巴", "The dog has a long tail."], ["feed", "餵", "Please do not feed the birds."],
  ], [
    ["My dog is very friendly.", "我的狗很友善。", "dog"], ["The cat is under the table.", "貓在桌子底下。", "cat"],
    ["Penguins cannot fly.", "企鵝不會飛。", "fly"], ["Can your dog swim?", "你的狗會游泳嗎？", "swim"],
    ["The monkey has a long tail.", "那隻猴子有長尾巴。", "tail"], ["Please do not feed the birds.", "請不要餵鳥。", "feed"],
  ], [["Do you have a pet?", "你有養寵物嗎？"], ["Can I pet your dog?", "我可以摸你的狗嗎？"], ["It is so cute!", "牠好可愛！"], ["Please do not feed the birds.", "請不要餵鳥。"], ["I like cats and dogs.", "我喜歡貓和狗。"]]),
  theme("cooking", "廚房料理", "Cooking", "🍳", "#e8590c", [
    ["cook", "煮", "I cook dinner at home."], ["egg", "蛋", "I need two eggs."],
    ["salt", "鹽", "Add some salt."], ["knife", "刀子", "Be careful with the knife."],
    ["cut", "切", "Cut the onion."], ["oil", "油", "Put some oil in the pan."],
    ["taste", "嚐／味道", "Taste the soup."], ["wash", "洗", "Wash your hands."],
  ], [
    ["I cook dinner every day.", "我每天煮晚餐。", "cook"], ["Add a little salt.", "加一點鹽。", "salt"],
    ["Cut the tomato, please.", "請切番茄。", "cut"], ["Wash your hands first.", "先洗手。", "wash"],
    ["This knife is very sharp.", "這把刀很利。", "knife"], ["Can you taste the soup?", "你可以嚐嚐湯嗎？", "taste"],
  ], [["Dinner is ready!", "晚餐好了！"], ["It smells good.", "聞起來很香。"], ["Can I help you cook?", "我可以幫你煮嗎？"], ["Add a little salt.", "加一點鹽。"], ["Who will wash the dishes?", "誰要洗碗？"]]),
  theme("school", "學校學習", "School", "🎒", "#1971c2", [
    ["learn", "學習", "I learn English every day."], ["class", "課／班級", "The class starts at nine."],
    ["test", "考試", "I have a test tomorrow."], ["homework", "作業", "I finished my homework."],
    ["library", "圖書館", "The library is quiet."], ["answer", "答案／回答", "Do you know the answer?"],
    ["word", "單字", "This is a new word."], ["remember", "記得", "I cannot remember his name."],
  ], [
    ["I learn English every day.", "我每天學英文。", "learn"], ["The class starts at nine.", "課九點開始。", "class"],
    ["We have a test tomorrow.", "我們明天有考試。", "test"], ["The library closes at eight.", "圖書館八點關門。", "library"],
    ["Do you know the answer?", "你知道答案嗎？", "answer"], ["I cannot remember this word.", "我記不得這個單字。", "remember"],
  ], [["What does this word mean?", "這個字是什麼意思？"], ["Could you say it again?", "可以再說一次嗎？"], ["How do you spell it?", "這個怎麼拼？"], ["I have a question.", "我有一個問題。"], ["I am learning English.", "我正在學英文。"]]),
  theme("nature", "大自然", "Nature", "🌿", "#2f9e44", [
    ["tree", "樹", "This tree is very old."], ["river", "河", "The river is long."],
    ["sea", "海", "The sea is blue."], ["sky", "天空", "Look at the sky."],
    ["flower", "花", "The flower smells nice."], ["forest", "森林", "We walked in the forest."],
    ["clean", "乾淨的", "The water is clean."], ["protect", "保護", "We must protect nature."],
  ], [
    ["This tree is very old.", "這棵樹很老。", "tree"], ["The river is long.", "這條河很長。", "river"],
    ["Look at the blue sky.", "看那藍天。", "sky"], ["We walked in the forest.", "我們在森林裡散步。", "forest"],
    ["The air here is clean.", "這裡的空氣很乾淨。", "clean"], ["We must protect the sea.", "我們必須保護海洋。", "protect"],
  ], [["What a beautiful place!", "好美的地方！"], ["Let us go outside.", "我們去外面吧。"], ["Look at the sky!", "看天空！"], ["Do not pick the flowers.", "不要摘花。"], ["The air is fresh here.", "這裡空氣很新鮮。"]]),
  theme("space", "太空探索", "Space", "🚀", "#5f3dc4", [
    ["moon", "月亮", "The moon is bright."], ["star", "星星", "I can see a star."],
    ["planet", "行星", "Earth is a planet."], ["earth", "地球", "The earth goes around the sun."],
    ["sun", "太陽", "The sun is a star."], ["space", "太空", "People can live in space."],
    ["light", "光", "Light is very fast."], ["dark", "黑暗的", "Space is dark."],
  ], [
    ["The moon is bright tonight.", "今晚月亮很亮。", "moon"], ["The sun is a star.", "太陽是一顆恆星。", "sun"],
    ["Mars is a red planet.", "火星是紅色的行星。", "planet"], ["Space is dark and cold.", "太空又黑又冷。", "dark"],
    ["Light travels very fast.", "光跑得非常快。", "light"], ["I want to go to space.", "我想去太空。", "space"],
  ], [["Look at the stars!", "看星星！"], ["The moon is so big tonight.", "今晚月亮好大。"], ["Is there life on Mars?", "火星上有生命嗎？"], ["I want to go to space.", "我想去太空。"], ["The sun is a star.", "太陽是一顆恆星。"]]),
  theme("tech", "科技生活", "Technology", "💡", "#1098ad", [
    ["phone", "手機／電話", "My phone is new."], ["battery", "電池／電量", "The battery is low."],
    ["charge", "充電", "I need to charge my phone."], ["password", "密碼", "I forgot my password."],
    ["message", "訊息", "I got your message."], ["search", "搜尋", "Search for the word online."],
    ["screen", "螢幕", "The screen is broken."], ["download", "下載", "Download the app first."],
  ], [
    ["My phone battery is low.", "我的手機快沒電了。", "battery"], ["I need to charge my phone.", "我需要幫手機充電。", "charge"],
    ["I forgot my password.", "我忘了密碼。", "password"], ["Did you get my message?", "你有收到我的訊息嗎？", "message"],
    ["The screen is too bright.", "螢幕太亮了。", "screen"], ["Download the app first.", "先下載 App。", "download"],
  ], [["What is the Wi-Fi password?", "Wi-Fi 密碼是什麼？"], ["My battery is low.", "我快沒電了。"], ["Can I charge my phone here?", "我可以在這裡充電嗎？"], ["Please send me a message.", "請傳訊息給我。"], ["It does not work.", "它壞了，不能用。"]]),
  theme("sports", "運動健身", "Sports", "🏃", "#d6336c", [
    ["run", "跑步", "I run every morning."], ["ball", "球", "Throw the ball to me."],
    ["win", "贏", "We can win this game."], ["lose", "輸", "It is okay to lose."],
    ["fast", "快的", "She is very fast."], ["practice", "練習", "Practice makes perfect."],
    ["join", "加入", "Can I join you?"], ["strong", "強壯的", "He is very strong."],
  ], [
    ["I run in the park.", "我在公園跑步。", "run"], ["She runs very fast.", "她跑得很快。", "fast"],
    ["Our team will win.", "我們的隊伍會贏。", "win"], ["I practice every week.", "我每週練習。", "practice"],
    ["Can I join your team?", "我可以加入你們的隊伍嗎？", "join"], ["Throw the ball to me.", "把球丟給我。", "ball"],
  ], [["Do you play any sports?", "你有做什麼運動嗎？"], ["Good game!", "打得好！"], ["Can I join you?", "我可以加入嗎？"], ["Let us take a break.", "我們休息一下吧。"], ["Who is winning?", "現在誰贏？"]]),
  theme("feelings", "心情感受", "Feelings", "💛", "#e67700", [
    ["sad", "難過的", "Why are you sad?"], ["angry", "生氣的", "Please do not be angry."],
    ["worried", "擔心的", "I am worried about the test."], ["excited", "興奮的", "I am so excited!"],
    ["bored", "無聊的", "I am bored at home."], ["smile", "微笑", "You have a nice smile."],
    ["cry", "哭", "The baby will cry."], ["calm", "冷靜的", "Stay calm."],
  ], [
    ["Why are you sad?", "你為什麼難過？", "sad"], ["Please do not be angry.", "請不要生氣。", "angry"],
    ["I am worried about you.", "我很擔心你。", "worried"], ["I am excited about the trip.", "我對這趟旅行很興奮。", "excited"],
    ["Take a breath and stay calm.", "深呼吸，保持冷靜。", "calm"], ["Your smile makes me happy.", "你的微笑讓我開心。", "smile"],
  ], [["Are you okay?", "你還好嗎？"], ["Do not worry.", "別擔心。"], ["I am so happy for you!", "我真為你高興！"], ["I feel much better now.", "我現在好多了。"], ["Cheer up!", "打起精神！"]]),
  theme("jobs", "職業人生", "Jobs", "👩‍🚒", "#495057", [
    ["job", "工作", "I like my job."], ["nurse", "護理師", "The nurse is kind."],
    ["driver", "司機", "The driver is careful."], ["boss", "老闆", "My boss is busy."],
    ["company", "公司", "The company is big."], ["busy", "忙的", "I am busy at work."],
    ["dream", "夢想", "This is my dream."], ["interview", "面試", "I have an interview today."],
  ], [
    ["I like my new job.", "我喜歡我的新工作。", "job"], ["My sister is a nurse.", "我姊姊是護理師。", "nurse"],
    ["The driver is very careful.", "司機很小心。", "driver"], ["My boss is in a meeting.", "我老闆在開會。", "boss"],
    ["I work for a small company.", "我在一家小公司上班。", "company"], ["I have an interview tomorrow.", "我明天有面試。", "interview"],
  ], [["What do you do?", "你做什麼工作？"], ["I work in an office.", "我在辦公室上班。"], ["Good luck with your interview!", "祝你面試順利！"], ["I am looking for a job.", "我正在找工作。"], ["What time do you finish work?", "你幾點下班？"]]),
  theme("culture", "節慶文化", "Culture", "🏮", "#c92a2a", [
    ["holiday", "假日", "Tomorrow is a holiday."], ["festival", "節慶", "The festival is fun."],
    ["party", "派對", "The party starts at seven."], ["birthday", "生日", "Happy birthday!"],
    ["invite", "邀請", "I want to invite you."], ["celebrate", "慶祝", "We celebrate together."],
    ["traditional", "傳統的", "This is traditional food."], ["temple", "廟", "The temple is old."],
  ], [
    ["Tomorrow is a holiday.", "明天是假日。", "holiday"], ["When is your birthday?", "你的生日是什麼時候？", "birthday"],
    ["We celebrate the new year.", "我們慶祝新年。", "celebrate"], ["This temple is very old.", "這間廟很古老。", "temple"],
    ["I want to invite my friends.", "我想邀請我的朋友。", "invite"], ["This is traditional food.", "這是傳統食物。", "traditional"],
  ], [["Happy birthday!", "生日快樂！"], ["Happy New Year!", "新年快樂！"], ["Thank you for inviting me.", "謝謝你邀請我。"], ["What is this festival?", "這是什麼節慶？"], ["This gift is for you.", "這個禮物給你。"]]),
  theme("house", "居家空間", "At Home", "🛋️", "#0b7285", [
    ["door", "門", "Please close the door."], ["chair", "椅子", "This chair is soft."],
    ["bed", "床", "My bed is big."], ["kitchen", "廚房", "He is in the kitchen."],
    ["open", "打開", "Open the window, please."], ["close", "關上", "Close the door, please."],
    ["trash", "垃圾", "Take out the trash."], ["neighbor", "鄰居", "My neighbor is nice."],
  ], [
    ["Please close the door.", "請關門。", "close"], ["Can you open the window?", "你可以開窗嗎？", "open"],
    ["Mom is in the kitchen.", "媽媽在廚房。", "kitchen"], ["Take out the trash, please.", "請把垃圾拿出去。", "trash"],
    ["My neighbor has two cats.", "我的鄰居有兩隻貓。", "neighbor"], ["Is this chair free?", "這張椅子有人坐嗎？", "chair"],
  ], [["Come in, please.", "請進。"], ["Make yourself at home.", "把這裡當自己家。"], ["Where is the light switch?", "電燈開關在哪裡？"], ["Someone is at the door.", "門口有人。"], ["I am home!", "我回來了！"]]),
  theme("money", "消費理財", "Money", "💰", "#5c940d", [
    ["buy", "買", "I want to buy a bag."], ["sell", "賣", "They sell fruit."],
    ["save", "存／省", "I save money every month."], ["spend", "花（錢）", "I spend too much."],
    ["bank", "銀行", "The bank is closed."], ["coin", "硬幣", "I found a coin."],
    ["free", "免費的", "The water is free."], ["receipt", "收據", "Can I have a receipt?"],
  ], [
    ["I want to buy a gift.", "我想買一個禮物。", "buy"], ["Do you sell umbrellas?", "你們有賣雨傘嗎？", "sell"],
    ["I save money every month.", "我每個月存錢。", "save"], ["The bank is closed today.", "銀行今天沒開。", "bank"],
    ["Is this map free?", "這張地圖是免費的嗎？", "free"], ["Can I have a receipt, please?", "可以給我收據嗎？", "receipt"],
  ], [["That is too expensive.", "那太貴了。"], ["Can I pay by card?", "可以刷卡嗎？"], ["I am just looking.", "我只是看看。"], ["Keep the change.", "不用找了。"], ["Can I have a receipt, please?", "可以給我收據嗎？"]]),
];
