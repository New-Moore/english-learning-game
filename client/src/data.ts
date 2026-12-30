import { MORE_THEMES } from "./more-themes";
export interface Scenario {
  id: string;
  titleEn: string;
  titleZh: string;
  goalZh: string;
  /** Concrete scene in Chinese: where you are, who you're talking to,
   *  what just happened, and what you need to do. */
  sceneZh: string;
  /** A suitable first reply for each opening, so the player always has
   *  a way in (with speaker buttons to hear how it reads). */
  starters: { en: string; zh: string }[];
  openingEn: string;
  openingZh: string;
  /** Extra openings so replaying a chat stage starts differently. */
  altOpenings?: { en: string; zh: string }[];
  emoji: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "coffee",
    titleEn: "At the Coffee Shop",
    titleZh: "咖啡店點餐",
    goalZh: "點一杯飲料，問大小、糖和牛奶",
    sceneZh: "你在咖啡店櫃檯前，店員正等你點餐。你想點一杯拿鐵，順便問大小和要不要加糖。",
    starters: [
      { en: "A latte, please. Medium size, with a little sugar.", zh: "請給我一杯拿鐵，中杯，加一點糖。" },
      { en: "Good morning! I'd like a hot latte, please.", zh: "早安！我想點一杯熱拿鐵。" },
      { en: "A medium latte, please. Can I have it with less sugar?", zh: "中杯拿鐵，謝謝。可以少糖嗎？" },
    ],
    openingEn: "Hi there! What can I get for you today?",
    openingZh: "你好！今天想喝點什麼？",
    altOpenings: [
      { en: "Good morning! Coffee, tea, or something cold today?", zh: "早安！今天想喝咖啡、茶，還是冰的？" },
      { en: "Welcome in! Our latte is very popular. What size would you like?", zh: "歡迎光臨！我們的拿鐵很受歡迎，想要什麼尺寸？" },
    ],
    emoji: "☕",
  },
  {
    id: "hotel",
    titleEn: "Hotel Check-in",
    titleZh: "飯店入住",
    goalZh: "辦理入住，問早餐和退房時間",
    sceneZh: "你剛拖著行李走進飯店大廳，櫃檯人員微笑看著你。你有訂房，要辦理入住，也想問早餐幾點。",
    starters: [
      { en: "Yes, I have a reservation. What time is breakfast?", zh: "對，我有訂房。請問早餐幾點？" },
      { en: "Hello, my name is Moore. I have a reservation for tonight.", zh: "您好，我叫 Moore，今晚有訂房。" },
      { en: "Yes, checking in today. I'll stay for two nights.", zh: "對，今天入住，我會住兩晚。" },
    ],
    openingEn: "Good evening, welcome! Do you have a reservation with us?",
    openingZh: "晚安，歡迎光臨！您有訂房嗎？",
    altOpenings: [
      { en: "Hello, welcome to our hotel. May I have your name, please?", zh: "您好，歡迎來到我們飯店。請問您的大名是？" },
      { en: "Good afternoon! Checking in today? How many nights will you stay?", zh: "午安！今天入住嗎？預計住幾晚？" },
    ],
    emoji: "🏨",
  },
  {
    id: "restaurant",
    titleEn: "At the Restaurant",
    titleZh: "餐廳用餐",
    goalZh: "點餐、問推薦菜、結帳",
    sceneZh: "你坐在餐廳裡，服務生拿著菜單走過來。你還沒決定吃什麼，想請他推薦招牌菜。",
    starters: [
      { en: "I need a few more minutes. What do you recommend?", zh: "我需要再看一下。你推薦什麼？" },
      { en: "A table by the window, please. What's good here?", zh: "請給我靠窗的位子。這裡什麼好吃？" },
      { en: "No, I haven't. What pasta do you recommend?", zh: "還沒吃過。你推薦哪種義大利麵？" },
    ],
    openingEn: "Good evening! Are you ready to order, or do you need a few more minutes?",
    openingZh: "晚安！可以點餐了嗎，還是需要再看一下菜單？",
    altOpenings: [
      { en: "Welcome! Would you like a table by the window?", zh: "歡迎光臨！想要靠窗的位子嗎？" },
      { en: "Hi there! Have you tried our pasta before? I can recommend something.", zh: "你好！你吃過我們的義大利麵嗎？我可以推薦。" },
    ],
    emoji: "🍽️",
  },
  {
    id: "directions",
    titleEn: "Asking for Directions",
    titleZh: "問路",
    goalZh: "問車站怎麼走、要多久",
    sceneZh: "你在陌生城市的街口，手機沒電了，找不到車站。一位路人看你很困惑，主動停下來問你。",
    starters: [
      { en: "Yes, please. How can I get to the station?", zh: "好啊，謝謝。請問車站怎麼走？" },
      { en: "Yes! I'm looking for the station. Is it far?", zh: "對！我在找車站。離這裡遠嗎？" },
      { en: "I'm going to the station. Which way should I go?", zh: "我要去車站。應該往哪邊走？" },
    ],
    openingEn: "You look a bit lost. Can I help you find something?",
    openingZh: "你看起來有點迷路，需要幫忙找地方嗎？",
    altOpenings: [
      { en: "Excuse me, are you looking for the station? It's not far from here.", zh: "不好意思，你在找車站嗎？離這裡不遠。" },
      { en: "Hi! Do you need help with directions? Where are you going?", zh: "嗨！需要幫忙指路嗎？你要去哪裡？" },
    ],
    emoji: "🧭",
  },
  {
    id: "airport",
    titleEn: "At the Airport",
    titleZh: "機場櫃檯",
    goalZh: "報到、託運行李、選座位",
    sceneZh: "你在機場報到櫃檯前，地勤人員伸手跟你要護照。你要託運一個行李箱，也想選靠窗座位。",
    starters: [
      { en: "Here you are. Can I have a window seat, please?", zh: "給您。請問可以給我靠窗座位嗎？" },
      { en: "I'm flying to Milan today. Here is my passport.", zh: "我今天要飛米蘭，這是我的護照。" },
      { en: "Yes, one bag to check in, please.", zh: "有，一件行李要託運，謝謝。" },
    ],
    openingEn: "Hello! May I see your passport and booking reference, please?",
    openingZh: "您好！請給我您的護照和訂位代號。",
    altOpenings: [
      { en: "Good morning. Where are you flying to today?", zh: "早安。你今天要飛去哪裡？" },
      { en: "Hello! Do you have any bags to check in?", zh: "您好！有行李要託運嗎？" },
    ],
    emoji: "✈️",
  },
  {
    id: "shopping",
    titleEn: "Shopping for Clothes",
    titleZh: "買衣服",
    goalZh: "問尺寸、試穿、問價格",
    sceneZh: "你在服飾店試穿一件外套，店員說很合身。你想問價錢，再決定要不要買。",
    starters: [
      { en: "Thank you! How much is it?", zh: "謝謝！請問多少錢？" },
      { en: "I like the blue one. Can I try a medium?", zh: "我喜歡藍色的。可以試穿 M 號嗎？" },
      { en: "It's for myself. Do you have this in a larger size?", zh: "我自己穿的。這件有大一點的尺寸嗎？" },
    ],
    openingEn: "Hi! Let me know if you need a different size or color.",
    openingZh: "你好！需要其他尺寸或顏色再跟我說。",
    altOpenings: [
      { en: "Hi! That shirt comes in three colors. Which one do you like?", zh: "嗨！那件襯衫有三種顏色，你喜歡哪一種？" },
      { en: "Welcome! Are you looking for something for yourself or a gift?", zh: "歡迎光臨！你在找自己的，還是要送人的禮物？" },
    ],
    emoji: "👕",
  },
  {
    id: "smalltalk",
    titleEn: "Small Talk",
    titleZh: "朋友閒聊",
    goalZh: "聊週末、旅行和興趣",
    sceneZh: "你在咖啡店巧遇很久沒見的朋友，他開心地跟你打招呼，問你最近過得如何。",
    starters: [
      { en: "It was great! I went hiking with my friends.", zh: "很棒！我跟朋友去爬山。" },
      { en: "I've been busy with work, but I'm doing well. How about you?", zh: "工作很忙，但我過得不錯。你呢？" },
      { en: "The trip was amazing! I visited many beautiful places.", zh: "旅行超棒的！我去了很多漂亮的地方。" },
    ],
    openingEn: "Hey! It's been a while. How was your weekend?",
    openingZh: "嘿！好久不見，週末過得如何？",
    altOpenings: [
      { en: "Hey, long time no see! What have you been up to lately?", zh: "嘿，好久不見！你最近在忙什麼？" },
      { en: "Hi! I heard you went traveling. How was the trip?", zh: "嗨！聽說你去旅行了，玩得如何？" },
    ],
    emoji: "💬",
  },
  {
    id: "doctor",
    titleEn: "At the Pharmacy",
    titleZh: "藥局買藥",
    goalZh: "描述症狀，問怎麼吃藥",
    sceneZh: "你在藥局櫃檯前，喉嚨痛又一直咳嗽。藥師問你哪裡不舒服，你要描述症狀並問怎麼吃藥。",
    starters: [
      { en: "I have a sore throat and a cough. What medicine should I take?", zh: "我喉嚨痛又咳嗽。應該吃什麼藥？" },
      { en: "I feel tired and I have a headache. No fever, I think.", zh: "我覺得很累、頭痛。應該沒有發燒。" },
      { en: "My throat hurts. How often should I take the medicine?", zh: "我喉嚨痛。藥要多久吃一次？" },
    ],
    openingEn: "Hello, how can I help you today? Are you feeling unwell?",
    openingZh: "您好，今天需要什麼幫忙？身體不舒服嗎？",
    altOpenings: [
      { en: "Hello, how are you feeling today? Do you have a fever?", zh: "您好，你今天覺得怎麼樣？有發燒嗎？" },
      { en: "Hi there. What seems to be the problem today?", zh: "你好。今天哪裡不舒服？" },
    ],
    emoji: "💊",
  },
];

