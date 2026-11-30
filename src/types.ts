// ==========================================
// メシトク - 型定義ファイル
// ==========================================

/** 4つのメインタブ識別子 */
export type MainTab = 'recipe' | 'stock' | 'encyclopedia' | 'craving';

/** 食材のカテゴリ（飲料カテゴリを新設し全6区分） */
export type IngredientCategory =
  | 'meat_fish'    // 肉・魚
  | 'veggie'       // 野菜・果物・きのこ
  | 'egg_soy_dairy'// 卵・大豆・乳製品
  | 'staple_can'   // 主食・麺・缶詰・乾物
  | 'beverage'     // 飲料（牛乳・豆乳・お茶・ジュース等）
  | 'seasoning';   // 調味料

/** 栄養素データ（1標準単位 または 100g あたり） */
export interface NutritionInfo {
  unitLabel: string;       // 例: "1枚(100g)", "1個(50g)", "1パック(45g)"
  calories: number;        // kcal
  animalProtein: number;   // 動物性タンパク質 (g)
  plantProtein: number;    // 植物性タンパク質 (g)
  fat: number;             // 脂質 (g)
  carbs: number;           // 炭水化物 (g)
  vitaminScore: number;    // ビタミン総合スコア (0〜100目安)
  iron: number;            // 鉄分 (mg)
  calcium: number;         // カルシウム (mg)
  magnesium: number;       // マグネシウム (mg)
  potassium: number;       // カリウム (mg)
  fiber: number;           // 食物繊維 (g)
  salt?: number;           // 食塩相当量 (g)
  keyNutrients: string[];  // 特徴的な栄養素バッジ (例: ["高タンパク", "ビタミンB1"])
}

/** 栄養・塩分目標基準の2段階切替（無料版仕様） */
export type TargetGender = 'female' | 'male';

/** 食材図鑑用の保存・下処理データ */
export interface StorageGuide {
  fridgeMethod: string;    // 冷蔵保存の正しい方法
  freezerMethod: string;   // 冷凍保存の正しい方法
  fridgeDays: number;      // 冷蔵保存目安日数 (0は常温または冷蔵非推奨)
  fridgeDaysLabel: string; // 表示用 (例: "約3〜4日")
  freezerWeeksLabel: string; // 表示用 (例: "約3〜4週間")
  prepHack: string;        // 鮮度を長持ちさせる下処理・ずぼらカットのコツ
  scissorsOk: boolean;     // キッチンバサミだけで処理可能か
  microwaveOk: boolean;    // レンジ調理と相性が良いか
}

/** 食材マスターアイテム */
export interface IngredientItem {
  id: string;
  name: string;            // 表示名（例: "鶏むね肉"）
  hashtag: string;         // ハッシュタグ表示（例: "#鶏むね肉"）
  emoji: string;
  category: IngredientCategory;
  defaultUnit: string;     // 在庫管理時の単位（例: "パック", "個", "本", "ボトル"）
  isSeasoning?: boolean;   // 調味料かどうか
  nutrition: NutritionInfo;
  storage: StorageGuide;
}

/** 家の在庫データ（localStorage保存用） */
export interface StockRecord {
  ingredientId: string;
  quantity: number;        // 数量（0以下なら在庫なし）
  statusLevel?: 'plenty' | 'low' | 'out'; // 調味料などのざっくり残量ステータス
  updatedAt: string;       // ISO日付文字列（鮮度目安計算用）
}

/** 買い物リストアイテム（localStorage保存用） */
export interface ShoppingItem {
  id: string;
  ingredientId?: string;   // マスター食材と紐づく場合
  name: string;
  memo: string;            // 例: "1パック", "あと1品メニュー用"
  checked: boolean;
  addedAt: string;
}

