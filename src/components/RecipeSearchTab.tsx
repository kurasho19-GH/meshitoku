// ==========================================
// 機能②：ハッシュタグ選択式（初期スリム表示＋全品目展開）・外部レシピ検索
//        ＆ フローティング検索バー・在庫 -1 連動（調味料自動維持）
// 機能⑤：7角ビジュアル栄養グラフ ＆ 独立「塩分メーター」＆ 男女2段階目標切替
// 機能案①：3秒で決まる「シーン別・献立ワンタップ提案（在庫優先ガチャ）」
// 機能案②：1日3食トータル栄養トラッカー（外食ワンタップ記録＆日付自動リセット対応）
// ==========================================

import React, { useState, useMemo, useEffect } from 'react';
import {
  Zap,
  ExternalLink,
  PlusCircle,
  BookOpen,
  RotateCcw,
  Flame,
  PackageCheck,
  Dices,
  CalendarCheck,
  Trash2,
  Search,
  ChevronDown,
  ChevronUp,
  UtensilsCrossed,
  X,
  Pin,
  Lock,
  Undo2,
  BarChart3,
} from 'lucide-react';
import {
  INGREDIENTS_MASTER,
  CATEGORY_LABELS,
  SCENE_PRESETS,
  CORE_POPULAR_30_IDS,
  GENDER_NUTRITION_TARGETS,
  EXTERNAL_MEAL_PRESETS,
  getIngredientSaltGrams,
} from '../data/masterData';
import type {
  IngredientCategory,
  IngredientItem,
  StockRecord,
  DailyMealsLog,
  MealSlot,
  TargetGender,
  SceneRoute,
} from '../types';
import { isPlainObject, readSafeRecord, writeSafeJson } from '../utils/safeStorage';
import { AffiliateBanner } from './AffiliateBanner';

interface RecipeSearchTabProps {
  selectedIds: string[];
  onToggleIngredient: (id: string) => void;
  onClearSelection: () => void;
  onSetSelection: (ids: string[]) => void;
  stockMap: Record<string, StockRecord>;
  onOpenEncyclopediaItem: (ingredientId: string) => void;
  onConsumeSelectedStock: (ids: string[], mealRecordLabel?: string) => void;
}

const ZUBORA_KEYWORDS = [
  { id: 'レンジ', label: '🔥 レンジ完結', query: 'レンジ' },
  { id: 'ワンパン', label: '🍳 ワンパン', query: 'フライパン1つ' },
  { id: '包丁不要', label: '✂️ 包丁不要', query: '包丁不要' },
  { id: 'ポリ袋', label: '🛍️ ポリ袋', query: 'ポリ袋' },
  { id: '時短', label: '⏱️ 5分時短', query: '時短 簡単' },
];

const DAILY_MEALS_STORAGE_KEY = 'zubora_daily_meals_v1';
const LAST_TRACKED_DATE_KEY = 'lastTrackedDate';
const TARGET_GENDER_STORAGE_KEY = 'zubora_target_gender_v1';

/** ローカルタイムゾーン基準の YYYY-MM-DD 取得 */
function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 通常食材または外食プリセットIDを共通の栄養計算オブジェクトへ解決 */
function resolveTrackableItem(id: string): IngredientItem | null {
  const master = INGREDIENTS_MASTER.find((i) => i.id === id);
  if (master) return master;
  const ext = EXTERNAL_MEAL_PRESETS.find((e) => e.id === id);
  if (ext) {
    return {
      id: ext.id,
      name: ext.name,
      hashtag: ext.shortBtnLabel,
      emoji: ext.emoji,
      category: 'staple_can',
      defaultUnit: '食',
      nutrition: ext.nutrition,
      storage: {
        fridgeMethod: '',
        freezerMethod: '',
        fridgeDays: 0,
        fridgeDaysLabel: '',
        freezerWeeksLabel: '',
        prepHack: '',
        scissorsOk: true,
        microwaveOk: true,
      },
    };
  }
  return null;
}