export interface TravelCategory {
  id: string;
  titleZh: string;
  emoji: string;
  phrases: { en: string; zh: string }[];
}

export const TRAVEL: TravelCategory[] = [
  {
    id: "basic",
    titleZh: "基本禮貌",
    emoji: "🙏",
    phrases: [
      { en: "Excuse me, do you speak English?", zh: "不好意思，你會說英文嗎？" },
      { en: "Could you speak more slowly, please?", zh: "可以說慢一點嗎？" },
      { en: "Sorry, I don't understand. Could you say that again?", zh: "抱歉我聽不懂，可以再說一次嗎？" },
      { en: "Thank you so much for your help.", zh: "非常謝謝你的幫忙。" },
      { en: "How do you say this in English?", zh: "這個用英文怎麼說？" },
    ],
  },
  {
    id: "transport",
    titleZh: "交通",
    emoji: "🚆",
    phrases: [
      { en: "How do I get to the city center from here?", zh: "從這裡怎麼去市中心？" },
      { en: "Which platform does the train to Milan leave from?", zh: "去米蘭的火車從幾號月台出發？" },
      { en: "I'd like a one-way ticket, please.", zh: "我要一張單程票。" },
      { en: "How long does it take to get there?", zh: "到那裡要多久？" },
      { en: "Could you drop me off here, please?", zh: "可以在這裡讓我下車嗎？" },
      { en: "Is this seat taken?", zh: "這個座位有人坐嗎？" },
    ],
  },
  {
    id: "hotel",
    titleZh: "住宿",
    emoji: "🛏️",
    phrases: [
      { en: "I have a reservation under the name Xiao.", zh: "我有訂房，名字是 Xiao。" },
      { en: "What time is breakfast served?", zh: "早餐幾點供應？" },
      { en: "Could I have a late check-out?", zh: "可以晚一點退房嗎？" },
      { en: "The air conditioning in my room isn't working.", zh: "我房間的冷氣壞了。" },
      { en: "Could I leave my luggage here until this evening?", zh: "行李可以寄放在這裡到今晚嗎？" },
    ],
  },
  {
    id: "food",
    titleZh: "餐廳",
    emoji: "🍝",
    phrases: [
      { en: "A table for two, please.", zh: "兩位，謝謝。" },
      { en: "What do you recommend?", zh: "你推薦什麼？" },
      { en: "I'm allergic to nuts. Does this contain any?", zh: "我對堅果過敏，這道菜有堅果嗎？" },
      { en: "Could we have the bill, please?", zh: "可以結帳嗎？" },
      { en: "That was delicious, thank you!", zh: "很好吃，謝謝！" },
      { en: "Is service included in the bill?", zh: "帳單有包含服務費嗎？" },
    ],
  },
  {
    id: "shopping",
    titleZh: "購物",
    emoji: "🛍️",
    phrases: [
      { en: "How much is this?", zh: "這個多少錢？" },
      { en: "Do you have this in a larger size?", zh: "有大一號的嗎？" },
      { en: "Can I try this on?", zh: "我可以試穿嗎？" },
      { en: "Do you accept credit cards?", zh: "可以刷卡嗎？" },
      { en: "I'd like to claim a tax refund, please.", zh: "我想辦退稅。" },
    ],
  },
  {
    id: "emergency",
    titleZh: "緊急狀況",
    emoji: "🆘",
    phrases: [
      { en: "I need help.", zh: "我需要幫忙。" },
      { en: "Call an ambulance, please.", zh: "請叫救護車。" },
      { en: "I lost my passport.", zh: "我護照弄丟了。" },
      { en: "I feel sick.", zh: "我覺得不舒服。" },
      { en: "Where is the hospital?", zh: "醫院在哪裡？" },
    ],
  },
];

// ---------------- Game worlds & levels ----------------

export interface GameWord {
  en: string;
  zh: string;
  example: string;
}

export interface GameLevel {
  id: string;
  titleZh: string;
  titleEn: string;
  emoji: string;
  boss?: boolean;
  words: GameWord[];
}

export interface GameWorld {
  id: string;
  titleZh: string;
  titleEn: string;
  emoji: string;
  color: string;
  levels: GameLevel[];
}

const w = (en: string, zh: string, example: string): GameWord => ({ en, zh, example });