/** ずぼらクックの時短・洗い物削減ハック（食材図鑑タブへ統合） */
export interface ZuboraHack {
  id: string;
  title: string;
  badge: string;
  emoji: string;
  description: string;
  relatedIds: string[];    // 関連する食材ID（選択時に優先ハイライト）
  savedDishCount: string;  // 例: "洗い物 -3個"
}

/** 腹ペコカウンセリング診断データ */
export interface CravingDiagnosis {
  id: string;
  cravingTitle: string;      // 例: "甘いもの（チョコ・お菓子）が食べたい"
  cravingSub: string;        // 例: "夕方〜夜にチョコや菓子パンが無性に恋しい"
  emoji: string;
  accentColor: string;
  lackingNutrients: string[]; // 不足している栄養素・サイン
  bodyMechanism: string;     // なぜ欲しくなるのか（身体のSOS解説）
  recommendedIngredientIds: string[]; // マスター食材からのおすすめID
  smartAlternatives: {
    name: string;
    reason: string;
    emoji: string;
  }[];
  quickActionAdvice: string; // 今すぐできる1分アクション
}

/** 文脈連動型アフィリエイト・おすすめサービス枠 */
export interface ContextualOffer {
  id: string;
  contextTab: MainTab;
  contextLabel: string;      // 例: "⚡ 今日はもう1ミリも料理したくない日へ"
  title: string;
  subtitle: string;
  badge: string;
  emoji: string;
  ctaText: string;
  searchQueryUrl: string;
  enabled?: boolean;         // 個別枠ごとの表示ON/OFF（省略時は全体フラグに従う）
}

/** 1日3食トータル栄養トラッカー用ログ（朝・昼・晩の食材ID配列） */
export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface DailyMealsLog {
  dateKey: string;           // YYYY-MM-DD
  breakfast: string[];       // 朝に食べた食材IDリスト
  lunch: string[];           // 昼に食べた食材IDリスト
  dinner: string[];          // 夜に食べた（または予定の）食材IDリスト
}

/** 100gお得計算機：底値帳のカテゴリ区分 */
export type BottomPriceCategory =
  | 'meat_fish'
  | 'veggie'
  | 'egg_soy_dairy'
  | 'staple_noodle'
  | 'beverage'
  | 'seasoning_oil';

/** 100gお得計算機：主要食材の底値目安＆マイ底値メモ */
export interface BottomPriceItem {
  id: string;
  name: string;              // 例: "鶏むね肉"
  emoji: string;
  category?: BottomPriceCategory;
  unitType: '100g' | '1パック/袋';
  marketRangeLabel: string;  // 例: "特売目安: 58〜78円/100g"
  defaultTargetPrice: number;// 初期参考底値（円/100g または 1パック）
  myBestPrice?: number;      // ユーザーが記録したマイ底値（円）
  memo?: string;             // 例: "800g大袋で798円(99.8円/100g)"
  isCustom?: boolean;        // ユーザーが自由追加したマイ商品かどうか
  updatedAt?: string;
}

/** シーン別ガチャ内の役割スロット定義（例：主役枠・野菜枠・味付け枠） */
export interface SceneSlotDef {
  slotKey: string;
  slotLabel: string;         // 例: "主食・ベース", "主役タンパク", "味付け"
  candidateIds: string[];    // 同一ルート内で料理相性が保証された食材IDプール
}

/** 味・ジャンルの事故を防ぐ独立ルート定義（例：朝の甘系ルート vs 朝の和風塩系ルート） */
export interface SceneRoute {
  routeId: string;
  routeBadge: string;        // 例: "🍓 甘系ボウルルート", "🍶 和風居酒屋ルート"
  slots: SceneSlotDef[];
}

/** シーン別・食材タグ動的ガチャ（役割スロット＆ルート分離式）用プリセット */
export interface ScenePreset {
  id: string;
  label: string;             // 例: "🌅 朝10秒チャージ"
  subLabel: string;          // 例: "火・包丁ゼロで鉄分＆タンパク補給"
  emoji: string;
  routes: SceneRoute[];
}