export const RecipeSearchTab: React.FC<RecipeSearchTabProps> = ({
  selectedIds,
  onToggleIngredient,
  onClearSelection,
  onSetSelection,
  stockMap,
  onOpenEncyclopediaItem,
  onConsumeSelectedStock,
}) => {
  // タブ①内サブビュー切替（ファーストビューを「献立・レシピを探す」に集約）
  const [activeSubView, setActiveSubView] = useState<'cook' | 'nutrition'>('cook');

  // 誤操作ガード：タグ一括リセット＆3食スロット削除のUndo用スナップショット
  const [clearedTagsSnapshot, setClearedTagsSnapshot] = useState<string[] | null>(null);
  const [clearedMealSnapshot, setClearedMealSnapshot] = useState<{
    slot: MealSlot;
    ids: string[];
    label: string;
  } | null>(null);

  // フローティングUndoバーの自動消滅タイマー（放置時に上部を塞ぎ続けないため）
  useEffect(() => {
    if (!clearedTagsSnapshot) return;
    const t = window.setTimeout(() => setClearedTagsSnapshot(null), 5500);
    return () => window.clearTimeout(t);
  }, [clearedTagsSnapshot]);

  useEffect(() => {
    if (!clearedMealSnapshot) return;
    const t = window.setTimeout(() => setClearedMealSnapshot(null), 5500);
    return () => window.clearTimeout(t);
  }, [clearedMealSnapshot]);

    const [activeCategory, setActiveCategory] = useState<IngredientCategory | 'ALL'>('ALL');
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [tagSearchQuery, setTagSearchQuery] = useState<string>('');
  // 2-① 初期表示スリム化：デフォルトは「在庫あり＋定番30品」のみ表示
  const [isAllTagsExpanded, setIsAllTagsExpanded] = useState<boolean>(false);
  // 2-② フローティング検索バーからの外部サイト選択＆食事記録＋在庫消費ドロワー開閉
  const [isFloatingSearchOpen, setIsFloatingSearchOpen] = useState<boolean>(false);
  const [isFloatingConsumeOpen, setIsFloatingConsumeOpen] = useState<boolean>(false);

  const [zuboraMode, setZuboraMode] = useState<boolean>(true);
  const [selectedZuboraKeywords, setSelectedZuboraKeywords] = useState<string[]>(['レンジ', '時短']);

  // 3-③ 男女2段階目標切替（localStorage保存）
  const [targetGender, setTargetGender] = useState<TargetGender>(() => {
    try {
      const saved = localStorage.getItem(TARGET_GENDER_STORAGE_KEY);
      return saved === 'male' || saved === 'female' ? saved : 'female';
    } catch {
      return 'female';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(TARGET_GENDER_STORAGE_KEY, targetGender);
    } catch {
      // ignore
    }
  }, [targetGender]);

  // 機能案①：役割スロット動的ガチャ ＆ 同一ルート固定ピン留め再抽選ステート
  const [pinnedGachaIds, setPinnedGachaIds] = useState<string[]>([]);
  const [activeGachaSlot, setActiveGachaSlot] = useState<{
    sourceId: string; // scene.id または 'RANDOM_STOCK'
    routeId: string;  // 確定中のルートID（ピン留め時は必ずこのルート内にロック）
    sceneLabel: string;
    routeBadge: string;
    slotItems: { slotKey: string; slotLabel: string; itemId: string }[];
  } | null>(null);

  // タグ選択から外された食材のピン留めを自動クリーンアップ（ゴースト固定防止）
  useEffect(() => {
    setPinnedGachaIds((prev) => {
      const next = prev.filter((id) => selectedIds.includes(id));
      return next.length === prev.length ? prev : next;
    });
  }, [selectedIds]);

  // ==========================================
  // 4. 3食トラッカー ＆ lastTrackedDate による日付変更時自動リセット（破損データ防御付き）
  // ==========================================
  const [dailyLog, setDailyLog] = useState<DailyMealsLog>(() => {
    const today = getLocalTodayKey();
    const emptyLog = (): DailyMealsLog => ({
      dateKey: today,
      breakfast: [],
      lunch: [],
      dinner: [],
    });
    const sanitizeStrArr = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

    try {
      const lastDate = localStorage.getItem(LAST_TRACKED_DATE_KEY);
      const saved = localStorage.getItem(DAILY_MEALS_STORAGE_KEY);

      // 保存された日付が存在し、かつ今日と不一致なら本日分の空データへ自動リセット
      if (lastDate && lastDate !== today) {
        const freshLog = emptyLog();
        localStorage.setItem(LAST_TRACKED_DATE_KEY, today);
        writeSafeJson(DAILY_MEALS_STORAGE_KEY, freshLog);
        return freshLog;
      }

      localStorage.setItem(LAST_TRACKED_DATE_KEY, today);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!isPlainObject(parsed)) {
          return emptyLog();
        }
        if (typeof parsed.dateKey === 'string' && parsed.dateKey !== today) {
          const freshLog = emptyLog();
          writeSafeJson(DAILY_MEALS_STORAGE_KEY, freshLog);
          return freshLog;
        }
        return {
          dateKey: today,
          breakfast: sanitizeStrArr(parsed.breakfast),
          lunch: sanitizeStrArr(parsed.lunch),
          dinner: sanitizeStrArr(parsed.dinner),
        };
      }
    } catch {
      // JSON破損時等は安全に初期値へフォールバック
    }
    return {
      dateKey: today,
      breakfast: ['frugra_cereal', 'yogurt_milk'],
      lunch: [],
      dinner: [],
    };
  });

  // 画面復帰時（翌日ブラウザを開き直した際など）にも日付変更を検知して自動リセット
  useEffect(() => {
    const checkDateRollover = () => {
      const currentToday = getLocalTodayKey();
      const lastDate = localStorage.getItem(LAST_TRACKED_DATE_KEY);
      if (lastDate && lastDate !== currentToday) {
        const fresh: DailyMealsLog = {
          dateKey: currentToday,
          breakfast: [],
          lunch: [],
          dinner: [],
        };
        localStorage.setItem(LAST_TRACKED_DATE_KEY, currentToday);
        localStorage.setItem(DAILY_MEALS_STORAGE_KEY, JSON.stringify(fresh));
        setDailyLog(fresh);
      }
    };
    checkDateRollover();
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', checkDateRollover);
    return () => {
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', checkDateRollover);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DAILY_MEALS_STORAGE_KEY, JSON.stringify(dailyLog));
      localStorage.setItem(LAST_TRACKED_DATE_KEY, dailyLog.dateKey || getLocalTodayKey());
    } catch {
      // ignore
    }
  }, [dailyLog]);

  // 表示モード：'single' (現在の1食) vs 'daily' (朝・昼・晩の1日3食トータル)
  const [nutritionViewMode, setNutritionViewMode] = useState<'single' | 'daily'>('single');

  // 計算対象の分量倍率マップ（×0.5 / ×1 / ×2：破損データ防御付き）
  const [portionMap, setPortionMap] = useState<Record<string, number>>(() =>
    readSafeRecord(
      'zubora_portion_map_v1',
      {},
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
    )
  );
  const [editingPortionId, setEditingPortionId] = useState<string | null>(null);

  useEffect(() => {
    writeSafeJson('zubora_portion_map_v1', portionMap);
  }, [portionMap]);

  const getPortion = (id: string) => portionMap[id] ?? 1;

  const setPortion = (id: string, mult: number) => {
    setPortionMap((prev) => ({ ...prev, [id]: mult }));
    setEditingPortionId(null);
  };

  // 在庫があるかどうか判定
  const hasStock = (id: string): boolean => {
    const rec = stockMap[id];
    if (!rec) return false;
    const item = INGREDIENTS_MASTER.find((i) => i.id === id);
    if (item?.isSeasoning) {
      return rec.statusLevel !== 'out' && rec.quantity > 0;
    }
    return rec.quantity > 0;
  };

  /**
   * 候補プールからの「在庫3倍重み付け ＆ 直前被り防止」ランダム1品抽選ヘルパー
   */
  const pickWeightedCandidate = (
    candidates: string[],
    alreadyPicked: Set<string>,
    avoidPreviousId?: string
  ): string | null => {
    const available = candidates.filter((id) => !alreadyPicked.has(id));
    if (available.length === 0) return null;

    // 候補が2つ以上ある場合は、直前にそのスロットで出た食材を除外して連続被りを100%防止
    const nonRepeating =
      avoidPreviousId && available.length > 1
        ? available.filter((id) => id !== avoidPreviousId)
        : available;
    const pool = nonRepeating.length > 0 ? nonRepeating : available;

    // 家の在庫にある食材は当選確率を 3.0倍 に優遇
    const weights = pool.map((id) => (hasStock(id) ? 3.0 : 1.0));
    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    let r = Math.random() * totalWeight;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  };

  /**
   * 指定ルート内の各スロットへピン留め食材を1対1で安全に割り当てられるか判定（ルート混線防止用）
   * 戻り値: slotIndex -> pinnedItemId のマップ（割り当て不可なら null）
   */
  const matchPinsToRouteSlots = (
    route: SceneRoute,
    pins: string[]
  ): Record<number, string> | null => {
    if (pins.length === 0) return {};
    const usedSlots = new Set<number>();
    const assignment: Record<number, string> = {};

    const backtrack = (pinIdx: number): boolean => {
      if (pinIdx >= pins.length) return true;
      const targetId = pins[pinIdx];
      for (let sIdx = 0; sIdx < route.slots.length; sIdx++) {
        if (usedSlots.has(sIdx)) continue;
        if (route.slots[sIdx].candidateIds.includes(targetId)) {
          usedSlots.add(sIdx);
          assignment[sIdx] = targetId;
          if (backtrack(pinIdx + 1)) return true;
          usedSlots.delete(sIdx);
          delete assignment[sIdx];
        }
      }
      return false;
    };

    return backtrack(0) ? assignment : null;
  };

  /**
   * ガチャ結果内のタグを📌ピン留め／解除トグル
   */
  const handleTogglePinGachaItem = (itemId: string) => {
    setPinnedGachaIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  /**
   * シーン別・役割スロット動的ガチャ実行
   * 【重要安全仕様】ピン留め中の食材がある場合：
   * 1) 同じシーンでの再抽選なら必ず「現在のルート（例：甘系なら甘系のみ）」に完全ロックして抽選！
   * 2) 別シーンのボタンを押した際も、そのシーン内でピン留め食材と両立するルートがあればそのルートに限定、
   *    両立しない場合（例：甘系フルグラ固定のまま晩酌おつまみを押した場合）は自動でピンを解除して事故を100%防止！
   */
  const handleRunSceneGacha = (sceneId: string) => {
    const preset = SCENE_PRESETS.find((s) => s.id === sceneId);
    if (!preset || preset.routes.length === 0) return;

    // 現在有効なピン留めID（現在の選択に含まれているもの）
    let activePins = pinnedGachaIds.filter((id) => selectedIds.includes(id));

    let chosenRoute: SceneRoute | null = null;
    let lockedSlotMap: Record<number, string> = {};

    if (activePins.length > 0) {
      // ① 同じシーンで回し直す場合は、直前の確定ルート(activeGachaSlot.routeId)を最優先で完全ロック！
      if (activeGachaSlot && activeGachaSlot.sourceId === sceneId) {
        const currentRoute = preset.routes.find((r) => r.routeId === activeGachaSlot.routeId);
        if (currentRoute) {
          // 直前のスロット配置通りにピン留め枠を固定
          const directMap: Record<number, string> = {};
          let allMatched = true;
          activeGachaSlot.slotItems.forEach((si, idx) => {
            if (activePins.includes(si.itemId)) {
              if (currentRoute.slots[idx]?.candidateIds.includes(si.itemId)) {
                directMap[idx] = si.itemId;
              } else {
                allMatched = false;
              }
            }
          });
          if (allMatched && Object.keys(directMap).length === activePins.length) {
            chosenRoute = currentRoute;
            lockedSlotMap = directMap;
          } else {
            const fallbackMatch = matchPinsToRouteSlots(currentRoute, activePins);
            if (fallbackMatch) {
              chosenRoute = currentRoute;
              lockedSlotMap = fallbackMatch;
            }
          }
        }
      }

      // ② 別シーンから遷移してきた場合：ピン留め食材すべてと料理相性が成立するルートのみを抽出
      if (!chosenRoute) {
        const compatibleRoutes = preset.routes
          .map((r) => ({ route: r, pinMap: matchPinsToRouteSlots(r, activePins) }))
          .filter(
            (entry): entry is { route: SceneRoute; pinMap: Record<number, string> } =>
              entry.pinMap !== null
          );

        if (compatibleRoutes.length > 0) {
          const pickedEntry =
            compatibleRoutes[Math.floor(Math.random() * compatibleRoutes.length)];
          chosenRoute = pickedEntry.route;
          lockedSlotMap = pickedEntry.pinMap;
        } else {
          // 新しいシーンと相性が成立しないピン（例：フルグラ固定のまま晩酌ボタン押下）は安全のため自動解除
          activePins = [];
          setPinnedGachaIds([]);
        }
      }
    }

    // ③ ピン留めなしの場合：在庫充実度を加味しつつ、直前ルートばかりに偏らない重み付けでルート抽選
    if (!chosenRoute) {
      const routeWeights = preset.routes.map((r) => {
        const allCandidates = r.slots.flatMap((s) => s.candidateIds);
        const inStockRatio =
          allCandidates.length > 0
            ? allCandidates.filter((id) => hasStock(id)).length / allCandidates.length
            : 0;
        let w = 1.0 + inStockRatio * 1.5;
        // 複数ルートがあるシーンでは直前と別ルートも出やすくしてバリエーションを最大化
        if (
          preset.routes.length > 1 &&
          activeGachaSlot?.sourceId === sceneId &&
          activeGachaSlot.routeId === r.routeId
        ) {
          w *= 0.55;
        }
        return w;
      });
      const totalW = routeWeights.reduce((a, b) => a + b, 0);
      let rand = Math.random() * totalW;
      chosenRoute = preset.routes[0];
      for (let i = 0; i < preset.routes.length; i++) {
        rand -= routeWeights[i];
        if (rand <= 0) {
          chosenRoute = preset.routes[i];
          break;
        }
      }
    }

    // ④ 決定したルート内の各スロットを順番に抽選（ピン留め枠は維持、未固定枠は在庫優先＆前回被り回避）
    const alreadyPicked = new Set<string>(Object.values(lockedSlotMap));
    const nextSlotItems: { slotKey: string; slotLabel: string; itemId: string }[] = [];

    chosenRoute.slots.forEach((slotDef, idx) => {
      if (lockedSlotMap[idx]) {
        nextSlotItems.push({
          slotKey: slotDef.slotKey,
          slotLabel: slotDef.slotLabel,
          itemId: lockedSlotMap[idx],
        });
        return;
      }

      const prevSlotItemId =
        activeGachaSlot?.sourceId === sceneId &&
        activeGachaSlot?.routeId === chosenRoute!.routeId
          ? activeGachaSlot.slotItems[idx]?.itemId
          : undefined;

      const pickedId = pickWeightedCandidate(
        slotDef.candidateIds,
        alreadyPicked,
        prevSlotItemId
      );
      if (pickedId) {
        alreadyPicked.add(pickedId);
        nextSlotItems.push({
          slotKey: slotDef.slotKey,
          slotLabel: slotDef.slotLabel,
          itemId: pickedId,
        });
      }
    });

    const finalIds = nextSlotItems.map((s) => s.itemId);
    onSetSelection(finalIds);
    setNutritionViewMode('single');
    setActiveGachaSlot({
      sourceId: sceneId,
      routeId: chosenRoute.routeId,
      sceneLabel: preset.label,
      routeBadge: chosenRoute.routeBadge,
      slotItems: nextSlotItems,
    });
  };

  // 完全在庫おまかせランダムガチャ（ピン留め維持＆前回被り防止対応）
  const handleRandomInStockGacha = () => {
    const inStockItems = INGREDIENTS_MASTER.filter((i) => hasStock(i.id));
    if (inStockItems.length === 0) {
      const fallbackIds = ['chicken_breast', 'maitake', 'mentsuyu'];
      setPinnedGachaIds([]);
      onSetSelection(fallbackIds);
      setNutritionViewMode('single');
      setActiveGachaSlot({
        sourceId: 'RANDOM_STOCK',
        routeId: 'stock_only',
        sceneLabel: '🎲 家の在庫100%ガチャ',
        routeBadge: '💡 在庫未登録のため定番ペアを選出',
        slotItems: fallbackIds.map((id, i) => ({
          slotKey: `fallback_${i}`,
          slotLabel: 'おすすめ',
          itemId: id,
        })),
      });
      return;
    }

    // 在庫のあるピン留めアイテムはそのまま維持
    const validStockPins = pinnedGachaIds.filter(
      (id) => selectedIds.includes(id) && hasStock(id)
    );
    if (validStockPins.length !== pinnedGachaIds.length) {
      setPinnedGachaIds(validStockPins);
    }

    const prevUnpinnedIds = new Set(
      selectedIds.filter((id) => !validStockPins.includes(id))
    );
    const alreadyPicked = new Set<string>(validStockPins);

    const pinnedMainCount = validStockPins.filter(
      (id) => !INGREDIENTS_MASTER.find((m) => m.id === id)?.isSeasoning
    ).length;
    const pinnedSeasoningCount = validStockPins.length - pinnedMainCount;

    const mainsNeeded = Math.max(0, 3 - pinnedMainCount);
    const seasoningsNeeded = Math.max(0, 1 - pinnedSeasoningCount);

    const mainPool = inStockItems.filter(
      (i) => !i.isSeasoning && !alreadyPicked.has(i.id)
    );
    const seasoningPool = inStockItems.filter(
      (i) => i.isSeasoning && !alreadyPicked.has(i.id)
    );

    const drawFromStockPool = (pool: IngredientItem[], count: number): string[] => {
      const fresh = pool.filter((i) => !prevUnpinnedIds.has(i.id));
      const prioritized = [
        ...[...fresh].sort(() => Math.random() - 0.5),
        ...[...pool.filter((i) => prevUnpinnedIds.has(i.id))].sort(
          () => Math.random() - 0.5
        ),
      ];
      return prioritized.slice(0, count).map((i) => i.id);
    };

    const newMains = drawFromStockPool(mainPool, mainsNeeded);
    const newSeasonings = drawFromStockPool(seasoningPool, seasoningsNeeded);
    const finalIds = [...validStockPins, ...newMains, ...newSeasonings];

    onSetSelection(finalIds);
    setNutritionViewMode('single');
    setActiveGachaSlot({
      sourceId: 'RANDOM_STOCK',
      routeId: 'stock_only',
      sceneLabel: '🎲 家の在庫100%ガチャ',
      routeBadge: '📦 家ストック100%ランダム選出',
      slotItems: finalIds.map((id, idx) => ({
        slotKey: `stock_${idx}`,
        slotLabel: INGREDIENTS_MASTER.find((m) => m.id === id)?.isSeasoning
          ? '家調味料'
          : '家ストック',
        itemId: id,
      })),
    });
  };

  // ガチャ結果カード内の「もう1回回す（固定以外を再抽選）」ボタン
  const handleRerollCurrentGacha = () => {
    if (!activeGachaSlot) return;
    if (activeGachaSlot.sourceId === 'RANDOM_STOCK') {
      handleRandomInStockGacha();
    } else {
      handleRunSceneGacha(activeGachaSlot.sourceId);
    }
  };

  // 1食分の純粋な選択食材サマリー（ガチャカード内の即時プレビュー用）
  const singleSelectionQuickSummary = useMemo(() => {
    let cal = 0;
    let pro = 0;
    let salt = 0;
    const isDirect =
      zuboraMode &&
      (selectedZuboraKeywords.includes('レンジ') || selectedZuboraKeywords.includes('ワンパン'));
    selectedIds.forEach((id) => {
      const item = INGREDIENTS_MASTER.find((i) => i.id === id);
      if (!item) return;
      const mult = portionMap[id] ?? 1;
      cal += item.nutrition.calories * mult;
      pro += (item.nutrition.animalProtein + item.nutrition.plantProtein) * mult;
      salt += getIngredientSaltGrams(item, isDirect) * mult;
    });
    return {
      calories: Math.round(cal),
      protein: pro.toFixed(1),
      salt: salt.toFixed(1),
    };
  }, [selectedIds, portionMap, zuboraMode, selectedZuboraKeywords]);

  // フローティングバー統合アクション：「朝・昼・晩へ記録 ＆ 使った食材の在庫を -1（調味料維持）」
  const handleRecordAndConsumeUnified = (slot: MealSlot, slotLabel: string) => {
    if (selectedIds.length === 0) return;
    handleRecordToMealSlot(slot);
    onConsumeSelectedStock(selectedIds, slotLabel);
    setIsFloatingConsumeOpen(false);
  };

  // 朝・昼・晩へのワンタップ記録（現在の選択タグ または 外食プリセット）
  const handleRecordToMealSlot = (slot: MealSlot, overrideIds?: string[]) => {
    const targetIds = overrideIds ?? selectedIds;
    if (targetIds.length === 0) return;
    const today = getLocalTodayKey();
    setDailyLog((prev) => ({
      ...prev,
      dateKey: today,
      [slot]: [...targetIds],
    }));
    setNutritionViewMode('daily');
  };

  const handleClearMealSlot = (slot: MealSlot) => {
    const prevIds = dailyLog[slot];
    const slotLabels: Record<MealSlot, string> = {
      breakfast: '朝食',
      lunch: '昼食',
      dinner: '夕食',
    };
    if (prevIds.length > 0) {
      setClearedMealSnapshot({ slot, ids: [...prevIds], label: slotLabels[slot] });
    }
    setDailyLog((prev) => ({
      ...prev,
      [slot]: [],
    }));
  };

  const handleUndoClearMealSlot = () => {
    if (!clearedMealSnapshot) return;
    const { slot, ids } = clearedMealSnapshot;
    setDailyLog((prev) => ({
      ...prev,
      [slot]: ids,
    }));
    setClearedMealSnapshot(null);
  };

  const handleClearSelectionWithUndo = () => {
    if (selectedIds.length > 0) {
      setClearedTagsSnapshot([...selectedIds]);
    }
    onClearSelection();
  };

  const handleUndoClearSelection = () => {
    if (!clearedTagsSnapshot) return;
    onSetSelection(clearedTagsSnapshot);
    setClearedTagsSnapshot(null);
  };

  // ずぼらキーワードのトグル
  const toggleZuboraKeyword = (kw: string) => {
    setSelectedZuboraKeywords((prev) =>
      prev.includes(kw) ? prev.filter((k) => k !== kw) : [...prev, kw]
    );
  };

  // ==========================================
  // 2-① ハッシュタグのスリム初期表示 ＆ フィルタリング
  // ==========================================
  const isSlimDefaultMode =
    activeCategory === 'ALL' &&
    !onlyInStock &&
    !tagSearchQuery.trim() &&
    !isAllTagsExpanded;

  const { displayedIngredients, hiddenTagsCount } = useMemo(() => {
    const baseFiltered = INGREDIENTS_MASTER.filter((item) => {
      if (activeCategory !== 'ALL' && item.category !== activeCategory) return false;
      if (onlyInStock && !hasStock(item.id)) return false;
      if (tagSearchQuery.trim()) {
        const q = tagSearchQuery.trim().toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !item.hashtag.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (!isSlimDefaultMode) {
      return { displayedIngredients: baseFiltered, hiddenTagsCount: 0 };
    }

    // 初期スリムモード：「在庫あり食材 ＋ よく使う定番30品 ＋ 現在選択中の食材」のみ表示
    const slimList = baseFiltered.filter(
      (item) =>
        hasStock(item.id) ||
        CORE_POPULAR_30_IDS.includes(item.id) ||
        selectedIds.includes(item.id)
    );
    return {
      displayedIngredients: slimList,
      hiddenTagsCount: Math.max(0, baseFiltered.length - slimList.length),
    };
  }, [activeCategory, onlyInStock, tagSearchQuery, isSlimDefaultMode, stockMap, selectedIds]);

  // 選択中の食材オブジェクトリスト（1食モード用）
  const selectedIngredients = useMemo(() => {
    return selectedIds
      .map((id) => INGREDIENTS_MASTER.find((i) => i.id === id))
      .filter((i): i is IngredientItem => Boolean(i));
  }, [selectedIds]);

  // 1日3食トータル用のオブジェクトリスト（外食プリセット含む）
  const dailyCombinedIngredients = useMemo(() => {
    const dinnerIds = dailyLog.dinner.length > 0 ? dailyLog.dinner : selectedIds;
    const allIds = [...dailyLog.breakfast, ...dailyLog.lunch, ...dinnerIds];
    return allIds
      .map((id) => resolveTrackableItem(id))
      .filter((i): i is IngredientItem => Boolean(i));
  }, [dailyLog, selectedIds]);

  const activeGraphIngredients =
    nutritionViewMode === 'daily' ? dailyCombinedIngredients : selectedIngredients;

  // 男女2段階＆1食/1日モードに応じたターゲット基準値
  const currentGenderSpec = GENDER_NUTRITION_TARGETS[targetGender];
  const activeTargets =
    nutritionViewMode === 'daily' ? currentGenderSpec.daily : currentGenderSpec.single;
  const activeSaltLimit =
    nutritionViewMode === 'daily'
      ? currentGenderSpec.dailySaltLimit
      : currentGenderSpec.singleSaltLimit;

  // 乾麺直煮込み判定
  const isDirectSimmer =
    zuboraMode &&
    (selectedZuboraKeywords.includes('レンジ') || selectedZuboraKeywords.includes('ワンパン'));

  // 検索クエリ文字列の組み立て
  const searchQueryString = useMemo(() => {
    const names = selectedIngredients.map((i) => i.name.split('（')[0].split('・')[0]);
    const baseQuery = names.length > 0 ? names.join(' ') : '簡単 おかず';
    if (!zuboraMode || selectedZuboraKeywords.length === 0) {
      return baseQuery;
    }
    return `${baseQuery} ${selectedZuboraKeywords.join(' ')}`;
  }, [selectedIngredients, zuboraMode, selectedZuboraKeywords]);

  // 外部レシピサイトの安全な検索URL生成（すべて <a target="_blank" rel="noopener noreferrer"> で遷移）
  const getExternalRecipeUrl = (
    site: 'cookpad' | 'kurashiru' | 'rakuten' | 'delish' | 'youtube'
  ): string => {
    const encoded = encodeURIComponent(searchQueryString);
    switch (site) {
      case 'cookpad':
        return `https://cookpad.com/jp/search/${encoded}`;
      case 'kurashiru':
        return `https://www.kurashiru.com/search?query=${encoded}`;
      case 'rakuten':
        return `https://recipe.rakuten.co.jp/search/${encoded}/`;
      case 'delish':
        return `https://delishkitchen.tv/search?q=${encoded}`;
      case 'youtube':
        return `https://www.youtube.com/results?search_query=${encodeURIComponent(
          searchQueryString + ' レシピ'
        )}`;
    }
  };

  // ==========================================
  // 3-①＆②：7栄養素＋食塩相当量の合計＆達成率計算
  // ==========================================
  const totalNutrition = useMemo(() => {
    const sum = {
      calories: 0,
      animalProtein: 0,
      plantProtein: 0,
      fat: 0,
      carbs: 0,
      vitaminScore: 0,
      iron: 0,
      calcium: 0,
      magnesium: 0,
      potassium: 0,
      fiber: 0,
      salt: 0,
    };
    activeGraphIngredients.forEach((item) => {
      const mult = getPortion(item.id);
      const n = item.nutrition;
      sum.calories += n.calories * mult;
      sum.animalProtein += n.animalProtein * mult;
      sum.plantProtein += n.plantProtein * mult;
      sum.fat += n.fat * mult;
      sum.carbs += n.carbs * mult;
      sum.vitaminScore = Math.min(
        activeTargets.vitaminScore * 1.2,
        sum.vitaminScore + n.vitaminScore * 0.45 * mult
      );
      sum.iron += n.iron * mult;
      sum.calcium += n.calcium * mult;
      sum.magnesium += n.magnesium * mult;
      sum.potassium += n.potassium * mult;
      sum.fiber += n.fiber * mult;
      sum.salt += getIngredientSaltGrams(item, isDirectSimmer) * mult;
    });
    return sum;
  }, [activeGraphIngredients, activeTargets.vitaminScore, portionMap, isDirectSimmer]);

  const totalProtein = totalNutrition.animalProtein + totalNutrition.plantProtein;
  const animalRatio =
    totalProtein > 0 ? Math.round((totalNutrition.animalProtein / totalProtein) * 100) : 0;
  const plantRatio = totalProtein > 0 ? 100 - animalRatio : 0;

  // 7項目の独立充足率(0〜120%)
  const nutrientPercentages = useMemo(() => {
    const pct = (val: number, target: number) =>
      Math.min(120, Math.round((val / target) * 100));
    return {
      protein: pct(totalProtein, activeTargets.totalProtein),
      animalProtein: pct(totalNutrition.animalProtein, activeTargets.animalProtein),
      plantProtein: pct(totalNutrition.plantProtein, activeTargets.plantProtein),
      vitamin: pct(totalNutrition.vitaminScore, activeTargets.vitaminScore),
      iron: pct(totalNutrition.iron, activeTargets.iron),
      calcium: pct(totalNutrition.calcium, activeTargets.calcium),
      magnesium: pct(totalNutrition.magnesium, activeTargets.magnesium),
      fiber: pct(totalNutrition.fiber, activeTargets.fiber),
      potassium: pct(totalNutrition.potassium, activeTargets.potassium),
    };
  }, [totalNutrition, totalProtein, activeTargets]);

  // 塩分ゲージ比率
  const saltRatioPct = Math.round((totalNutrition.salt / activeSaltLimit) * 100);
  const dailySaltSharePct = Math.round(
    (totalNutrition.salt / currentGenderSpec.dailySaltLimit) * 100
  );

  // ==========================================
  // 不足栄養素の「ちょい足し」ワンポイントAI提案ロジック（7栄養素＆外食リカバリー対応）
  // ==========================================
  const choiTashiAdvice = useMemo(() => {
    if (activeGraphIngredients.length === 0) {
      return {
        lackingLabel: '食材タグをタップ（または上のシーン別ガチャを押）して栄養診断しましょう！',
        message:
          'ハッシュタグから食材を選ぶか、3食トラッカーで「コンビニ弁当」「外食・麺類」を記録すると、不足栄養素とベストな「ちょい足し食材」を参謀が提案します。',
        suggestions: [] as { item: IngredientItem; reason: string; inStock: boolean }[],
      };
    }

    const deficits: {
      key: string;
      label: string;
      score: number;
      candidateIds: { id: string; reason: string }[];
    }[] = [
      {
        key: 'animalProtein',
        label: '動物性タンパク質',
        score: nutrientPercentages.animalProtein,
        candidateIds: [
          { id: 'salad_chicken', reason: '調理ゼロ・袋の上からほぐすだけで動物性タンパク26.5gを即チャージ！' },
          { id: 'minced_chicken', reason: '105kcalで動物性タンパク23.3g・塩分0.1gの超ヘルシー鶏ひき肉！' },
          { id: 'egg', reason: '完全栄養の卵1個で動物性タンパク＋鉄分＋ビタミンを一気に底上げ！' },
          { id: 'tuna_can', reason: '火を使わず開けるだけで動物性タンパク13.5gとDHAを即チャージ！' },
        ],
      },
      {
        key: 'plantProtein',
        label: '植物性タンパク質',
        score: nutrientPercentages.plantProtein,
        candidateIds: [
          { id: 'atsuage', reason: '水切り不要の厚揚げ1/2枚で植物性タンパク10.7g＋カルシウム240mg＋鉄2.6mg！' },
          { id: 'steamed_soybeans', reason: '開封即食の蒸し大豆で植物性タンパク8.3gと食物繊維5.3gを同時追加！' },
          { id: 'natto', reason: '納豆1パック足すだけで植物性タンパク7.4g＋鉄分＋マグネシウムが急上昇！' },
          { id: 'soy_milk', reason: '無調整豆乳コップ1杯(塩分0g)で植物性タンパク7.2gと鉄・Mgを飲むだけ補給！' },
        ],
      },
      {
        key: 'iron',
        label: '鉄分（隠れ貧血ガード）',
        score: nutrientPercentages.iron,
        candidateIds: [
          { id: 'clam_can', reason: '砂抜き不要のあさり水煮缶(50g)で鉄分14.8mg（1日推奨量141%超）＆B12を一撃補給！' },
          { id: 'frugra_cereal', reason: 'フルグラ1食(50g)で鉄分5.0mg（1日分の約7割）と8種のビタミンを10秒チャージ！' },
          { id: 'komatsuna_spinach', reason: '小松菜をちょい足しで鉄分2.8mg＋カルシウム170mg＋ビタミンCを一撃コンプリート！' },
          { id: 'atsuage', reason: 'ちぎって温めるだけの厚揚げで鉄分2.6mgとカルシウム240mgを一気に補給！' },
        ],
      },
      {
        key: 'calcium',
        label: 'カルシウム',
        score: nutrientPercentages.calcium,
        candidateIds: [
          { id: 'sardine_can', reason: '骨ごと食べられるイワシ水煮缶でカルシウム320mgとビタミンDを同時に満点補給！' },
          { id: 'atsuage', reason: '豆腐の約2倍！厚揚げ1/2枚でカルシウム240mg（塩分ほぼゼロ）を底上げ！' },
          { id: 'milk', reason: 'コップ1杯の牛乳で吸収率抜群の乳カルシウム220mgと動物性タンパク6.6gを即プラス！' },
          { id: 'sesame_seeds', reason: 'すりごま大さじ1(塩分0g)を振りかけるだけでカルシウム+108mg＆鉄分を1秒追加！' },
        ],
      },
      {
        key: 'fiber',
        label: '食物繊維（腸活・血糖ケア）',
        score: nutrientPercentages.fiber,
        candidateIds: [
          { id: 'steamed_soybeans', reason: 'そのまま食べられる蒸し大豆で食物繊維5.3gと植物性タンパク8.3gを一撃確保！' },
          { id: 'broccoli', reason: 'レンジ2分のブロッコリーで食物繊維5.1g＆ビタミンCを同時に満点補強！' },
          { id: 'enoki', reason: 'ハサミ切り＆レンジ2分のえのき(塩分0g)で食物繊維1.95gとカリウムをプラス！' },
          { id: 'maitake', reason: '手で裂くだけのまいたけ(11kcal)で食物繊維1.75gとビタミンDを補給！' },
        ],
      },
      {
        key: 'potassium',
        label: 'カリウム（塩分排出・むくみ対策）',
        score: nutrientPercentages.potassium,
        candidateIds: [
          { id: 'tomato_juice', reason: '食塩無添加トマトジュース1杯でカリウム520mg＆リコピンを0秒チャージして塩分排出！' },
          { id: 'avocado', reason: 'スプーンでくり抜くだけのアボカド1/2個(塩分0g)でカリウム500mg＆良質脂質を補給！' },
          { id: 'frozen_spinach', reason: 'レンジ40秒の冷凍ほうれん草(塩分ほぼ0g)でカリウム390mgと鉄分を即プラス！' },
          { id: 'toumyou', reason: 'ハサミで切ってレンジ1分の豆苗(塩分0g)でカリウム175mg・葉酸・VitCを節約補給！' },
        ],
      },
      {
        key: 'vitamin',
        label: 'ビタミン・抗酸化成分',
        score: nutrientPercentages.vitamin,
        candidateIds: [
          { id: 'paprika', reason: 'ハサミで切れる生パプリカ(1/3個)でビタミンC 85mg＆ビタミンEを一気に満点補強！' },
          { id: 'kiwi', reason: '半分に切ってスプーンですくうだけ！キウイ1個でビタミンC 60mg＆カリウムを追加' },
          { id: 'toumyou', reason: 'レンジ1分の豆苗でβ-カロテン・ビタミンK・C・葉酸を包丁ゼロで補給！' },
          { id: 'pumpkin', reason: 'レンジ3分の冷凍かぼちゃでビタミンE(65%)＆β-カロテンを強力チャージ！' },
        ],
      },
    ];

    // 塩分が上限超過している場合は「カリウム（塩分排出）」を最優先候補へ引き上げる
    const sortedDeficits = [...deficits].sort((a, b) => {
      if (saltRatioPct >= 100) {
        if (a.key === 'potassium' && a.score < 100) return -1;
        if (b.key === 'potassium' && b.score < 100) return 1;
      }
      return a.score - b.score;
    });

    const worst = sortedDeficits[0];
    const secondWorst = sortedDeficits[1];

    const modePrefix =
      nutritionViewMode === 'daily'
        ? '📅 【今日1日（3食トータル）診断】'
        : '💡 【現在の1食バランス診断】';

    if (worst.score >= 85 && saltRatioPct < 100) {
      return {
        lackingLabel: `🎉 ${modePrefix} 素晴らしい栄養＆塩分バランスです！`,
        message:
          nutritionViewMode === 'daily'
            ? '7大栄養素がバランスよく揃い、塩分も目標上限内にしっかり収まっています！'
            : '現在の食材組み合わせで1食に必要な7大栄養素がバランスよく揃っています。',
        suggestions: [],
      };
    }

    const rawCandidates = [...worst.candidateIds, ...secondWorst.candidateIds];
    const seen = new Set<string>(selectedIds);
    const suggestions: { item: IngredientItem; reason: string; inStock: boolean }[] = [];

    for (const c of rawCandidates) {
      if (seen.has(c.id)) continue;
      const item = INGREDIENTS_MASTER.find((i) => i.id === c.id);
      if (!item) continue;
      seen.add(c.id);
      suggestions.push({
        item,
        reason: c.reason,
        inStock: hasStock(c.id),
      });
    }

    suggestions.sort((a, b) => Number(b.inStock) - Number(a.inStock));

    return {
      lackingLabel: `${modePrefix} 【${worst.label}】と【${secondWorst.label}】を補うと完璧です`,
      message:
        nutritionViewMode === 'daily'
          ? '外食や朝・昼の偏りをリカバリーするなら、塩分を増やさず栄養を底上げできる以下の「＋1品ちょい足し」が最短ルートです！'
          : '現在の組み合わせに以下の食材を「＋1品ちょい足し」すると栄養バランスが劇的に整います！',
      suggestions: suggestions.slice(0, 2),
    };
  }, [activeGraphIngredients, nutrientPercentages, selectedIds, stockMap, nutritionViewMode, saltRatioPct]);

  // 安全・過剰摂取・吸収阻害・乾麺塩分トラップ検知エンジン
  const safetyAndSynergyAlerts = useMemo(() => {
    const activeIds = new Set(activeGraphIngredients.map((i) => i.id));
    const alerts: { id: string; level: 'danger' | 'warn' | 'info'; text: string }[] = [];

    if (activeIds.has('honey')) {
      alerts.push({
        id: 'alert_honey_infant',
        level: 'danger',
        text: '🚨 【重要安全警告：はちみつ】1歳未満の赤ちゃんには絶対に与えないでください（通常の加熱調理でもボツリヌス菌の芽胞は死滅しません）。離乳食・取り分け時は砂糖・本みりん等で代替を！',
      });
    }

    if (activeIds.has('pork_liver')) {
      alerts.push({
        id: 'alert_liver_vita',
        level: 'warn',
        text: '⚠️ 【ビタミンA上限ガイド：豚レバー】動物性ビタミンAが1食60gで日次耐容上限の約2.9倍含まれます。成人は「週1回60g以内」を目安にし、妊娠初期の方は過剰摂取を避けてください（日常の鉄補給には #あさり水煮缶 が安全です）。',
      });
    }

    const hasTanninDrink = activeIds.has('black_coffee') || activeIds.has('green_tea');
    const ironFoods = [
      'clam_can',
      'soy_milk',
      'pork_liver',
      'atsuage',
      'komatsuna_spinach',
      'frozen_spinach',
      'natto',
      'dried_hijiki',
      'frugra_cereal',
    ];
    if (hasTanninDrink && ironFoods.some((id) => activeIds.has(id))) {
      alerts.push({
        id: 'alert_tannin_iron',
        level: 'info',
        text: '☕ 【鉄分吸収ロス注意】コーヒーや緑茶のタンニンが非ヘム鉄の吸収を下げてしまいます。食後30〜60分空けるか、食事中のお茶をタンニン0mgの「#麦茶」「#ルイボスティー」に変えるのがおすすめです！',
      });
    }

    const hasSaltedDryNoodle = activeIds.has('somen_dry') || activeIds.has('soba_dry');
    if (hasSaltedDryNoodle && isDirectSimmer) {
      alerts.push({
        id: 'alert_dry_noodle_salt',
        level: 'warn',
        text: '🧂 【乾麺の直煮込み塩分トラップ自動反映中】ワンパン・レンジ直煮込みでは乾麺の塩分（そうめん3.8g / そば1.8g）が全てスープに溶け出す値で塩分メーターを計算しています。別ゆで湯切りすれば約86%カットできます！',
      });
    }

    if (activeIds.has('almond_milk') && nutrientPercentages.protein < 65) {
      alerts.push({
        id: 'alert_almond_milk_protein',
        level: 'info',
        text: '🌰 【植物性ミルクの使い分け】アーモンドミルクはVitEと食物繊維が超優秀ですが、タンパク質は1.0gと牛乳(6.6g)・無調整豆乳(7.2g)より少なめです。卵・肉・きな粉等でタンパク質を補いましょう！',
      });
    }

    return alerts;
  }, [activeGraphIngredients, isDirectSimmer, nutrientPercentages.protein]);

  // ==========================================
  // 3-①：7角形SVGレーダーチャート（食物繊維とカリウムを完全分離した7軸）
  // ==========================================
  const radarAxes = [
    { label: '総タンパク', value: nutrientPercentages.protein },
    { label: 'ビタミン', value: nutrientPercentages.vitamin },
    { label: '鉄分', value: nutrientPercentages.iron },
    { label: 'カルシウム', value: nutrientPercentages.calcium },
    { label: 'マグネシウム', value: nutrientPercentages.magnesium },
    { label: '食物繊維', value: nutrientPercentages.fiber },
    { label: 'カリウム', value: nutrientPercentages.potassium },
  ];

  const getRadarPolygonPoints = (values: number[], maxRadius = 68, center = 95) => {
    return values
      .map((v, i) => {
        const angle = (Math.PI * 2 * i) / values.length - Math.PI / 2;
        const r = (Math.min(100, Math.max(8, v)) / 100) * maxRadius;
        const x = center + r * Math.cos(angle);
        const y = center + r * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  // スロットの食材名一覧を取得するヘルパー（外食プリセット対応）
  const renderSlotSummary = (ids: string[]) => {
    if (ids.length === 0) return '未記録';
    return ids
      .map((id) => {
        const item = resolveTrackableItem(id);
        return item ? `${item.emoji}${item.name.split('（')[0]}` : '';
      })
      .filter(Boolean)
      .join('・');
  };

  const recordedMealsCount =
    (dailyLog.breakfast.length > 0 ? 1 : 0) +
    (dailyLog.lunch.length > 0 ? 1 : 0) +
    (dailyLog.dinner.length > 0 ? 1 : 0);

  return (
    <div className={`tab-panel ${selectedIds.length > 0 ? 'has-floating-bar' : ''}`}>
      {/* タブ①最上部：セグメント切替（自炊前の献立決定 vs 栄養・3食管理） */}
      <div className="subview-segment-bar" role="tablist" aria-label="レシピ・栄養の表示切替">
        <button
          type="button"
          role="tab"
          aria-selected={activeSubView === 'cook'}
          className={`subview-segment-btn ${activeSubView === 'cook' ? 'active' : ''}`}
          onClick={() => setActiveSubView('cook')}
        >
          <UtensilsCrossed size={16} aria-hidden="true" />
          <span>献立・レシピを探す</span>
          {selectedIds.length > 0 && (
            <span className="subview-count-pill tabular-nums">{selectedIds.length}品</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubView === 'nutrition'}
          className={`subview-segment-btn ${activeSubView === 'nutrition' ? 'active' : ''}`}
          onClick={() => setActiveSubView('nutrition')}
        >
          <BarChart3 size={16} aria-hidden="true" />
          <span>栄養・3食トラッカー</span>
          <span className="subview-count-pill tabular-nums">{recordedMealsCount}/3食</span>
        </button>
      </div>

      {/* タグリセット直後のUndoバー */}
      {clearedTagsSnapshot && selectedIds.length === 0 && (
        <div className="inline-undo-bar" role="status" aria-live="polite">
          <span>選択中の食材タグ（{clearedTagsSnapshot.length}品）をリセットしました</span>
          <button type="button" className="inline-undo-btn" onClick={handleUndoClearSelection}>
            <Undo2 size={14} aria-hidden="true" />
            <span>元に戻す</span>
          </button>
        </div>
      )}

      {activeSubView === 'cook' && (
        <>
      {/* 0. 機能案①：3秒で決まる！食材タグ組み合わせガチャ（在庫優先スロット ＆ 外部写真/動画レシピ直行） */}
      <section className="section-card gacha-hero-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <Dices size={18} className="inline-icon" aria-hidden="true" />
              <span>3秒献立ガチャ（在庫優先）</span>
            </h3>
            <p className="section-subtitle">
              家の在庫を3倍優先して組み合わせを提案します。気に入った食材はタップで固定して再抽選できます
            </p>
          </div>
        </div>

        <div className="scene-gacha-grid">
          {SCENE_PRESETS.map((scene) => {
            const isActiveScene = activeGachaSlot?.sourceId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleRunSceneGacha(scene.id)}
                style={{
                  minHeight: '52px',
                  background: isActiveScene ? '#fefce8' : '#ffffff',
                  border: isActiveScene ? '2px solid #16a34a' : '1.5px solid #4ade80',
                  borderRadius: '12px',
                  padding: '10px 12px',
                  textAlign: 'left',
                  boxShadow: '0 2px 6px rgba(22, 163, 74, 0.08)',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#14532d' }}>
                  {scene.label}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#15803d', marginTop: '2px' }}>
                  {scene.subLabel}
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleRandomInStockGacha}
            style={{
              minHeight: '52px',
              background: '#16a34a',
              color: '#ffffff',
              borderRadius: '12px',
              padding: '10px 12px',
              textAlign: 'left',
              boxShadow: '0 3px 10px rgba(22, 163, 74, 0.25)',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>
              🎲 家の在庫100%ガチャ
            </div>
            <div style={{ fontSize: '0.78rem', opacity: 0.94, marginTop: '2px' }}>
              今あるストックだけからランダム3〜4品を選出！
            </div>
          </button>
        </div>

        {/* ガチャ結果：ビジュアル食材タグスロット（📌ピン留め再抽選対応） ＆ 栄養サマリー ＆ 外部動画・写真レシピ即直行デッキ */}
        {activeGachaSlot && selectedIngredients.length > 0 && (() => {
          const activePinCount = selectedIngredients.filter((i) =>
            pinnedGachaIds.includes(i.id)
          ).length;
          const isAllPinned =
            selectedIngredients.length > 0 && activePinCount === selectedIngredients.length;

          return (
            <div
              style={{
                marginTop: '10px',
                background: '#ffffff',
                border: '2px solid #4ade80',
                borderRadius: '14px',
                padding: '11px 13px',
                boxShadow: '0 6px 16px rgba(22, 163, 74, 0.12)',
              }}
            >
              {/* 1段目：シーンバッジ・ルートバッジ（ピン留め時はルート固定表示）・在庫一致・再抽選ボタン */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '6px',
                  marginBottom: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      background: '#16a34a',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.7rem',
                      padding: '2px 8px',
                      borderRadius: '999px',
                    }}
                  >
                    {activeGachaSlot.sceneLabel}
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      background: activePinCount > 0 ? '#fef3c7' : '#f1f5f9',
                      border: activePinCount > 0 ? '1px solid #f59e0b' : '1px solid #cbd5e1',
                      color: activePinCount > 0 ? '#92400e' : '#334155',
                      fontWeight: 800,
                      fontSize: '0.7rem',
                      padding: '2px 8px',
                      borderRadius: '999px',
                    }}
                  >
                    {activePinCount > 0 && <Lock size={11} />}
                    <span>
                      {activeGachaSlot.routeBadge}
                      {activePinCount > 0 ? '（同ルート固定中）' : ''}
                    </span>
                  </span>
                  <span style={{ fontWeight: 800, color: '#15803d', fontSize: '0.72rem' }}>
                    📦 家在庫: {selectedIngredients.filter((i) => hasStock(i.id)).length} / {selectedIngredients.length}品
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {activePinCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setPinnedGachaIds([])}
                      style={{
                        minHeight: '44px',
                        background: '#fffbeb',
                        border: '1px solid #fcd34d',
                        color: '#92400e',
                        fontWeight: 800,
                        fontSize: '0.88rem',
                        padding: '8px 14px',
                        borderRadius: '999px',
                      }}
                    >
                      ピン全解除 ({activePinCount})
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAllPinned}
                    onClick={handleRerollCurrentGacha}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      minHeight: '44px',
                      background: isAllPinned
                        ? '#f1f5f9'
                        : activePinCount > 0
                        ? '#f59e0b'
                        : '#16a34a',
                      color: isAllPinned ? '#94a3b8' : '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      padding: '8px 14px',
                      borderRadius: '999px',
                      cursor: isAllPinned ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <Dices size={15} />
                    <span>
                      {isAllPinned
                        ? '全タグ固定中'
                        : activePinCount > 0
                        ? '固定以外を再抽選'
                        : 'もう1回ランダム抽選'}
                    </span>
                  </button>
                </div>
              </div>

              {/* 2段目：選出された食材タグスロット（タップで📌ピン留めロック／解除） */}
              <div
                style={{
                  padding: '8px 10px',
                  background: '#f8fafc',
                  borderRadius: '10px',
                  border: '1px dashed #cbd5e1',
                  marginBottom: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '6px',
                  }}
                >
                  {selectedIngredients.map((item, idx) => {
                    const inStock = hasStock(item.id);
                    const isPinned = pinnedGachaIds.includes(item.id);
                    const slotMeta = activeGachaSlot.slotItems.find(
                      (s) => s.itemId === item.id
                    );

                    return (
                      <React.Fragment key={item.id}>
                        {idx > 0 && (
                          <span style={{ fontWeight: 900, color: '#94a3b8', fontSize: '0.8rem' }}>
                            ×
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleTogglePinGachaItem(item.id)}
                          title={
                            isPinned
                              ? 'タップでピン留めを解除'
                              : 'タップでこの食材を📌ピン留め固定（同じ味ルート内で他の枠だけ再抽選できます）'
                          }
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            minHeight: '44px',
                            padding: '8px 12px',
                            borderRadius: '999px',
                            background: isPinned
                              ? '#fef3c7'
                              : inStock
                              ? '#dcfce7'
                              : '#ffffff',
                            border: isPinned
                              ? '2px solid #f59e0b'
                              : inStock
                              ? '1.5px solid #4ade80'
                              : '1px solid #cbd5e1',
                            fontWeight: 800,
                            fontSize: '0.84rem',
                            color: '#0f172a',
                            boxShadow: isPinned
                              ? '0 2px 6px rgba(245, 158, 11, 0.25)'
                              : 'none',
                          }}
                        >
                          {slotMeta && (
                            <span
                              style={{
                                fontSize: '0.62rem',
                                color: isPinned ? '#92400e' : '#64748b',
                                fontWeight: 700,
                              }}
                            >
                              [{slotMeta.slotLabel}]
                            </span>
                          )}
                          <span>{item.emoji}</span>
                          <span>{item.hashtag}</span>
                          {inStock && (
                            <span
                              style={{
                                fontSize: '0.63rem',
                                background: '#16a34a',
                                color: '#fff',
                                padding: '0 5px',
                                borderRadius: '999px',
                              }}
                            >
                              在庫◎
                            </span>
                          )}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '2px',
                              fontSize: '0.65rem',
                              color: isPinned ? '#b45309' : '#94a3b8',
                              marginLeft: '2px',
                            }}
                          >
                            <Pin size={11} />
                            {isPinned ? '固定中' : ''}
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '8px', lineHeight: 1.5 }}>
                  📌 ヒント：使いたい食材チップをタップすると<strong>ピン留め固定</strong>でき、同じ味ルート内で相棒の野菜や味付けだけを次々ガチャ変更できます
                </div>
              </div>

              {/* 3段目：1食リアルタイム栄養プレビュー ＆ スクロール不要の外部写真・動画レシピ直行ボタン */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexWrap: 'wrap',
                    fontSize: '0.9rem',
                    fontWeight: 800,
                    color: '#334155',
                  }}
                >
                  <span style={{ background: '#fff7ed', color: '#c2410c', padding: '4px 9px', borderRadius: '8px' }}>
                    🔥 約{singleSelectionQuickSummary.calories}kcal
                  </span>
                  <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '4px 9px', borderRadius: '8px' }}>
                    💪 タンパク {singleSelectionQuickSummary.protein}g
                  </span>
                  <span style={{ background: '#f1f5f9', color: '#475569', padding: '4px 9px', borderRadius: '8px' }}>
                    🧂 塩分 {singleSelectionQuickSummary.salt}g
                  </span>
                </div>

                <div className="gacha-ext-links">
                  <a
                    href={getExternalRecipeUrl('kurashiru')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-site-btn site-kurashiru"
                    style={{ minHeight: '44px', padding: '8px 12px', fontSize: '0.86rem', borderRadius: '10px' }}
                  >
                    <span>🎬 クラシル動画で見る</span>
                    <ExternalLink size={14} />
                  </a>
                  <a
                    href={getExternalRecipeUrl('cookpad')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-site-btn site-cookpad"
                    style={{ minHeight: '44px', padding: '8px 12px', fontSize: '0.86rem', borderRadius: '10px' }}
                  >
                    <span>🍳 クックパッド写真で見る</span>
                    <ExternalLink size={14} />
                  </a>
                  <a
                    href={getExternalRecipeUrl('youtube')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-site-btn site-youtube"
                    style={{ minHeight: '44px', padding: '8px 12px', fontSize: '0.86rem', borderRadius: '10px' }}
                  >
                    <span>▶️ YouTube</span>
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* 1. ずぼらクックモード切り替えバー */}
      <div className={`zubora-mode-card ${zuboraMode ? 'is-on' : 'is-off'}`}>
        <div className="zubora-mode-top">
          <div className="zubora-mode-info">
            <span className="zubora-bolt-icon">
              <Zap size={18} />
            </span>
            <div>
              <div className="zubora-mode-title">
                ⚡ ずぼらクックモード
                <span className={`mode-status-pill ${zuboraMode ? 'on' : 'off'}`}>
                  {zuboraMode ? 'ON (時短・洗い物最小)' : 'OFF (通常検索)'}
                </span>
              </div>
              <p className="zubora-mode-desc">
                ONにすると「レンジ・ワンパン・包丁不要」を検索条件に自動付与します（調理ハック39選は③図鑑タブに収録）
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={zuboraMode}
            className={`zubora-switch-btn ${zuboraMode ? 'checked' : ''}`}
            onClick={() => setZuboraMode(!zuboraMode)}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        {zuboraMode && (
          <div className="zubora-kw-chips">
            {ZUBORA_KEYWORDS.map((kw) => {
              const active = selectedZuboraKeywords.includes(kw.id);
              return (
                <button
                  key={kw.id}
                  type="button"
                  className={`zubora-kw-chip ${active ? 'active' : ''}`}
                  onClick={() => toggleZuboraKeyword(kw.id)}
                >
                  {kw.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. ハッシュタグ食材セレクター（初期スリム表示＋ワンタップ全展開） */}
      <section className="section-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              # 食材・飲料・調味料ハッシュタグ選択（全{INGREDIENTS_MASTER.length}品目）
            </h3>
            <p className="section-subtitle">
              {isSlimDefaultMode
                ? '現在は「📦 在庫あり食材 ＋ よく使う定番30品」をスリム表示中（カテゴリ選択・検索・下のボタンで全展開）'
                : '緑の「在庫」マークは家の在庫帳簿（タブ②）と自動連動しています'}
            </p>
          </div>
          <div className="header-quick-actions">
            <input
              type="text"
              placeholder="🔍 タグ検索 (例: 豆苗, 塩サバ, 豆乳...)"
              value={tagSearchQuery}
              onChange={(e) => setTagSearchQuery(e.target.value)}
              className="shopping-memo-input tag-search-input"
            />
            <button
              type="button"
              className={`stock-filter-btn ${onlyInStock ? 'active' : ''}`}
              onClick={() => setOnlyInStock(!onlyInStock)}
            >
              <PackageCheck size={15} />
              <span>{onlyInStock ? '在庫ありのみ表示中' : '📦 在庫ありに絞る'}</span>
            </button>
            {selectedIds.length > 0 && (
              <button type="button" className="clear-tags-btn" onClick={handleClearSelectionWithUndo}>
                <RotateCcw size={14} aria-hidden="true" /> リセット
              </button>
            )}
          </div>
        </div>

        {/* カテゴリタブ */}
        <div className="category-scroll-tabs">
          <button
            type="button"
            className={`cat-tab-btn ${activeCategory === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveCategory('ALL')}
          >
            {isSlimDefaultMode ? '⭐ 定番・在庫あり' : `すべて (${INGREDIENTS_MASTER.length})`}
          </button>
          {(Object.keys(CATEGORY_LABELS) as IngredientCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`cat-tab-btn ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {CATEGORY_LABELS[cat].emoji} {CATEGORY_LABELS[cat].label}
            </button>
          ))}
        </div>

        {/* ハッシュタグ一覧 */}
        <div className="hashtag-grid">
          {displayedIngredients.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const inStock = hasStock(item.id);
            const stockRec = stockMap[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={`hashtag-chip ${isSelected ? 'selected' : ''} ${inStock ? 'in-stock' : ''}`}
                onClick={() => onToggleIngredient(item.id)}
              >
                <span className="hashtag-emoji">{item.emoji}</span>
                <span className="hashtag-text">{item.hashtag}</span>
                {inStock && (
                  <span className="stock-dot-badge" title="家に在庫あり">
                    {item.isSeasoning
                      ? stockRec?.statusLevel === 'low'
                        ? '残少'
                        : '在庫◎'
                      : `${stockRec?.quantity}${item.defaultUnit}`}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 2-①：[＋ 全品目を開く] / [折りたたむ] トグルボタン */}
        {activeCategory === 'ALL' && !onlyInStock && !tagSearchQuery.trim() && (
          <div style={{ marginTop: '12px', textAlign: 'center' }}>
            {!isAllTagsExpanded ? (
              <button
                type="button"
                onClick={() => setIsAllTagsExpanded(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  minHeight: '44px',
                  padding: '10px 18px',
                  borderRadius: '999px',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  color: '#0f172a',
                }}
              >
                <ChevronDown size={16} />
                <span>＋ 全{INGREDIENTS_MASTER.length}品目を開く（他 {hiddenTagsCount}品を表示）</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsAllTagsExpanded(false)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  minHeight: '44px',
                  padding: '10px 18px',
                  borderRadius: '999px',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  color: '#475569',
                }}
              >
                <ChevronUp size={15} />
                <span>定番・在庫ありのみに折りたたむ</span>
              </button>
            )}
          </div>
        )}

        {/* 選択中のタグ＆図鑑ワンタップ確認バー */}
        {selectedIngredients.length > 0 && (
          <div className="selected-summary-bar">
            <div className="selected-tags-row">
              <span className="selected-count-label">
                選択中 ({selectedIngredients.length}品):
              </span>
              {selectedIngredients.map((item) => (
                <div key={item.id} className="selected-mini-pill">
                  <span>
                    {item.emoji} {item.name}
                  </span>
                  <button
                    type="button"
                    className="pill-info-btn"
                    title="保存方法・下処理を見る"
                    onClick={() => onOpenEncyclopediaItem(item.id)}
                  >
                    <BookOpen size={12} /> 図鑑
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. 外部レシピサイト丸投げ検索ボタン群 */}
      <section className="section-card search-launch-card" id="external-search-section">
        <div className="query-preview-box">
          <span className="query-preview-label">🔍 自動生成された検索キーワード:</span>
          <code className="query-preview-code">{searchQueryString}</code>
        </div>
        <div className="external-sites-grid">
          <a
            href={getExternalRecipeUrl('cookpad')}
            target="_blank"
            rel="noopener noreferrer"
            className="ext-site-btn site-cookpad"
          >
            <span>🍳 クックパッドで検索</span>
            <ExternalLink size={15} />
          </a>
          <a
            href={getExternalRecipeUrl('kurashiru')}
            target="_blank"
            rel="noopener noreferrer"
            className="ext-site-btn site-kurashiru"
          >
            <span>🎬 クラシルで動画検索</span>
            <ExternalLink size={15} />
          </a>
          <a
            href={getExternalRecipeUrl('rakuten')}
            target="_blank"
            rel="noopener noreferrer"
            className="ext-site-btn site-rakuten"
          >
            <span>📕 楽天レシピで検索</span>
            <ExternalLink size={15} />
          </a>
          <a
            href={getExternalRecipeUrl('youtube')}
            target="_blank"
            rel="noopener noreferrer"
            className="ext-site-btn site-youtube"
          >
            <span>▶️ YouTubeでレシピ検索</span>
            <ExternalLink size={15} />
          </a>
        </div>
      </section>

        </>
      )}

      {activeSubView === 'nutrition' && (
      <>
      {/* 3食スロット削除直後のUndoバー */}
      {clearedMealSnapshot && (
        <div className="inline-undo-bar" role="status" aria-live="polite">
          <span>{clearedMealSnapshot.label}の記録（{clearedMealSnapshot.ids.length}品）を削除しました</span>
          <button type="button" className="inline-undo-btn" onClick={handleUndoClearMealSlot}>
            <Undo2 size={14} aria-hidden="true" />
            <span>元に戻す</span>
          </button>
        </div>
      )}

      {/* 4. 機能⑤＋機能案②：7角ビジュアル栄養グラフ ＆ 独立塩分メーター ＆ 男女目標切替 */}
      <section className="section-card nutrition-section-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <BarChart3 size={18} className="inline-icon" aria-hidden="true" />
              <span>7角栄養グラフ ＆ 塩分メーター ＆ 3食トラッカー</span>
            </h3>
            <p className="section-subtitle">
              『日本人の食事摂取基準（2025年版）』に基づく男女2段階目標・食物繊維/カリウム独立表示
            </p>
          </div>

          {/* 3-③：目標基準値の2段階切替 [女性標準 / 男性標準] ＋ カロリー表示 */}
          <div className="nutrition-header-controls">
            <div
              className="gender-toggle-group"
              role="group"
              aria-label="目標基準の性別切替"
            >
              <button
                type="button"
                onClick={() => setTargetGender('female')}
                style={{
                  minHeight: '44px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: targetGender === 'female' ? '#ec4899' : 'transparent',
                  color: targetGender === 'female' ? '#ffffff' : '#475569',
                }}
              >
                👩 女性標準 (塩6.5g)
              </button>
              <button
                type="button"
                onClick={() => setTargetGender('male')}
                style={{
                  minHeight: '44px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: targetGender === 'male' ? '#2563eb' : 'transparent',
                  color: targetGender === 'male' ? '#ffffff' : '#475569',
                }}
              >
                👨 男性標準 (塩7.5g)
              </button>
            </div>

            <div className="calorie-pill">
              <Flame size={15} />
              <span>
                {nutritionViewMode === 'daily' ? '1日合計 約 ' : '1食 約 '}
                {Math.round(totalNutrition.calories)} kcal
              </span>
            </div>
          </div>
        </div>

        {/* 4. 1日3食トータル栄養トラッカー（外食ワンタップ記録＆本日自動リセット対応） */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '10px 12px',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <CalendarCheck size={16} color="#0284c7" />
              <strong style={{ fontSize: '0.82rem', color: '#0f172a' }}>
                📅 1日3食トラッカー（本日 {dailyLog.dateKey}・日付変更で自動リセット）
              </strong>
            </div>

            <div className="tracker-mode-group">
              <button
                type="button"
                onClick={() => setNutritionViewMode('single')}
                style={{
                  minHeight: '44px',
                  fontSize: '0.83rem',
                  fontWeight: 800,
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: nutritionViewMode === 'single' ? '#16a34a' : '#e2e8f0',
                  color: nutritionViewMode === 'single' ? '#ffffff' : '#475569',
                }}
              >
                🍽️ 今の1食グラフ
              </button>
              <button
                type="button"
                onClick={() => setNutritionViewMode('daily')}
                style={{
                  minHeight: '44px',
                  fontSize: '0.83rem',
                  fontWeight: 800,
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: nutritionViewMode === 'daily' ? '#0284c7' : '#e2e8f0',
                  color: nutritionViewMode === 'daily' ? '#ffffff' : '#475569',
                }}
              >
                📅 今日1日トータル診断
              </button>
            </div>
          </div>

          {/* 朝・昼・晩の3スロット表示 ＋ 外食ワンタップ記録ボタン */}
          <div className="meal-tracker-slots-grid">
            {(
              [
                { slot: 'breakfast' as MealSlot, label: '🌅 朝食', data: dailyLog.breakfast },
                { slot: 'lunch' as MealSlot, label: '☀️ 昼食', data: dailyLog.lunch },
                { slot: 'dinner' as MealSlot, label: '🌙 夕食', data: dailyLog.dinner },
              ] as const
            ).map(({ slot, label, data }) => (
              <div
                key={slot}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '8px 10px',
                  fontSize: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong>{label}</strong>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleRecordToMealSlot(slot)}
                      style={{
                        minHeight: '44px',
                        background: '#e0f2fe',
                        color: '#0369a1',
                        fontWeight: 800,
                        fontSize: '0.82rem',
                        padding: '8px 12px',
                        borderRadius: '999px',
                      }}
                    >
                      ＋今のタグを記録
                    </button>
                    {data.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleClearMealSlot(slot)}
                        title="クリア"
                        style={{
                          minWidth: '44px',
                          minHeight: '44px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#64748b',
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {/* 自炊しなかった日の外食・コンビニ1タップ記録ボタン */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {EXTERNAL_MEAL_PRESETS.map((ext) => {
                    const isActiveExt = data.includes(ext.id);
                    return (
                      <button
                        key={ext.id}
                        type="button"
                        onClick={() => handleRecordToMealSlot(slot, [ext.id])}
                        style={{
                          minHeight: '44px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: isActiveExt ? '#f59e0b' : '#f8fafc',
                          color: isActiveExt ? '#ffffff' : '#475569',
                          border: isActiveExt ? '1px solid #d97706' : '1px solid #cbd5e1',
                        }}
                      >
                        {ext.shortBtnLabel}
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    color: data.length > 0 ? '#334155' : '#94a3b8',
                    fontSize: '0.72rem',
                  }}
                >
                  {renderSlotSummary(data)}
                  {slot === 'dinner' && data.length === 0 && nutritionViewMode === 'daily' && (
                    <span style={{ color: '#0284c7', fontWeight: 700 }}>
                      （現在選択中のタグを夕食として合算シミュレーション中）
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* 計算対象の目安量チップ（タップ時のみ倍率 [×0.5][×1][×2] を切替） */}
          {activeGraphIngredients.length > 0 && (
            <div
              style={{
                marginTop: '8px',
                paddingTop: '8px',
                borderTop: '1px dashed #cbd5e1',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '5px',
                  fontSize: '0.72rem',
                }}
              >
                <span style={{ fontWeight: 800, color: '#475569' }}>
                  📐 計算目安量（タップで量調整）:
                </span>
                {Array.from(
                  new Map(activeGraphIngredients.map((item) => [item.id, item])).values()
                ).map((item) => {
                  const mult = getPortion(item.id);
                  const isEditing = editingPortionId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setEditingPortionId(isEditing ? null : item.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        minHeight: '44px',
                        padding: '8px 12px',
                        borderRadius: '999px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        background: isEditing
                          ? '#0284c7'
                          : mult !== 1
                          ? '#fef3c7'
                          : '#ffffff',
                        color: isEditing
                          ? '#ffffff'
                          : mult !== 1
                          ? '#92400e'
                          : '#334155',
                        border: isEditing
                          ? '1px solid #0284c7'
                          : mult !== 1
                          ? '1px solid #f59e0b'
                          : '1px solid #cbd5e1',
                      }}
                    >
                      <span>
                        {item.emoji} {item.name.split('（')[0]} ({item.nutrition.unitLabel})
                      </span>
                      {mult !== 1 && (
                        <strong
                          style={{
                            color: isEditing ? '#fff' : '#d97706',
                            fontSize: '0.7rem',
                          }}
                        >
                          ×{mult}
                        </strong>
                      )}
                    </button>
                  );
                })}
              </div>

              {editingPortionId &&
                (() => {
                  const targetItem = resolveTrackableItem(editingPortionId);
                  if (!targetItem) return null;
                  const currentMult = getPortion(targetItem.id);
                  return (
                    <div
                      style={{
                        marginTop: '6px',
                        background: '#e0f2fe',
                        border: '1px solid #7dd3fc',
                        borderRadius: '8px',
                        padding: '6px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '6px',
                        fontSize: '0.74rem',
                      }}
                    >
                      <span style={{ fontWeight: 800, color: '#0369a1' }}>
                        {targetItem.emoji} {targetItem.name}（基準: {targetItem.nutrition.unitLabel}）の量：
                      </span>
                      <div style={{ display: 'flex', gap: '5px' }}>
                        {[
                          { mult: 0.5, label: '×0.5 (半分)' },
                          { mult: 1, label: '×1 (標準)' },
                          { mult: 2, label: '×2 (2倍)' },
                        ].map((opt) => (
                          <button
                            key={opt.mult}
                            type="button"
                            onClick={() => setPortion(targetItem.id, opt.mult)}
                            style={{
                              minHeight: '44px',
                              padding: '8px 12px',
                              borderRadius: '999px',
                              fontWeight: 800,
                              fontSize: '0.82rem',
                              background: currentMult === opt.mult ? '#0284c7' : '#ffffff',
                              color: currentMult === opt.mult ? '#ffffff' : '#0369a1',
                              border: '1px solid #38bdf8',
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
            </div>
          )}
        </div>

        {/* 3-②：独立した「🧂 塩分（食塩相当量）メーター」（上限管理ゲージ） */}
        <div
          style={{
            background:
              saltRatioPct >= 100
                ? '#fef2f2'
                : saltRatioPct >= 75
                ? '#fffbeb'
                : '#f8fafc',
            border:
              saltRatioPct >= 100
                ? '1.5px solid #ef4444'
                : saltRatioPct >= 75
                ? '1.5px solid #f59e0b'
                : '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '10px 14px',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px',
              marginBottom: '6px',
            }}
          >
            <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a' }}>
              🧂 塩分（食塩相当量）上限メーター
              <small style={{ fontWeight: 600, color: '#64748b', marginLeft: '6px' }}>
                （{targetGender === 'female' ? '女性1日目標 6.5g未満' : '男性1日目標 7.5g未満'}）
              </small>
            </span>
            <strong
              style={{
                fontSize: '0.9rem',
                color:
                  saltRatioPct >= 100
                    ? '#dc2626'
                    : saltRatioPct >= 75
                    ? '#d97706'
                    : '#0f172a',
              }}
            >
              {totalNutrition.salt.toFixed(2)}g{' '}
              <small style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                / {nutritionViewMode === 'daily' ? '1日上限' : '1食目安'} {activeSaltLimit.toFixed(1)}g
                （1日枠の{dailySaltSharePct}%）
              </small>
            </strong>
          </div>

          <div
            style={{
              height: '11px',
              background: '#e2e8f0',
              borderRadius: '999px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.min(100, saltRatioPct)}%`,
                height: '100%',
                borderRadius: '999px',
                transition: 'width 0.25s ease',
                background:
                  saltRatioPct >= 100
                    ? 'linear-gradient(90deg, #f97316, #dc2626)'
                    : saltRatioPct >= 75
                    ? '#f59e0b'
                    : '#0ea5e9',
              }}
            />
          </div>

          <div
            style={{
              marginTop: '6px',
              fontSize: '0.74rem',
              fontWeight: 700,
              color:
                saltRatioPct >= 100
                  ? '#b91c1c'
                  : saltRatioPct >= 75
                  ? '#92400e'
                  : '#475569',
            }}
          >
            {saltRatioPct >= 100
              ? '🚨 塩分上限オーバー！スープの飲み干しや追い醤油を控え、豆苗・ほうれん草・トマトジュース・キウイ・わかめ等の「カリウム」を足して塩分排出を促しましょう！'
              : saltRatioPct >= 75
              ? '⚠️ 塩分やや高めです。お酢・レモン汁・大葉・すりごま・スパイスを活用すると塩を足さずに満足感がUPします。'
              : '✅ 塩分は適正範囲内です（ゆとりをもってコントロールできています）。'}
          </div>
        </div>

        {/* 安全・過剰摂取・吸収阻害・乾麺塩分トラップ警告 */}
        {safetyAndSynergyAlerts.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
            {safetyAndSynergyAlerts.map((al) => (
              <div
                key={al.id}
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  fontSize: '0.77rem',
                  fontWeight: 700,
                  lineHeight: 1.45,
                  background:
                    al.level === 'danger'
                      ? '#fef2f2'
                      : al.level === 'warn'
                      ? '#fffbeb'
                      : '#eff6ff',
                  border:
                    al.level === 'danger'
                      ? '1.5px solid #f87171'
                      : al.level === 'warn'
                      ? '1.5px solid #fbbf24'
                      : '1.5px solid #93c5fd',
                  color:
                    al.level === 'danger'
                      ? '#991b1b'
                      : al.level === 'warn'
                      ? '#92400e'
                      : '#1e3a8a',
                }}
              >
                {al.text}
              </div>
            ))}
          </div>
        )}

        {/* ちょい足しワンポイントアドバイスカード */}
        <div className="choitashi-advice-box">
          <div className="choitashi-headline">{choiTashiAdvice.lackingLabel}</div>
          <p className="choitashi-desc">{choiTashiAdvice.message}</p>
          {choiTashiAdvice.suggestions.length > 0 && (
            <div className="choitashi-cards">
              {choiTashiAdvice.suggestions.map(({ item, reason, inStock }) => (
                <div key={item.id} className="choitashi-item-card">
                  <div className="choitashi-item-info">
                    <div className="choitashi-item-name">
                      <span className="choitashi-emoji">{item.emoji}</span>
                      <strong>＋ {item.name}</strong>
                      <span className="choitashi-unit">({item.nutrition.unitLabel})</span>
                      {inStock && <span className="choitashi-stock-tag">📦 家に在庫あり！</span>}
                    </div>
                    <p className="choitashi-reason">{reason}</p>
                  </div>
                  <button
                    type="button"
                    className="choitashi-add-btn"
                    onClick={() => onToggleIngredient(item.id)}
                  >
                    <PlusCircle size={15} />
                    <span>タグに追加</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7角形レーダーチャート ＋ 7本の充足プログレスバー（動物性/植物性タンパク＋6栄養素） */}
        <div className="nutrition-visual-grid">
          {/* 左：7角SVGレーダーチャート */}
          <div className="radar-chart-box">
            <svg viewBox="0 0 190 190" className="nutrition-radar-svg">
              {[100, 66, 33].map((level) => (
                <polygon
                  key={level}
                  points={getRadarPolygonPoints(new Array(radarAxes.length).fill(level))}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="1"
                  strokeDasharray={level === 100 ? 'none' : '3 3'}
                />
              ))}
              {radarAxes.map((axis, idx) => {
                const angle = (Math.PI * 2 * idx) / radarAxes.length - Math.PI / 2;
                const x2 = 95 + 68 * Math.cos(angle);
                const y2 = 95 + 68 * Math.sin(angle);
                const labelX = 95 + 84 * Math.cos(angle);
                const labelY = 95 + 83 * Math.sin(angle);
                return (
                  <g key={axis.label}>
                    <line x1="95" y1="95" x2={x2} y2={y2} stroke="#e2e8f0" strokeWidth="1" />
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="radar-axis-text"
                    >
                      {axis.label}
                    </text>
                  </g>
                );
              })}
              <polygon
                points={getRadarPolygonPoints(radarAxes.map((a) => a.value))}
                fill={
                  nutritionViewMode === 'daily'
                    ? 'rgba(2, 132, 199, 0.28)'
                    : 'rgba(22, 163, 74, 0.28)'
                }
                stroke={nutritionViewMode === 'daily' ? '#0284c7' : '#16a34a'}
                strokeWidth="2.5"
              />
            </svg>
            <div className="radar-caption">
              {nutritionViewMode === 'daily'
                ? `外枠＝1日3食目標（${targetGender === 'female' ? '女性' : '男性'}基準100%）`
                : `外枠＝1食目標（${targetGender === 'female' ? '女性' : '男性'}基準100%）`}
            </div>
          </div>

          {/* 右：7栄養素プログレスバー（①タンパク質合計＋②〜⑦独立6バー） */}
          <div className="nutrient-bars-box">
            {/* ① タンパク質合計 (動物性・植物性区別) */}
            <div className="protein-breakdown-card">
              <div className="protein-header-row">
                <span className="protein-title">① タンパク質合計 (動物性・植物性区別)</span>
                <strong className="protein-total-val">
                  {totalProtein.toFixed(1)}g{' '}
                  <small>/ 目標{activeTargets.totalProtein}g ({nutrientPercentages.protein}%)</small>
                </strong>
              </div>
              <div className="protein-stacked-bar">
                <div
                  className="protein-bar-animal"
                  style={{
                    width: `${Math.min(
                      100,
                      (totalNutrition.animalProtein / activeTargets.totalProtein) * 100
                    )}%`,
                  }}
                  title={`動物性タンパク質: ${totalNutrition.animalProtein.toFixed(1)}g`}
                />
                <div
                  className="protein-bar-plant"
                  style={{
                    width: `${Math.min(
                      100 -
                        Math.min(
                          100,
                          (totalNutrition.animalProtein / activeTargets.totalProtein) * 100
                        ),
                      (totalNutrition.plantProtein / activeTargets.totalProtein) * 100
                    )}%`,
                  }}
                  title={`植物性タンパク質: ${totalNutrition.plantProtein.toFixed(1)}g`}
                />
              </div>
              <div className="protein-legend-row">
                <span className="legend-item animal">
                  🥩 動物性: <strong>{totalNutrition.animalProtein.toFixed(1)}g</strong> ({animalRatio}%)
                </span>
                <span className="legend-item plant">
                  🌱 植物性: <strong>{totalNutrition.plantProtein.toFixed(1)}g</strong> ({plantRatio}%)
                </span>
              </div>
            </div>

            {/* ②〜⑦ 独立した6本のビタミン・ミネラル・食物繊維バー（食物繊維とカリウムを完全分離！） */}
            <div className="micro-bars-list">
              {[
                {
                  label: '② ビタミン総合',
                  valText: `${Math.round(totalNutrition.vitaminScore)}点 / ${activeTargets.vitaminScore}点`,
                  pct: nutrientPercentages.vitamin,
                  color: '#f59e0b',
                },
                {
                  label: '③ 鉄分 (貧血予防)',
                  valText: `${totalNutrition.iron.toFixed(1)}mg / ${activeTargets.iron.toFixed(1)}mg`,
                  pct: nutrientPercentages.iron,
                  color: '#ef4444',
                },
                {
                  label: '④ カルシウム',
                  valText: `${Math.round(totalNutrition.calcium)}mg / ${activeTargets.calcium}mg`,
                  pct: nutrientPercentages.calcium,
                  color: '#3b82f6',
                },
                {
                  label: '⑤ マグネシウム',
                  valText: `${Math.round(totalNutrition.magnesium)}mg / ${activeTargets.magnesium}mg`,
                  pct: nutrientPercentages.magnesium,
                  color: '#8b5cf6',
                },
                {
                  label: '⑥ 食物繊維 (腸活・血糖)',
                  valText: `${totalNutrition.fiber.toFixed(1)}g / ${activeTargets.fiber.toFixed(1)}g`,
                  pct: nutrientPercentages.fiber,
                  color: '#10b981',
                },
                {
                  label: '⑦ カリウム (むくみ・塩分排出)',
                  valText: `${Math.round(totalNutrition.potassium)}mg / ${activeTargets.potassium}mg`,
                  pct: nutrientPercentages.potassium,
                  color: '#0d9488',
                },
              ].map((bar) => (
                <div key={bar.label} className="micro-bar-row">
                  <div className="micro-bar-labels">
                    <span>{bar.label}</span>
                    <span className="micro-val-text">
                      {bar.valText} ({bar.pct}%)
                    </span>
                  </div>
                  <div className="micro-bar-track">
                    <div
                      className="micro-bar-fill"
                      style={{
                        width: `${Math.min(100, bar.pct)}%`,
                        backgroundColor: bar.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pfc-mini-summary">
              <span>
                脂質: <strong>{totalNutrition.fat.toFixed(1)}g</strong>
              </span>
              <span>
                炭水化物: <strong>{totalNutrition.carbs.toFixed(1)}g</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. 画面文脈連動型おすすめ枠 */}
      </>
      )}

      <AffiliateBanner contextTab="recipe" />

      {/* 2-②：タグ1つ以上選択時に常駐する片手操作用「フローティング検索 ＆ 在庫-1バー」 */}
      {selectedIds.length > 0 && (
        <div className="recipe-floating-bar-wrap">
          {/* 外部レシピサイト即選択ミニドロワー */}
          {isFloatingSearchOpen && (
            <div
              style={{
                background: '#ffffff',
                border: '2px solid #16a34a',
                borderRadius: '14px',
                padding: '10px 12px',
                marginBottom: '6px',
                boxShadow: '0 10px 30px rgba(15, 23, 42, 0.22)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                  fontSize: '0.94rem',
                  gap: '8px',
                }}
              >
                <strong style={{ color: '#0f172a' }}>
                  🔍 「{searchQueryString}」を開くサイトを選択：
                </strong>
                <button
                  type="button"
                  onClick={() => setIsFloatingSearchOpen(false)}
                  aria-label="閉じる"
                  style={{
                    minWidth: '44px',
                    minHeight: '44px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#475569',
                  }}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="floating-search-grid">
                <a
                  href={getExternalRecipeUrl('cookpad')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ext-site-btn site-cookpad"
                  style={{ minHeight: '44px', padding: '10px 12px', fontSize: '0.88rem' }}
                  onClick={() => setIsFloatingSearchOpen(false)}
                >
                  <span>🍳 クックパッド</span>
                  <ExternalLink size={14} />
                </a>
                <a
                  href={getExternalRecipeUrl('kurashiru')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ext-site-btn site-kurashiru"
                  style={{ minHeight: '44px', padding: '10px 12px', fontSize: '0.88rem' }}
                  onClick={() => setIsFloatingSearchOpen(false)}
                >
                  <span>🎬 クラシル動画</span>
                  <ExternalLink size={14} />
                </a>
                <a
                  href={getExternalRecipeUrl('rakuten')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ext-site-btn site-rakuten"
                  style={{ minHeight: '44px', padding: '10px 12px', fontSize: '0.88rem' }}
                  onClick={() => setIsFloatingSearchOpen(false)}
                >
                  <span>📕 楽天レシピ</span>
                  <ExternalLink size={14} />
                </a>
                <a
                  href={getExternalRecipeUrl('youtube')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ext-site-btn site-youtube"
                  style={{ minHeight: '44px', padding: '10px 12px', fontSize: '0.88rem' }}
                  onClick={() => setIsFloatingSearchOpen(false)}
                >
                  <span>▶️ YouTube</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          )}

          {/* 3食トラッカー記録 ＆ 在庫 -1 ワンタップ統合ミニドロワー */}
          {isFloatingConsumeOpen && (
            <div
              style={{
                background: '#ffffff',
                border: '2px solid #f59e0b',
                borderRadius: '14px',
                padding: '10px 12px',
                marginBottom: '6px',
                boxShadow: '0 10px 30px rgba(15, 23, 42, 0.22)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px',
                  fontSize: '0.94rem',
                  gap: '8px',
                }}
              >
                <strong style={{ color: '#0f172a' }}>
                  🍽️ 選んだ{selectedIds.length}品を「食事記録 ＆ 在庫 -1」一括実行：
                </strong>
                <button
                  type="button"
                  onClick={() => setIsFloatingConsumeOpen(false)}
                  aria-label="閉じる"
                  style={{
                    minWidth: '44px',
                    minHeight: '44px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#475569',
                  }}
                >
                  <X size={20} />
                </button>
              </div>
              <p style={{ fontSize: '0.84rem', color: '#475569', margin: '0 0 8px 0' }}>
                ※生鮮・消費食材のみ在庫を -1 し、醤油・塩・油などの常備調味料は自動で維持します
              </p>

              <div className="floating-consume-grid">
                <button
                  type="button"
                  className="floating-consume-meal-btn"
                  onClick={() => handleRecordAndConsumeUnified('breakfast', '朝食')}
                >
                  朝食に記録 ＆ 在庫 -1
                </button>
                <button
                  type="button"
                  className="floating-consume-meal-btn"
                  onClick={() => handleRecordAndConsumeUnified('lunch', '昼食')}
                >
                  昼食に記録 ＆ 在庫 -1
                </button>
                <button
                  type="button"
                  className="floating-consume-meal-btn is-primary"
                  onClick={() => handleRecordAndConsumeUnified('dinner', '夕食')}
                >
                  夕食に記録 ＆ 在庫 -1
                </button>
              </div>

              <button
                type="button"
                className="floating-consume-only-btn"
                onClick={() => {
                  onConsumeSelectedStock(selectedIds);
                  setIsFloatingConsumeOpen(false);
                }}
              >
                3食トラッカーには記録せず「使った食材の在庫だけ -1 する」
              </button>
            </div>
          )}

          {/* メインフローティングバー */}
          <div className="floating-action-bar">
            <button
              type="button"
              onClick={() => {
                setIsFloatingSearchOpen(!isFloatingSearchOpen);
                setIsFloatingConsumeOpen(false);
              }}
              className="floating-bar-btn search"
            >
              <Search size={16} />
              <span>レシピ検索 ({selectedIds.length}品)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsFloatingConsumeOpen(!isFloatingConsumeOpen);
                setIsFloatingSearchOpen(false);
              }}
              className="floating-bar-btn consume"
              title="朝・昼・晩への食事記録と、使った生鮮食材の在庫 -1（調味料は維持）をワンタップで実行"
            >
              <UtensilsCrossed size={15} />
              <span>食事記録 ＆ 在庫 -1</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