export const GAME_WORLDS: GameWorld[] = [
  {
    id: "village",
    titleZh: "實用短句",
    titleEn: "Practical Sentences",
    emoji: "🏡",
    color: "#58cc02",
    levels: [
      {
        id: "greet",
        titleZh: "打招呼",
        titleEn: "Greetings",
        emoji: "👋",
        words: [
          w("hello", "你好", "Hello, nice to meet you!"),
          w("thanks", "謝謝", "Thanks for your help."),
          w("please", "請", "Water, please."),
          w("sorry", "抱歉", "Sorry, I'm late."),
          w("goodbye", "再見", "Goodbye, see you tomorrow."),
          w("welcome", "歡迎", "Welcome to our home."),
          w("excuse me", "不好意思（借過／請問）", "Excuse me, where is the station?"),
          w("of course", "當然", "Of course, I'd love to!"),
        ],
      },
      {
        id: "coffee",
        titleZh: "咖啡小店",
        titleEn: "Coffee Shop",
        emoji: "☕",
        words: [
          w("coffee", "咖啡", "I drink coffee every morning."),
          w("milk", "牛奶", "Coffee with milk, please."),
          w("sugar", "糖", "No sugar, thanks."),
          w("hot", "熱的", "Be careful, it's hot."),
          w("iced", "冰的", "I'd like an iced latte."),
          w("large", "大杯的", "A large coffee, please."),
          w("to go", "外帶", "One latte to go."),
          w("delicious", "美味的", "This cake is delicious!"),
        ],
      },
      {
        id: "food",
        titleZh: "美食街",
        titleEn: "Food Street",
        emoji: "🍔",
        words: [
          w("hungry", "餓的", "I'm so hungry."),
          w("breakfast", "早餐", "Breakfast is at seven."),
          w("menu", "菜單", "Can I see the menu?"),
          w("bill", "帳單", "Could we have the bill?"),
          w("spicy", "辣的", "Is this dish spicy?"),
          w("fresh", "新鮮的", "The fish is very fresh."),
          w("order", "點餐", "Are you ready to order?"),
          w("dessert", "甜點", "Let's share a dessert."),
        ],
      },
      {
        id: "boss-village",
        titleZh: "村長的考驗",
        titleEn: "Village Boss",
        emoji: "👹",
        boss: true,
        words: [
          w("morning", "早上", "Good morning, everyone!"),
          w("friend", "朋友", "She is my best friend."),
          w("happy", "開心的", "You look happy today."),
          w("tired", "累的", "I'm tired after work."),
          w("busy", "忙碌的", "Sorry, I'm busy now."),
          w("ready", "準備好的", "Are you ready to go?"),
          w("again", "再一次", "Can you say that again?"),
          w("slowly", "慢慢地", "Please speak slowly."),
        ],
      },
    ],
  },
  {
    id: "travel",
    titleZh: "旅遊與過去式",
    titleEn: "Travel & Past Tense",
    emoji: "🗺️",
    color: "#1cb0f6",
    levels: [
      {
        id: "airport",
        titleZh: "機場大廳",
        titleEn: "At the Airport",
        emoji: "✈️",
        words: [
          w("passport", "護照", "May I see your passport?"),
          w("ticket", "票", "I bought a ticket online."),
          w("luggage", "行李", "My luggage is heavy."),
          w("flight", "航班", "Our flight leaves at nine."),
          w("gate", "登機門", "Gate 12 is over there."),
          w("seat", "座位", "I'd like a window seat."),
          w("delayed", "延誤的", "The flight is delayed."),
          w("arrive", "抵達", "We arrive at noon."),
        ],
      },
      {
        id: "hotel",
        titleZh: "飯店城堡",
        titleEn: "Hotel Castle",
        emoji: "🏰",
        words: [
          w("reservation", "訂房／預約", "I have a reservation."),
          w("room", "房間", "The room is very quiet."),
          w("key", "鑰匙", "Here is your room key."),
          w("towel", "毛巾", "Could I have another towel?"),
          w("shower", "淋浴", "The shower isn't working."),
          w("quiet", "安靜的", "A quiet room, please."),
          w("check out", "退房", "What time is check out?"),
          w("view", "景色", "The view is amazing."),
        ],
      },
      {
        id: "city",
        titleZh: "城市探險",
        titleEn: "City Adventure",
        emoji: "🏙️",
        words: [
          w("station", "車站", "The station is near here."),
          w("map", "地圖", "Let me check the map."),
          w("bridge", "橋", "Cross the bridge and turn left."),
          w("museum", "博物館", "The museum opens at ten."),
          w("market", "市場", "The night market is crowded."),
          w("corner", "轉角", "It's on the corner."),
          w("straight", "直走", "Go straight for two blocks."),
          w("nearby", "附近的", "Is there a pharmacy nearby?"),
        ],
      },
      {
        id: "boss-travel",
        titleZh: "海關巨龍",
        titleEn: "Customs Dragon",
        emoji: "🐲",
        boss: true,
        words: [
          w("journey", "旅程", "Have a safe journey!"),
          w("souvenir", "紀念品", "I bought a souvenir for you."),
          w("camera", "相機", "I forgot my camera."),
          w("weather", "天氣", "The weather is perfect today."),
          w("beach", "海灘", "Let's go to the beach."),
          w("mountain", "山", "We climbed the mountain."),
          w("island", "島嶼", "This island is beautiful."),
          w("sunset", "日落", "The sunset was unforgettable."),
        ],
      },
    ],
  },
  {
    id: "life",
    titleZh: "慢慢進階",
    titleEn: "Level Up Slowly",
    emoji: "👑",
    color: "#ce82ff",
    levels: [
      {
        id: "shopping",
        titleZh: "購物市集",
        titleEn: "Shopping Market",
        emoji: "🛍️",
        words: [
          w("price", "價格", "What's the price of this?"),
          w("cheap", "便宜的", "This bag is cheap."),
          w("expensive", "貴的", "That watch is expensive."),
          w("size", "尺寸", "Do you have a bigger size?"),
          w("discount", "折扣", "Is there a discount today?"),
          w("cash", "現金", "I'll pay in cash."),
          w("card", "卡片（信用卡）", "Can I pay by card?"),
          w("gift", "禮物", "It's a gift for my mom."),
        ],
      },
      {
        id: "health",
        titleZh: "健康小屋",
        titleEn: "Health Cottage",
        emoji: "💊",
        words: [
          w("headache", "頭痛", "I have a headache."),
          w("fever", "發燒", "He has a high fever."),
          w("medicine", "藥", "Take this medicine twice a day."),
          w("doctor", "醫生", "You should see a doctor."),
          w("rest", "休息", "You need some rest."),
          w("water", "水", "Drink more water."),
          w("healthy", "健康的", "Vegetables are healthy."),
          w("exercise", "運動", "I exercise every day."),
        ],
      },
      {
        id: "work",
        titleZh: "工作塔樓",
        titleEn: "Work Tower",
        emoji: "💼",
        words: [
          w("meeting", "會議", "The meeting starts at ten."),
          w("email", "電子郵件", "I'll send you an email."),
          w("deadline", "截止期限", "The deadline is Friday."),
          w("team", "團隊", "Our team is small but strong."),
          w("idea", "想法", "That's a great idea!"),
          w("project", "專案", "This project is almost done."),
          w("office", "辦公室", "She works in an office."),
          w("schedule", "行程表", "My schedule is full today."),
        ],
      },
      {
        id: "boss-life",
        titleZh: "國王的挑戰",
        titleEn: "King's Challenge",
        emoji: "🤴",
        boss: true,
        words: [
          w("believe", "相信", "I believe in you."),
          w("challenge", "挑戰", "This is a big challenge."),
          w("brave", "勇敢的", "Be brave and try again."),
          w("dream", "夢想", "Follow your dream."),
          w("future", "未來", "The future looks bright."),
          w("success", "成功", "Hard work brings success."),
          w("proud", "驕傲的", "I'm proud of you."),
          w("winner", "贏家", "You are the winner!"),
        ],
      },
    ],
  },
];

export const ALL_LEVELS: GameLevel[] = GAME_WORLDS.flatMap((world) => world.levels);
export const ALL_WORDS: GameWord[] = ALL_LEVELS.flatMap((level) => level.words);

// ---------------- sequential route (stages) ----------------
// One fixed path: the system decides what to practice next. Stage kinds mix
// vocabulary, listening/shadowing, conversation and travel phrases, with
// difficulty rising world by world. A stage unlocks when the previous one
// is cleared.

export type StageKind =
  | "sentences"
  | "words"
  | "listen"
  | "chat"
  | "travel"
  | "review"
  | "match"
  | "speed"
  | "boss";

export interface Stage {
  id: string;
  worldId: string;
  kind: StageKind;
  titleZh: string;
  emoji: string;
  descZh: string;
  levelId?: string;
  scenarioId?: string;
  travelCategoryId?: string;
  sentenceSetId?: string;
  // Generated endless-route stages carry their content inline.
  sentenceItems?: SentenceItem[];
  wordLevel?: GameLevel;
  listenPhrases?: { en: string; zh: string }[];
  travelPhrases?: { en: string; zh: string }[];
}

export const STAGE_KIND_LABEL: Record<StageKind, string> = {
  sentences: "短句關",
  words: "單字關",
  listen: "聽力關",
  chat: "對話關",
  travel: "旅遊句關",
  review: "複習關",
  match: "配對關",
  speed: "限時關",
  boss: "Boss 關",
};

export const STAGES: Stage[] = [
  // 世界一：實用短句 — be 動詞/現在式 → want/would like → 實用問句
  { id: "be-present", worldId: "village", kind: "sentences", titleZh: "我是什麼人", emoji: "🙋", descZh: "I am / You are / She is 短句，先看中文再選答", sentenceSetId: "be-present" },
  { id: "want", worldId: "village", kind: "sentences", titleZh: "我想要…", emoji: "☕", descZh: "I want / I would like 點餐購物都用得到", sentenceSetId: "want" },
  { id: "listen-basic", worldId: "village", kind: "listen", titleZh: "聽懂實用問句", emoji: "🎧", descZh: "慢速短句聽力，聽不懂可以按慢速再聽", travelCategoryId: "basic" },
  { id: "chat-coffee", worldId: "village", kind: "chat", titleZh: "咖啡店實戰", emoji: "💬", descZh: "情景：咖啡店點餐，說一句合適的英文就完成", scenarioId: "coffee" },
  { id: "questions", worldId: "village", kind: "sentences", titleZh: "實用問句", emoji: "❓", descZh: "How much / Where is / Could you 一句一句學", sentenceSetId: "questions" },
  { id: "boss-village", worldId: "village", kind: "boss", titleZh: "短句村長", emoji: "👹", descZh: "打敗 Boss，複習實用短句的單字", levelId: "boss-village" },
  // 世界二：旅遊與過去式 — 旅遊單字/對話，過去式用句子帶
  { id: "airport", worldId: "travel", kind: "words", titleZh: "機場大廳", emoji: "✈️", descZh: "報到、行李、登機門的單字", levelId: "airport" },
  { id: "listen-transport", worldId: "travel", kind: "listen", titleZh: "聽懂交通句", emoji: "🚆", descZh: "慢速短句：問路與搭車", travelCategoryId: "transport" },
  { id: "hotel", worldId: "travel", kind: "words", titleZh: "飯店城堡", emoji: "🏰", descZh: "入住飯店會用到的單字", levelId: "hotel" },
  { id: "chat-hotel", worldId: "travel", kind: "chat", titleZh: "飯店入住實戰", emoji: "🛎️", descZh: "情景：飯店櫃檯入住，說一句合適的英文就完成", scenarioId: "hotel" },
  { id: "past-1", worldId: "travel", kind: "sentences", titleZh: "昨天去了…", emoji: "🕰️", descZh: "went / ate / saw 用整句記住，不講文法規則", sentenceSetId: "past-1" },
  { id: "review-1", worldId: "travel", kind: "review", titleZh: "單字複習站", emoji: "📖", descZh: "複習單字本裡到期的單字，鞏固記憶" },
  { id: "boss-travel", worldId: "travel", kind: "boss", titleZh: "海關巨龍", emoji: "🐲", descZh: "打敗巨龍，複習旅遊內容", levelId: "boss-travel" },
  // 世界三：慢慢進階 — 購物、already、健康、緊急
  { id: "shopping", worldId: "life", kind: "words", titleZh: "購物市集", emoji: "🛍️", descZh: "價格、尺寸、折扣的單字", levelId: "shopping" },
  { id: "chat-shopping", worldId: "life", kind: "chat", titleZh: "買衣服實戰", emoji: "👕", descZh: "情景：服飾店試穿外套，問價錢決定買不買", scenarioId: "shopping" },
  { id: "already", worldId: "life", kind: "sentences", titleZh: "已經吃過了", emoji: "✅", descZh: "already 的句子慢慢來，一句一句看懂", sentenceSetId: "already" },
  { id: "health", worldId: "life", kind: "words", titleZh: "健康小屋", emoji: "💊", descZh: "身體不舒服時要會說的單字", levelId: "health" },
  { id: "travel-emergency", worldId: "life", kind: "travel", titleZh: "緊急狀況句", emoji: "🆘", descZh: "收集緊急時救命的短句", travelCategoryId: "emergency" },
  { id: "speed", worldId: "life", kind: "speed", titleZh: "輕鬆挑戰", emoji: "⚡", descZh: "90 秒慢慢答，答對 9 題拿 3 星" },
  { id: "boss-life", worldId: "life", kind: "boss", titleZh: "國王的挑戰", emoji: "🤴", descZh: "最終 Boss，證明你的英文實力", levelId: "boss-life" },
];

// Very short sentences for listening stages: teach first, then listen & choose.
export const SHORT_LISTEN: Record<string, { en: string; zh: string }[]> = {
  basic: [
    { en: "How much is this?", zh: "這個多少錢？" },
    { en: "Where is the station?", zh: "車站在哪裡？" },
    { en: "Could you help me, please?", zh: "可以幫我嗎？" },
    { en: "I would like a coffee, please.", zh: "我想要一杯咖啡。" },
    { en: "Thank you very much.", zh: "非常謝謝你。" },
    { en: "I am very hungry.", zh: "我很餓。" },
  ],
  transport: [
    { en: "Where is the station?", zh: "車站在哪裡？" },
    { en: "Turn left.", zh: "左轉。" },
    { en: "Go straight.", zh: "直走。" },
    { en: "One ticket, please.", zh: "一張票，謝謝。" },
    { en: "How much is it?", zh: "多少錢？" },
    { en: "Stop here, please.", zh: "請在這裡停。" },
  ],
};

// ---------------- placement test ----------------
// Short, low-pressure: questions get harder one by one and the test stops at
// the first wrong answer or "不會", so nobody sits through questions that are
// too hard. The result decides where on the route to start.

export interface PlacementQuestion {
  promptZh: string;
  promptEn?: string;
  audioText?: string;
  options: string[];
  answer: string;
  explainZh: string;
}

export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  {
    promptZh: "「hello」是什麼意思？",
    promptEn: "hello",
    options: ["你好", "再見", "謝謝"],
    answer: "你好",
    explainZh: "hello = 你好",
  },
  {
    promptZh: "「謝謝」用英文怎麼說？",
    options: ["please", "thank you", "sorry"],
    answer: "thank you",
    explainZh: "thank you = 謝謝",
  },
  {
    promptZh: "聽聽看，你聽到哪個單字？",
    audioText: "coffee",
    options: ["咖啡", "牛奶", "水"],
    answer: "咖啡",
    explainZh: "coffee = 咖啡",
  },
  {
    promptZh: "「水」用英文怎麼說？",
    options: ["milk", "water", "tea"],
    answer: "water",
    explainZh: "water = 水",
  },
  {
    promptZh: "這句話是什麼意思？",
    promptEn: "Where is the station?",
    options: ["車站在哪裡？", "車票多少錢？", "幾點開車？"],
    answer: "車站在哪裡？",
    explainZh: "Where is the station? = 車站在哪裡？",
  },
  {
    promptZh: "選出正確的單字填入空格",
    promptEn: "I ___ a student.",
    options: ["am", "is", "are"],
    answer: "am",
    explainZh: "I am a student. = 我是學生",
  },
  {
    promptZh: "這句話是什麼意思？",
    promptEn: "Could I have the bill, please?",
    options: ["可以結帳嗎？", "可以看菜單嗎？", "可以刷卡嗎？"],
    answer: "可以結帳嗎？",
    explainZh: "Could I have the bill, please? = 可以結帳嗎？",
  },
  {
    promptZh: "「reservation」是什麼意思？",
    promptEn: "reservation",
    options: ["訂房／預約", "行李", "鑰匙"],
    answer: "訂房／預約",
    explainZh: "reservation = 訂房／預約",
  },
];

export interface PlacementTier {
  tier: number;
  emoji: string;
  titleZh: string;
  descZh: string;
  /** Index into STAGES where the route starts for this tier. */
  startIndex: number;
}

export const PLACEMENT_TIERS: PlacementTier[] = [
  {
    tier: 0,
    emoji: "🌱",
    titleZh: "從零開始",
    descZh: "沒關係，我們從最簡單的短句開始，一次學一點點就好。",
    startIndex: 0,
  },
  {
    tier: 1,
    emoji: "🌿",
    titleZh: "基礎入門",
    descZh: "你已經會一些最常見的單字了，我們從實用短句慢慢練起。",
    startIndex: 0,
  },
  {
    tier: 2,
    emoji: "🌳",
    titleZh: "日常可用",
    descZh: "日常和旅遊短句你看得懂，我們從實用短句開始，時態之後用句子慢慢帶。",
    startIndex: 0,
  },
  {
    tier: 3,
    emoji: "🧭",
    titleZh: "旅遊能手",
    descZh: "出國需要的英文你大多會了。路線還是一關一關走，題目會稍微加難。",
    startIndex: 0,
  },
  {
    tier: 4,
    emoji: "👑",
    titleZh: "進階挑戰",
    descZh: "你的英文已經很不錯了。路線還是一關一關走，題目會用進階難度。",
    startIndex: 0,
  },
];

export function tierForCorrect(correct: number): PlacementTier {
  if (correct >= 8) return PLACEMENT_TIERS[4] ?? PLACEMENT_TIERS[0]!;
  if (correct >= 6) return PLACEMENT_TIERS[3] ?? PLACEMENT_TIERS[0]!;
  if (correct >= 4) return PLACEMENT_TIERS[2] ?? PLACEMENT_TIERS[0]!;
  if (correct >= 2) return PLACEMENT_TIERS[1] ?? PLACEMENT_TIERS[0]!;
  return PLACEMENT_TIERS[0]!;
}

// Short-sentence sets: teach the whole sentence with Chinese first, then
// choose-answer / fill-the-blank. Tense is carried by sentences, not rules.
export interface SentenceItem {
  en: string;
  zh: string;
  blankWord?: string;
  noteZh?: string;
}

export const SENTENCE_SETS: Record<string, SentenceItem[]> = {
  "be-present": [
    { en: "I am hungry.", zh: "我餓了。", blankWord: "am", noteZh: "I am = 我是／我很…" },
    { en: "You are kind.", zh: "你人很好。", blankWord: "are", noteZh: "You are = 你是" },
    { en: "She is my friend.", zh: "她是我的朋友。", blankWord: "is", noteZh: "She is = 她是" },
    { en: "We are ready.", zh: "我們準備好了。", blankWord: "are" },
    { en: "It is hot today.", zh: "今天很熱。", blankWord: "is" },
    { en: "I am from Taiwan.", zh: "我來自台灣。", blankWord: "am" },
  ],
  want: [
    { en: "I want water.", zh: "我想要水。", blankWord: "want", noteZh: "I want = 我想要" },
    { en: "I would like a coffee, please.", zh: "我想要一杯咖啡。", blankWord: "like", noteZh: "I would like = 我想要（比較有禮貌）" },
    { en: "I want to go home.", zh: "我想回家。", blankWord: "want" },
    { en: "Would you like tea?", zh: "你想要茶嗎？", blankWord: "like" },
    { en: "I would like the bill, please.", zh: "我想要結帳。", blankWord: "like" },
    { en: "I want a ticket.", zh: "我想要一張票。", blankWord: "want" },
  ],
  questions: [
    { en: "How much is this?", zh: "這個多少錢？", blankWord: "much", noteZh: "How much = 多少錢" },
    { en: "Where is the station?", zh: "車站在哪裡？", blankWord: "Where", noteZh: "Where is = …在哪裡" },
    { en: "Could you help me, please?", zh: "可以幫我嗎？", blankWord: "Could", noteZh: "Could you…? = 可以請你…嗎？" },
    { en: "Where is the bathroom?", zh: "廁所在哪裡？", blankWord: "Where" },
    { en: "How much is the ticket?", zh: "票多少錢？", blankWord: "much" },
    { en: "Could you speak slowly?", zh: "可以說慢一點嗎？", blankWord: "Could" },
  ],
  "past-1": [
    { en: "Yesterday I went to Taipei.", zh: "昨天我去了台北。", blankWord: "went", noteZh: "went 是 go 的過去式，記住整句就好" },
    { en: "I ate lunch at noon.", zh: "我中午吃了午餐。", blankWord: "ate", noteZh: "ate 是 eat 的過去式" },
    { en: "We saw a movie last night.", zh: "我們昨晚看了電影。", blankWord: "saw", noteZh: "saw 是 see 的過去式" },
    { en: "She went home early.", zh: "她很早就回家了。", blankWord: "went" },
    { en: "I ate noodles for dinner.", zh: "我晚餐吃了麵。", blankWord: "ate" },
    { en: "They saw the sunset.", zh: "他們看了日落。", blankWord: "saw" },
  ],
  already: [
    { en: "I have already eaten lunch.", zh: "我已經吃過午餐了。", blankWord: "already", noteZh: "already = 已經；eaten 是 eat 的另一種過去形，先記整句" },
    { en: "She has already left.", zh: "她已經離開了。", blankWord: "already" },
    { en: "We have already paid.", zh: "我們已經付過錢了。", blankWord: "already" },
    { en: "I have not eaten yet.", zh: "我還沒吃。", blankWord: "yet", noteZh: "not … yet = 還沒…" },
    { en: "Have you eaten yet?", zh: "你吃過了嗎？", blankWord: "yet" },
    { en: "He has already arrived.", zh: "他已經到了。", blankWord: "already" },
  ],
};

// Glosses for tappable words inside questions (tap a word, see Chinese).
export const WORD_GLOSS: Record<string, string> = {
  i: "我", you: "你", she: "她", he: "他", we: "我們", they: "他們", it: "它",
  am: "是（I 用）", is: "是（he/she/it 用）", are: "是（you/we/they 用）",
  hungry: "餓的", kind: "親切的", friend: "朋友", ready: "準備好的",
  hot: "熱的", today: "今天", from: "來自", taiwan: "台灣",
  want: "想要", would: "想要（有禮貌說法）", like: "想要／喜歡",
  water: "水", coffee: "咖啡", please: "請", go: "去", home: "家",
  tea: "茶", ticket: "票", bill: "帳單",
  how: "多少／如何", much: "多少", this: "這個", where: "哪裡",
  station: "車站", could: "可以（有禮貌）", help: "幫忙", me: "我",
  bathroom: "廁所", speak: "說", slowly: "慢慢地",
  yesterday: "昨天", went: "去了（go 的過去式）", ate: "吃了（eat 的過去式）",
  lunch: "午餐", noon: "中午", saw: "看了（see 的過去式）",
  movie: "電影", last: "上一個", night: "晚上", early: "早早地",
  noodles: "麵", dinner: "晚餐", sunset: "日落",
  have: "有", has: "已經（has left = 已經離開）",
  already: "已經", eaten: "吃過（eat 的過去分詞）", left: "離開了",
  paid: "付過錢了", not: "還沒／不", yet: "還沒（not yet）", arrived: "到了",
  thank: "謝謝", very: "非常", sorry: "抱歉", hello: "你好",
  turn: "轉", straight: "直走", stop: "停", here: "這裡", one: "一張／一個",
  need: "需要", call: "叫（打電話）", ambulance: "救護車",
  lost: "弄丟了", passport: "護照", feel: "覺得", sick: "不舒服",
  hospital: "醫院", table: "桌子", two: "兩位", recommend: "推薦",
  delicious: "好吃的", allergic: "過敏的", nuts: "堅果",
  a: "一個", an: "一個", the: "這個／那個", to: "到／去", at: "在", for: "為了／給",
  my: "我的", your: "你的",
  taipei: "台北",
  excuse: "不好意思（excuse me）",
  do: "做／（問句開頭）",
  english: "英文",
  more: "更多",
  "don't": "不",
  understand: "懂",
  say: "說",
  that: "那個",
  so: "非常／所以",
  in: "在…裡面",
  get: "得到／到達",
  city: "城市",
  center: "中心",
  which: "哪一個",
  platform: "月台",
  does: "（問句開頭）",
  milan: "米蘭",
  leave: "離開",
  "i'd": "我想要（I would）",
  oneway: "單程的",
  long: "長的／久的",
  take: "花（時間）／搭／拿",
  there: "那裡",
  drop: "放下",
  off: "下（車）／離開",
  taken: "有人坐了／被拿走了",
  under: "在…底下",
  name: "名字",
  what: "什麼",
  time: "時間",
  served: "供應",
  late: "晚的",
  checkout: "退房",
  air: "空氣",
  conditioning: "空調（air conditioning）",
  "isn't": "不是／沒有",
  working: "運作中／工作中",
  until: "直到",
  evening: "傍晚／晚上",
  "i'm": "我是（I am）",
  contain: "含有",
  any: "任何",
  was: "是（過去式）",
  service: "服務／服務費",
  included: "包含在內的",
  larger: "更大的",
  can: "可以／能",
  try: "試",
  on: "在…上面",
  accept: "接受",
  credit: "信用（credit card = 信用卡）",
  cards: "卡片",
  claim: "申請",
  tax: "稅",
  refund: "退款",
  up: "起來／往上",
  seven: "七",
  eat: "吃",
  by: "搭（交通工具）／在…旁邊",
  tonight: "今晚",
  good: "好的",
  little: "一點點／小的",
  see: "看見",
  nice: "很棒的",
  day: "一天",
  now: "現在",
  leaves: "出發／離開",
  nine: "九",
  sent: "寄了（send 的過去式）",
  six: "六",
  slow: "慢的",
  let: "讓",
  us: "我們",
  start: "開始",
  play: "玩",
  games: "遊戲",
  sunday: "星期天",
  will: "會／將要",
  strong: "強的",
  summer: "夏天",
  teacher: "老師",
  family: "家人",
  meet: "認識／見面",
  heavy: "重的",
  our: "我們的",
  of: "…的",
  course: "當然（of course）",
  drink: "喝",
  every: "每一個",
  with: "和…一起／加",
  no: "不／沒有",
  be: "是／要",
  careful: "小心的",
  "it's": "它是（it is）",
  latte: "拿鐵",
  cake: "蛋糕",
  dish: "菜／盤子",
  fish: "魚",
  "let's": "我們一起…吧",
  share: "分享",
  everyone: "大家",
  best: "最好的",
  look: "看起來／看",
  after: "在…之後",
  may: "可以（有禮貌）",
  bought: "買了（buy 的過去式）",
  online: "在網路上",
  over: "在…那邊",
  window: "窗戶",
  another: "另一個",
  check: "檢查（check out = 退房）",
  out: "出去",
  amazing: "很驚人的",
  cross: "穿越",
  and: "和",
  opens: "開門",
  ten: "十",
  crowded: "擁擠的",
  blocks: "街區",
  pharmacy: "藥局",
  safe: "安全的",
  forgot: "忘了（forget 的過去式）",
  perfect: "完美的",
  climbed: "爬了（climb 的過去式）",
  beautiful: "美麗的",
  unforgettable: "難忘的",
  "what's": "什麼是（what is）",
  watch: "手錶",
  bigger: "更大的",
  "i'll": "我會（I will）",
  pay: "付錢",
  mom: "媽媽",
  high: "高的",
  twice: "兩次",
  should: "應該",
  some: "一些",
  vegetables: "蔬菜",
  starts: "開始",
  send: "寄",
  friday: "星期五",
  small: "小的",
  but: "但是",
  "that's": "那是（that is）",
  great: "很棒的",
  almost: "幾乎",
  done: "完成的",
  works: "工作",
  full: "滿的",
  big: "大的",
  follow: "跟隨",
  looks: "看起來",
  bright: "明亮的",
  hard: "努力的／困難的",
  brings: "帶來",
  student: "學生",
  week: "週",
  eight: "八",
  hours: "小時",
  these: "這些",
  soup: "湯",
  coming: "來了",
  tall: "高的",
  friendly: "友善的",
  penguins: "企鵝",
  cannot: "不能",
  monkey: "猴子",
  birds: "鳥",
  pet: "寵物／摸",
  cute: "可愛的",
  cats: "貓",
  dogs: "狗",
  sleeping: "正在睡覺",
  animals: "動物",
  live: "住／生活",
  ducks: "鴨子",
  add: "加",
  tomato: "番茄",
  hands: "手",
  first: "第一／先",
  sharp: "銳利的",
  smells: "聞起來",
  who: "誰",
  dishes: "碗盤",
  eggs: "蛋",
  onion: "洋蔥",
  put: "放",
  pan: "平底鍋",
  closes: "關門",
  know: "知道",
  mean: "意思是",
  spell: "拼字",
  learning: "正在學",
  finished: "完成了",
  new: "新的",
  his: "他的",
  old: "老的／舊的",
  blue: "藍色",
  walked: "走路（過去式）",
  must: "必須",
  place: "地方",
  outside: "外面",
  pick: "摘／選",
  flowers: "花",
  nature: "大自然",
  mars: "火星",
  red: "紅色",
  travels: "行進／旅行",
  stars: "星星",
  life: "生命／生活",
  goes: "去／運行",
  around: "圍繞",
  people: "人們",
  low: "低的",
  did: "做了（過去式問句開頭）",
  too: "太／也",
  app: "應用程式",
  wifi: "無線網路",
  got: "得到了",
  broken: "壞掉的",
  runs: "跑",
  throw: "丟",
  sports: "運動",
  break: "休息／打破",
  winning: "正在贏",
  okay: "可以／沒事",
  makes: "使／做",
  why: "為什麼",
  about: "關於／大約",
  trip: "旅行",
  breath: "呼吸",
  stay: "停留／保持",
  worry: "擔心",
  better: "更好的",
  cheer: "打氣",
  baby: "寶寶",
  luck: "運氣",
  looking: "正在看／找",
  when: "什麼時候",
  year: "年",
  friends: "朋友",
  food: "食物",
  inviting: "邀請",
  together: "一起",
  come: "來",
  make: "做／使",
  yourself: "你自己",
  switch: "開關",
  someone: "某人",
  soft: "柔軟的",
  umbrellas: "雨傘",
  month: "月",
  closed: "沒開的／關著的",
  just: "只是",
  keep: "保留",
  change: "零錢／改變",
  fruit: "水果",
  found: "找到了",
  octopus: "章魚",
  three: "三",
  hearts: "心臟",
  its: "它的",
  blood: "血",
  takes: "花費（時間）",
  minutes: "分鐘",
  reach: "到達",
  as: "像／當作",
  ago: "以前",
  bubble: "泡泡（bubble tea = 珍珠奶茶）",
  started: "開始了",
  s: "年代",
  all: "全部",
  world: "世界",
  science: "科學",
  banana: "香蕉",
  berry: "漿果",
  strawberry: "草莓",
  whale: "鯨魚",
  largest: "最大的",
  animal: "動物",
  thirty: "三十",
  meters: "公尺",
  venus: "金星",
  turns: "轉動",
  longer: "更長的",
  than: "比",
  many: "很多",
  mountains: "高山",
  them: "它們／他們",
  mobile: "可移動的",
  weighed: "重達（過去式）",
  kilogram: "公斤",
  desert: "沙漠",
  dry: "乾燥的",
  antarctica: "南極洲",
  adult: "成人",
  bones: "骨頭",
  because: "因為",
  later: "之後",
  chose: "選了（choose 的過去式）",
  sign: "符號",
  addresses: "地址",
  butterflies: "蝴蝶",
  their: "他們的／牠們的",
  feet: "腳",
  helps: "幫助",
  find: "找到",
  plant: "植物",
  quick: "敏捷的",
  brown: "棕色",
  fox: "狐狸",
  jumps: "跳",
  lazy: "懶惰的",
  sentence: "句子",
  uses: "使用",
  letter: "字母／信",
  lightning: "閃電",
  hotter: "更熱的",
  surface: "表面",
  eiffel: "艾菲爾",
  tower: "塔",
  made: "做成的",
  iron: "鐵",
  grows: "生長／變長",
  heat: "熱",
  taller: "更高的",
  koalas: "無尾熊",
  twenty: "二十",
  gives: "給",
  energy: "能量",
  covers: "覆蓋",
  most: "大部分",
  salty: "鹹的",
  website: "網站",
  explained: "說明了",
  wide: "寬的",
  web: "網",
  hummingbird: "蜂鳥",
  backward: "向後",
  jupiter: "木星",
  biggest: "最大的",
  only: "只有",
  heart: "心臟",
  beats: "跳動",
  times: "次",
  never: "從不",
  russia: "俄羅斯",
  country: "國家",
  eleven: "十一",
  zones: "區域",
  mexico: "墨西哥",
  drank: "喝了（drink 的過去式）",
  chocolate: "巧克力",
  bitter: "苦的",
  footprints: "腳印",
  tallest: "最高的",
  trees: "樹",
  california: "加州",
  canada: "加拿大",
  lakes: "湖",
  other: "其他的",
  dot: "點",
  tittle: "i 上面的小點",
  olympic: "奧運的",
  flag: "旗子",
  five: "五",
  rings: "圓環",
  show: "表示／展示",
  parts: "部分",
  polar: "極地的（polar bear = 北極熊）",
  bears: "熊",
  north: "北方",
  south: "南方",
  wall: "牆",
  true: "真的",
  narrow: "窄的",
  mount: "山（用於山名）",
  everest: "聖母峰",
  highest: "最高的",
  still: "仍然",
  few: "幾個",
  millimeters: "公釐",
  honey: "蜂蜜",
  germs: "細菌",
  grow: "生長",
  easily: "容易地",
  keeps: "保存",
  solar: "太陽的（solar system = 太陽系）",
  system: "系統",
};

// ---------------- endless route: generated units after stage 20 ----------------
// The route never ends: after the first 20 stages, new units are generated
// deterministically from rotating theme pools (daily life, food, transport,
// work, hobbies, weather, family, travel). Each cycle through the themes
// rotates the subsets and mixes in review sentences/words from earlier
// material, so old words keep coming back (spaced review) while new words
// are always taught first. Difficulty rises slowly by cycle.

export interface ThemePool {
  id: string;
  titleZh: string;
  titleEn: string;
  emoji: string;
  color: string;
  words: GameWord[];
  sentences: SentenceItem[];
  phrases: { en: string; zh: string }[];
}

const snt = (
  en: string,
  zh: string,
  blankWord?: string,
  noteZh?: string,
): SentenceItem => ({ en, zh, blankWord, noteZh });

export const THEME_POOLS: ThemePool[] = [
  {
    id: "daily", titleZh: "日常生活", titleEn: "Daily Life", emoji: "🏠", color: "#1cb0f6",
    words: [
      w("morning", "早上", "I get up early in the morning."),
      w("breakfast", "早餐", "I eat breakfast at seven."),
      w("work", "工作", "I go to work by bus."),
      w("tired", "累的", "I am tired today."),
      w("busy", "忙的", "She is busy this week."),
      w("weekend", "週末", "I rest on the weekend."),
      w("sleep", "睡覺", "I sleep eight hours."),
      w("early", "早的", "The bus is early today."),
    ],
    sentences: [
      snt("I get up at seven.", "我七點起床。", "up", "get up = 起床"),
      snt("I eat breakfast at home.", "我在家吃早餐。", "breakfast"),
      snt("I go to work by bus.", "我搭公車上班。", "bus", "by bus = 搭公車"),
      snt("I am busy today.", "我今天很忙。", "busy"),
      snt("I sleep early tonight.", "我今晚早點睡。", "sleep"),
      snt("We rest on the weekend.", "我們週末休息。", "weekend"),
    ],
    phrases: [
      { en: "Good morning!", zh: "早安！" },
      { en: "I am a little tired.", zh: "我有點累。" },
      { en: "See you tomorrow.", zh: "明天見。" },
      { en: "Have a nice day!", zh: "祝你有美好的一天！" },
      { en: "I need to go now.", zh: "我現在要走了。" },
    ],
  },
  {
    id: "food", titleZh: "食物餐廳", titleEn: "Food & Restaurants", emoji: "🍜", color: "#ff9600",
    words: [
      w("rice", "飯", "I want rice, please."),
      w("noodles", "麵", "These noodles are delicious."),
      w("chicken", "雞肉", "I like chicken."),
      w("spicy", "辣的", "Is it spicy?"),
      w("sweet", "甜的", "The cake is sweet."),
      w("menu", "菜單", "Can I see the menu?"),
      w("hungry", "餓的", "I am very hungry."),
      w("delicious", "好吃的", "This soup is delicious."),
    ],
    sentences: [
      snt("I want rice, please.", "我想要飯，謝謝。", "rice"),
      snt("Is it spicy?", "這個辣嗎？", "spicy"),
      snt("Can I see the menu?", "可以看菜單嗎？", "menu", "Can I …? = 可以…嗎？"),
      snt("The noodles are delicious.", "這麵很好吃。", "delicious"),
      snt("I do not eat chicken.", "我不吃雞肉。", "chicken"),
      snt("A table for two, please.", "兩位，謝謝。", "table"),
    ],
    phrases: [
      { en: "A table for two, please.", zh: "兩位，謝謝。" },
      { en: "Can I see the menu?", zh: "可以看菜單嗎？" },
      { en: "Not spicy, please.", zh: "不要辣，謝謝。" },
      { en: "The bill, please.", zh: "結帳，謝謝。" },
      { en: "It is delicious!", zh: "很好吃！" },
    ],
  },
  {
    id: "transport", titleZh: "交通出行", titleEn: "Getting Around", emoji: "🚌", color: "#ce82ff",
    words: [
      w("bus", "公車", "The bus is coming."),
      w("train", "火車", "The train leaves at nine."),
      w("ticket", "票", "One ticket, please."),
      w("station", "車站", "Where is the station?"),
      w("left", "左邊", "Turn left here."),
      w("right", "右邊", "Turn right at the corner."),
      w("near", "近的", "It is near here."),
      w("far", "遠的", "Is it far from here?"),
    ],
    sentences: [
      snt("Where is the station?", "車站在哪裡？", "Where"),
      snt("The train leaves at nine.", "火車九點出發。", "leaves", "leaves = 出發"),
      snt("Turn left here.", "在這裡左轉。", "left"),
      snt("It is near here.", "就在這附近。", "near"),
      snt("One ticket, please.", "一張票，謝謝。", "ticket"),
      snt("Is it far from here?", "離這裡遠嗎？", "far"),
    ],
    phrases: [
      { en: "Where is the station?", zh: "車站在哪裡？" },
      { en: "One ticket, please.", zh: "一張票，謝謝。" },
      { en: "Turn left.", zh: "左轉。" },
      { en: "Go straight.", zh: "直走。" },
      { en: "Stop here, please.", zh: "請在這裡停。" },
    ],
  },
  {
    id: "work", titleZh: "工作會議", titleEn: "Work & Meetings", emoji: "💼", color: "#2b70c9",
    words: [
      w("meeting", "會議", "We have a meeting today."),
      w("email", "電子郵件", "I sent an email."),
      w("computer", "電腦", "My computer is slow."),
      w("office", "辦公室", "The office is near the station."),
      w("team", "團隊", "Our team is small."),
      w("finish", "完成", "I finish at six."),
      w("help", "幫忙", "Can you help me?"),
      w("question", "問題", "I have a question."),
    ],
    sentences: [
      snt("We have a meeting today.", "我們今天有會議。", "meeting"),
      snt("I sent an email.", "我寄了一封電子郵件。", "email", "sent 是 send 的過去式"),
      snt("I have a question.", "我有一個問題。", "question"),
      snt("Can you help me?", "你可以幫我嗎？", "help"),
      snt("I finish work at six.", "我六點下班。", "finish"),
      snt("My computer is slow.", "我的電腦很慢。", "computer"),
    ],
    phrases: [
      { en: "I have a question.", zh: "我有一個問題。" },
      { en: "Can you help me?", zh: "你可以幫我嗎？" },
      { en: "Let us start.", zh: "我們開始吧。" },
      { en: "Thank you for your time.", zh: "謝謝你的時間。" },
      { en: "See you at the meeting.", zh: "會議見。" },
    ],
  },
  {
    id: "hobby", titleZh: "興趣休閒", titleEn: "Hobbies", emoji: "🎸", color: "#ff6b9d",
    words: [
      w("music", "音樂", "I like music."),
      w("movie", "電影", "We saw a movie."),
      w("book", "書", "This book is good."),
      w("game", "遊戲", "I play games on Sunday."),
      w("photo", "照片", "Can I take a photo?"),
      w("walk", "散步", "I walk in the park."),
      w("park", "公園", "The park is beautiful."),
      w("fun", "好玩的", "It is fun!"),
    ],
    sentences: [
      snt("I like music.", "我喜歡音樂。", "music"),
      snt("We saw a movie last night.", "我們昨晚看了電影。", "movie"),
      snt("Can I take a photo?", "可以拍照嗎？", "photo", "take a photo = 拍照"),
      snt("I walk in the park.", "我在公園散步。", "park"),
      snt("This book is good.", "這本書很好。", "book"),
      snt("It is fun!", "很好玩！", "fun"),
    ],
    phrases: [
      { en: "I like music.", zh: "我喜歡音樂。" },
      { en: "Can I take a photo?", zh: "可以拍照嗎？" },
      { en: "It is fun!", zh: "很好玩！" },
      { en: "Let us go to the park.", zh: "我們去公園吧。" },
      { en: "I play games on Sunday.", zh: "我星期天玩遊戲。" },
    ],
  },
  {
    id: "weather", titleZh: "天氣季節", titleEn: "Weather", emoji: "🌤️", color: "#00b8a9",
    words: [
      w("rain", "下雨", "It will rain tomorrow."),
      w("sunny", "晴天的", "It is sunny today."),
      w("cold", "冷的", "It is cold today."),
      w("hot", "熱的", "It is hot in summer."),
      w("wind", "風", "The wind is strong."),
      w("umbrella", "雨傘", "I need an umbrella."),
      w("tomorrow", "明天", "See you tomorrow."),
      w("today", "今天", "I am busy today."),
    ],
    sentences: [
      snt("It is sunny today.", "今天是晴天。", "sunny"),
      snt("It will rain tomorrow.", "明天會下雨。", "rain", "will rain = 會下雨"),
      snt("It is cold today.", "今天很冷。", "cold"),
      snt("I need an umbrella.", "我需要一把雨傘。", "umbrella"),
      snt("The wind is strong.", "風很大。", "wind"),
      snt("It is hot in summer.", "夏天很熱。", "hot"),
    ],
    phrases: [
      { en: "It is sunny today.", zh: "今天是晴天。" },
      { en: "It will rain tomorrow.", zh: "明天會下雨。" },
      { en: "It is cold today.", zh: "今天很冷。" },
      { en: "I need an umbrella.", zh: "我需要一把雨傘。" },
      { en: "Have a nice day!", zh: "祝你有美好的一天！" },
    ],
  },
  {
    id: "family", titleZh: "家人朋友", titleEn: "Family & Friends", emoji: "👨‍👩‍👧", color: "#e8502f",
    words: [
      w("mother", "媽媽", "My mother is kind."),
      w("father", "爸爸", "My father works here."),
      w("friend", "朋友", "She is my friend."),
      w("brother", "哥哥／弟弟", "My brother is tall."),
      w("sister", "姊姊／妹妹", "My sister is a teacher."),
      w("home", "家", "I go home at six."),
      w("love", "愛／很喜歡", "I love my family."),
      w("happy", "開心的", "I am happy today."),
    ],
    sentences: [
      snt("She is my friend.", "她是我的朋友。", "friend"),
      snt("My mother is kind.", "我媽媽人很好。", "mother"),
      snt("I go home at six.", "我六點回家。", "home"),
      snt("I am happy today.", "我今天很開心。", "happy"),
      snt("My sister is a teacher.", "我姊姊是老師。", "sister"),
      snt("I love my family.", "我愛我的家人。", "family"),
    ],
    phrases: [
      { en: "She is my friend.", zh: "她是我的朋友。" },
      { en: "I am happy today.", zh: "我今天很開心。" },
      { en: "Nice to meet you.", zh: "很高興認識你。" },
      { en: "This is my brother.", zh: "這是我哥哥。" },
      { en: "I go home at six.", zh: "我六點回家。" },
    ],
  },
  {
    id: "travel2", titleZh: "旅行探索", titleEn: "Travel More", emoji: "🧳", color: "#58a700",
    words: [
      w("hotel", "飯店", "The hotel is near the station."),
      w("room", "房間", "My room is small."),
      w("key", "鑰匙", "Here is your key."),
      w("bag", "包包", "My bag is heavy."),
      w("map", "地圖", "Do you have a map?"),
      w("money", "錢", "How much money?"),
      w("passport", "護照", "I lost my passport."),
      w("airport", "機場", "The airport is far."),
    ],
    sentences: [
      snt("The hotel is near the station.", "飯店在車站附近。", "hotel"),
      snt("My bag is heavy.", "我的包包很重。", "bag"),
      snt("Do you have a map?", "你有地圖嗎？", "map"),
      snt("I lost my passport.", "我護照弄丟了。", "passport", "lost 是 lose 的過去式"),
      snt("Here is your key.", "這是你的鑰匙。", "key"),
      snt("The airport is far.", "機場很遠。", "airport"),
    ],
    phrases: [
      { en: "Do you have a map?", zh: "你有地圖嗎？" },
      { en: "My bag is heavy.", zh: "我的包包很重。" },
      { en: "Here is your key.", zh: "這是你的鑰匙。" },
      { en: "I lost my passport.", zh: "我護照弄丟了。" },
      { en: "The hotel is near here.", zh: "飯店就在這附近。" },
    ],
  },
  ...MORE_THEMES,
];

/**
 * Chinese meaning of a word as used in a given sentence. Theme sentences
 * use the meaning their own theme teaches (so "left" is 左邊 in "Turn left
 * here." but 離開了 in "She has already left."). Returns undefined when
 * unknown: callers must never show the English word as its own meaning.
 */
export function wordMeaning(word: string, sentence = ""): string | undefined {
  const key = word.toLowerCase();
  if (key === "left" && /\bturn\b/i.test(sentence)) return "左邊";
  if (key === "have" && /\b(already|yet|eaten|paid)\b/i.test(sentence)) {
    return "已經（have eaten = 已經吃了）";
  }
  const inTheme = (pool: ThemePool) =>
    pool.words.find((x) => x.en.toLowerCase() === key)?.zh;
  const theme = THEME_POOLS.find(
    (pool) =>
      inTheme(pool) != null &&
      (pool.sentences.some((x) => x.en === sentence) ||
        pool.phrases.some((x) => x.en === sentence)),
  );
  if (theme) return inTheme(theme);
  if (Object.hasOwn(WORD_GLOSS, key)) return WORD_GLOSS[key];
  for (const pool of THEME_POOLS) {
    const zh = inTheme(pool);
    if (zh) return zh;
  }
  return ALL_WORDS.find((x) => x.en.toLowerCase() === key)?.zh;
}

function rotate<T>(arr: T[], by: number): T[] {
  if (arr.length === 0) return arr;
  const n = ((by % arr.length) + arr.length) % arr.length;
  return [...arr.slice(n), ...arr.slice(0, n)];
}

export interface RouteUnit {
  world: GameWorld;
  stages: Stage[];
}

export const FIRST_GENERATED_UNIT = 4;
export const STAGES_PER_UNIT = 7;

/**
 * One generated unit (7 stages) for the endless route. Deterministic:
 * unit 4, 5, 6… always produce the same content, themes rotate, subsets
 * rotate each cycle, and review material from earlier units is mixed in.
 */
export function generatedUnit(unit: number): RouteUnit {
  const themeIndex = (unit - FIRST_GENERATED_UNIT) % THEME_POOLS.length;
  const cycle = Math.floor((unit - FIRST_GENERATED_UNIT) / THEME_POOLS.length);
  const theme = THEME_POOLS[themeIndex] ?? THEME_POOLS[0]!;
  const prevTheme =
    THEME_POOLS[(themeIndex + THEME_POOLS.length - 1) % THEME_POOLS.length] ??
    theme;
  const words = rotate(theme.words, cycle * 3);
  const sentences = rotate(theme.sentences, cycle * 2);
  const phrases = rotate(theme.phrases, cycle);
  // Spaced review: sentences/words from the previous theme come back.
  const reviewSentences = rotate(prevTheme.sentences, cycle).slice(0, 2);
  const reviewWords = rotate(prevTheme.words, cycle * 2).slice(0, 2);
  const cycleLabel = cycle > 0 ? ` · 第 ${cycle + 1} 輪` : "";
  const worldId = `gen-u${unit}`;
  const mk = (
    n: number,
    kind: StageKind,
    titleZh: string,
    emoji: string,
    descZh: string,
    extra: Partial<Stage>,
  ): Stage => ({
    id: `${worldId}-s${n}`,
    worldId,
    kind,
    titleZh,
    emoji,
    descZh,
    ...extra,
  });
  const wordLevel = (boss: boolean): GameLevel => ({
    id: `${worldId}-${boss ? "boss" : "words"}`,
    titleZh: boss ? `${theme.titleZh}守護者` : theme.titleZh,
    titleEn: theme.titleEn,
    emoji: theme.emoji,
    boss,
    words: boss ? [...words.slice(0, 6), ...reviewWords] : words,
  });
  const scenario = SCENARIOS[unit % SCENARIOS.length] ?? SCENARIOS[0];
  const stages: Stage[] = [
    mk(1, "sentences", `${theme.titleZh}短句`, theme.emoji,
      `${theme.titleZh}的實用短句，先教新單詞再選答${cycleLabel}`,
      { sentenceItems: sentences.slice(0, 5) }),
    mk(2, "words", `${theme.titleZh}單字`, "📗",
      `認識${theme.titleZh}的新單字${cycleLabel}`,
      { wordLevel: wordLevel(false) }),
    mk(3, "listen", `聽懂${theme.titleZh}`, "🎧",
      `慢速短句，聽不懂可以慢速再聽；安靜模式改看文字${cycleLabel}`,
      { listenPhrases: phrases }),
    unit % 2 === 0
      ? mk(4, "chat", "對話實戰", "💬",
          `進入情景，說一句合適的英文就完成${cycleLabel}`,
          { scenarioId: scenario?.id })
      : mk(4, "travel", `${theme.titleZh}實用句`, "✈️",
          `收集${theme.titleZh}會用到的句子${cycleLabel}`,
          { travelPhrases: phrases }),
    mk(5, "sentences", "新句＋複習句", "🔁",
      `新句子加上之前學過的，間隔複習記得更牢${cycleLabel}`,
      { sentenceItems: [...sentences.slice(3, 6), ...reviewSentences] }),
    mk(6, "review", "單字複習站", "📖",
      "複習單字本裡到期的單字，錯過的也會回來",
      {}),
    mk(7, "boss", `${theme.titleZh}守護者`, "👹",
      `打敗守護者，複習${theme.titleZh}與之前的單字${cycleLabel}`,
      { wordLevel: wordLevel(true) }),
  ];
  return {
    world: {
      id: worldId,
      titleZh: `單元 ${unit} · ${theme.titleZh}`,
      titleEn: `Unit ${unit} · ${theme.titleEn}`,
      emoji: theme.emoji,
      color: theme.color,
      levels: [],
    },
    stages,
  };
}
