// ==========================================
// 🥗 メシトク - メインアプリケーションコンポーネント
// ・買い物・在庫・栄養・レシピを一本化したモバイルファースト4タブUI
// ・ワンタッチ切替式「100gお得計算機」（ヘッダー常駐ボタン）
// ・localStorageによる在庫台帳・買い物リスト安全永続化（破損時自動フォールバック対応）
// ==========================================

import React, { useState, useEffect } from 'react';
import {
  Utensils,
  Package,
  BookOpen,
  HeartPulse,
  Calculator,
  Info,
  ExternalLink,
  WifiOff,
} from 'lucide-react';
import { INGREDIENTS_MASTER } from './data/masterData';
import type { MainTab, StockRecord, ShoppingItem } from './types';
import {
  isPlainObject,
  readSafeStringArray,
  readSafeRecord,
  readSafeObjectArray,
  writeSafeJson,
} from './utils/safeStorage';
import { PriceCalculatorModal } from './components/PriceCalculatorModal';
import { InfoAndDisclaimerModal } from './components/InfoAndDisclaimerModal';
import { RecipeSearchTab } from './components/RecipeSearchTab';
import { StockAndShoppingTab } from './components/StockAndShoppingTab';
import { EncyclopediaTab } from './components/EncyclopediaTab';
import { CravingCounselorTab } from './components/CravingCounselorTab';

const STORAGE_KEYS = {
  STOCK: 'zubora_nutrition_stock_v1',
  SHOPPING: 'zubora_nutrition_shopping_v1',
  SELECTED_TAGS: 'zubora_nutrition_selected_tags_v1',
};

const CONTACT_FORM_URL = 'https://forms.gle/S4cr2mt2ZVBhASXPA';

// 初回起動時に使いやすさをすぐ体感できる初期サンプル在庫
const DEFAULT_INITIAL_STOCK: Record<string, StockRecord> = {
  egg: { ingredientId: 'egg', quantity: 4, updatedAt: new Date().toISOString() },
  natto: { ingredientId: 'natto', quantity: 2, updatedAt: new Date().toISOString() },
  tofu: { ingredientId: 'tofu', quantity: 1, updatedAt: new Date().toISOString() },
  chicken_breast: { ingredientId: 'chicken_breast', quantity: 1, updatedAt: new Date().toISOString() },
  cabbage: { ingredientId: 'cabbage', quantity: 1, updatedAt: new Date().toISOString() },
  pork_slice: { ingredientId: 'pork_slice', quantity: 1, updatedAt: new Date().toISOString() },
  onion: { ingredientId: 'onion', quantity: 2, updatedAt: new Date().toISOString() },
  rice: { ingredientId: 'rice', quantity: 3, updatedAt: new Date().toISOString() },
  mentsuyu: { ingredientId: 'mentsuyu', quantity: 1, statusLevel: 'plenty', updatedAt: new Date().toISOString() },
  mayonnaise: { ingredientId: 'mayonnaise', quantity: 1, statusLevel: 'plenty', updatedAt: new Date().toISOString() },
  soy_sauce: { ingredientId: 'soy_sauce', quantity: 1, statusLevel: 'low', updatedAt: new Date().toISOString() },
  sesame_oil: { ingredientId: 'sesame_oil', quantity: 1, statusLevel: 'plenty', updatedAt: new Date().toISOString() },
  ponzu: { ingredientId: 'ponzu', quantity: 1, statusLevel: 'plenty', updatedAt: new Date().toISOString() },
};

const DEFAULT_INITIAL_SHOPPING: ShoppingItem[] = [
  {
    id: 'init_shop_1',
    ingredientId: 'beansprout',
    name: '🌱 もやし',
    memo: 'レンジ蒸し・炒め物用 1袋',
    checked: false,
    addedAt: new Date().toISOString(),
  },
  {
    id: 'init_shop_2',
    ingredientId: 'komatsuna_spinach',
    name: '🌿 小松菜・ほうれん草',
    memo: '鉄分＆カルシウムちょい足し用',
    checked: false,
    addedAt: new Date().toISOString(),
  },
];

function isValidStockRecord(val: unknown): val is StockRecord {
  return (
    isPlainObject(val) &&
    typeof val.ingredientId === 'string' &&
    typeof val.quantity === 'number' &&
    Number.isFinite(val.quantity)
  );
}

function isValidShoppingItem(val: unknown): val is ShoppingItem {
  return (
    isPlainObject(val) &&
    typeof val.id === 'string' &&
    typeof val.name === 'string' &&
    typeof val.checked === 'boolean'
  );
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MainTab>('recipe');
  const [isCalcOpen, setIsCalcOpen] = useState<boolean>(false);
  const [isInfoOpen, setIsInfoOpen] = useState<boolean>(false);
  const [focusedEncyclopediaId, setFocusedEncyclopediaId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // オフライン／オンライン状態のリアルタイム検知（地下スーパー等の圏外対応）
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 選択中のハッシュタグ（破損データ混入時も安全にフォールバック）
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    readSafeStringArray(STORAGE_KEYS.SELECTED_TAGS, ['chicken_breast', 'cabbage', 'mentsuyu'])
  );

  // 家の在庫台帳データ（破損データ混入時も安全にフォールバック）
  const [stockMap, setStockMap] = useState<Record<string, StockRecord>>(() =>
    readSafeRecord(STORAGE_KEYS.STOCK, DEFAULT_INITIAL_STOCK, isValidStockRecord)
  );

  // 買い物リストデータ（破損データ混入時も安全にフォールバック）
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() =>
    readSafeObjectArray(STORAGE_KEYS.SHOPPING, DEFAULT_INITIAL_SHOPPING, isValidShoppingItem)
  );

  // localStorage自動保存
  useEffect(() => {
    writeSafeJson(STORAGE_KEYS.SELECTED_TAGS, selectedIds);
  }, [selectedIds]);

  useEffect(() => {
    writeSafeJson(STORAGE_KEYS.STOCK, stockMap);
  }, [stockMap]);

  useEffect(() => {
    writeSafeJson(STORAGE_KEYS.SHOPPING, shoppingList);
  }, [shoppingList]);

  // ミニトースト通知表示
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  // タグ選択トグル
  const handleToggleIngredient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 在庫数量の増減
  const handleUpdateStockQuantity = (ingredientId: string, delta: number) => {
    setStockMap((prev) => {
      const current = prev[ingredientId]?.quantity || 0;
      const nextQty = Math.max(0, current + delta);
      return {
        ...prev,
        [ingredientId]: {
          ingredientId,
          quantity: nextQty,
          statusLevel: nextQty > 0 ? 'plenty' : 'out',
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  // 調味料の残量ステータス更新
  const handleSetSeasoningStatus = (
    ingredientId: string,
    level: 'plenty' | 'low' | 'out'
  ) => {
    setStockMap((prev) => ({
      ...prev,
      [ingredientId]: {
        ingredientId,
        quantity: level === 'out' ? 0 : 1,
        statusLevel: level,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  // 買い物リストに追加
  const handleAddShoppingItem = (name: string, memo = '', ingredientId?: string) => {
    const newItem: ShoppingItem = {
      id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ingredientId,
      name,
      memo,
      checked: false,
      addedAt: new Date().toISOString(),
    };
    setShoppingList((prev) => [newItem, ...prev]);
    showToast(`🛒 「${name}」を買い物リストに追加しました`);
  };

  // 買い物リストのチェック切替
  const handleToggleShoppingItem = (id: string) => {
    setShoppingList((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  // 買い物リストから削除
  const handleDeleteShoppingItem = (id: string) => {
    setShoppingList((prev) => prev.filter((item) => item.id !== id));
  };

  // 購入チェック済みアイテムを家の在庫台帳へ一括入庫
  const handleRestockCheckedItems = () => {
    const checkedItems = shoppingList.filter((item) => item.checked);
    if (checkedItems.length === 0) return;

    setStockMap((prev) => {
      const next = { ...prev };
      checkedItems.forEach((shopItem) => {
        if (shopItem.ingredientId) {
          const master = INGREDIENTS_MASTER.find((i) => i.id === shopItem.ingredientId);
          const curQty = next[shopItem.ingredientId]?.quantity || 0;
          next[shopItem.ingredientId] = {
            ingredientId: shopItem.ingredientId,
            quantity: master?.isSeasoning ? 1 : curQty + 1,
            statusLevel: 'plenty',
            updatedAt: new Date().toISOString(),
          };
        }
      });
      return next;
    });

    setShoppingList((prev) => prev.filter((item) => !item.checked));
    showToast(`📦 購入済みの ${checkedItems.length}品 を家の在庫台帳へ入庫しました！`);
  };

  // タブ①から「使った食材の在庫を -1 する（＋任意で食事記録メッセージ連動）」を実行（調味料は自動除外して維持）
  const handleConsumeSelectedStock = (ids: string[], mealRecordLabel?: string) => {
    const decrementedNames: string[] = [];
    const zeroStockConsumables: string[] = [];
    const idsToDecrement: string[] = [];

    ids.forEach((id) => {
      const master = INGREDIENTS_MASTER.find((i) => i.id === id);
      if (!master) return;
      if (master.isSeasoning || master.category === 'seasoning') {
        return;
      }
      const curQty = stockMap[id]?.quantity || 0;
      if (curQty > 0) {
        idsToDecrement.push(id);
        decrementedNames.push(master.name.split('（')[0]);
      } else {
        zeroStockConsumables.push(master.name.split('（')[0]);
      }
    });

    const prefix = mealRecordLabel ? `${mealRecordLabel}に記録 ＆ ` : '🍳 ';

    if (idsToDecrement.length > 0) {
      setStockMap((prev) => {
        const next = { ...prev };
        idsToDecrement.forEach((id) => {
          const curQty = next[id]?.quantity || 0;
          const nextQty = Math.max(0, curQty - 1);
          next[id] = {
            ingredientId: id,
            quantity: nextQty,
            statusLevel: nextQty > 0 ? 'plenty' : 'out',
            updatedAt: new Date().toISOString(),
          };
        });
        return next;
      });
      showToast(`${prefix}${decrementedNames.join('・')} の在庫を -1 しました（調味料は維持）`);
    } else if (mealRecordLabel) {
      showToast(`${mealRecordLabel}に記録しました！（在庫減算対象なし・調味料は維持）`);
    } else if (zeroStockConsumables.length > 0) {
      showToast(`ℹ️ ${zeroStockConsumables.join('・')} は現在在庫0です（調味料は維持）`);
    } else {
      showToast(`ℹ️ 調味料のみ選択されているため在庫は維持されました`);
    }
  };

  // 他タブから特定の食材セットをレシピ検索＆栄養グラフにセットしてジャンプ
  const handleJumpToRecipeWithIngredients = (ids: string[]) => {
    setSelectedIds(ids);
    setActiveTab('recipe');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('🍳 食材タグと栄養グラフをセットしました！');
  };

  // レシピ検索のタグから図鑑を開く
  const handleOpenEncyclopediaItem = (ingredientId: string) => {
    setFocusedEncyclopediaId(ingredientId);
    setActiveTab('encyclopedia');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const uncheckedShoppingCount = shoppingList.filter((s) => !s.checked).length;

  return (
    <div className="app-shell">
      {/* 上部固定ヘッダー：オフライン通知バー（圏外時のみ表示）＋正式タイトル「メシトク」＆「100gお得計算機」常駐ボタン */}
      <header className="app-header">
        {isOffline && (
          <div className="offline-status-bar" role="status" aria-live="polite">
            <WifiOff size={15} />
            <span>オフライン中（計算・在庫機能は利用可能）</span>
          </div>
        )}
        <div className="header-inner">
          <div className="brand-box" onClick={() => setActiveTab('recipe')}>
            <span className="brand-logo">🥗</span>
            <div>
              <h1 className="brand-title">メシトク</h1>
              <p className="brand-tagline">買い物・在庫・栄養・レシピを一本化</p>
            </div>
          </div>

          <button
            type="button"
            className="header-calc-btn"
            onClick={() => setIsCalcOpen(true)}
          >
            <Calculator size={17} />
            <span>100gお得電卓</span>
          </button>
        </div>
      </header>

      {/* トースト通知 */}
      {toastMessage && <div className="app-toast">{toastMessage}</div>}

      {/* メインコンテンツ領域 */}
      <main className="app-main">
        {activeTab === 'recipe' && (
          <RecipeSearchTab
            selectedIds={selectedIds}
            onToggleIngredient={handleToggleIngredient}
            onClearSelection={() => setSelectedIds([])}
            onSetSelection={(ids) => setSelectedIds(ids)}
            stockMap={stockMap}
            onOpenEncyclopediaItem={handleOpenEncyclopediaItem}
            onConsumeSelectedStock={handleConsumeSelectedStock}
          />
        )}

        {activeTab === 'stock' && (
          <StockAndShoppingTab
            stockMap={stockMap}
            onUpdateStockQuantity={handleUpdateStockQuantity}
            onSetSeasoningStatus={handleSetSeasoningStatus}
            shoppingList={shoppingList}
            onAddShoppingItem={handleAddShoppingItem}
            onToggleShoppingItem={handleToggleShoppingItem}
            onDeleteShoppingItem={handleDeleteShoppingItem}
            onRestockCheckedItems={handleRestockCheckedItems}
            selectedRecipeIds={selectedIds}
            onToggleRecipeIngredient={(id) => {
              handleToggleIngredient(id);
              showToast('＃ レシピ検索タグを更新しました');
            }}
            onJumpToRecipeTab={() => {
              setActiveTab('recipe');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeTab === 'encyclopedia' && (
          <EncyclopediaTab
            focusedIngredientId={focusedEncyclopediaId}
            onClearFocusedIngredient={() => setFocusedEncyclopediaId(null)}
            selectedRecipeIds={selectedIds}
            onToggleRecipeIngredient={(id) => {
              handleToggleIngredient(id);
              showToast('＃ レシピ検索タグを更新しました');
            }}
            onIncrementStock={(id) => {
              handleUpdateStockQuantity(id, 1);
              const item = INGREDIENTS_MASTER.find((i) => i.id === id);
              showToast(`📦 「${item?.name}」の在庫を＋1しました`);
            }}
          />
        )}

        {activeTab === 'craving' && (
          <CravingCounselorTab
            stockMap={stockMap}
            onJumpToRecipeWithIngredients={handleJumpToRecipeWithIngredients}
            onAddShoppingItem={handleAddShoppingItem}
          />
        )}

        {/* 共通フッター（免責事項明記・利用規約ヘルプ・お問い合わせフォーム導線） */}
        <footer
          style={{
            marginTop: '18px',
            marginBottom: activeTab === 'recipe' && selectedIds.length > 0 ? '68px' : '12px',
            padding: '14px 12px',
            textAlign: 'center',
            borderTop: '1px dashed #cbd5e1',
            color: '#64748b',
            fontSize: '0.73rem',
            lineHeight: 1.6,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '8px',
            }}
          >
            <button
              type="button"
              onClick={() => setIsInfoOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 14px',
                borderRadius: '999px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                color: '#334155',
                fontWeight: 700,
                fontSize: '0.73rem',
              }}
            >
              <Info size={13} />
              <span>利用規約・免責事項・データ引き継ぎ</span>
            </button>

            <a
              href={CONTACT_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 14px',
                borderRadius: '999px',
                background: '#f0fdf4',
                border: '1px solid #86efac',
                color: '#15803d',
                fontWeight: 700,
                fontSize: '0.73rem',
                textDecoration: 'none',
              }}
            >
              <span>📮 お問い合わせ・ご要望フォーム</span>
              <ExternalLink size={12} />
            </a>
          </div>

          <p style={{ margin: 0 }}>
            ※ 表示される栄養価・価格比較・調理情報は一般的な目安であり、医療・栄養指導や特定の効果を保証するものではありません。
          </p>
        </footer>
      </main>

      {/* 画面下部固定：スマホ最適化4タブナビゲーション */}
      <nav className="bottom-tab-nav" aria-label="メインナビゲーション">
        <button
          type="button"
          className={`bottom-tab-btn ${activeTab === 'recipe' ? 'active' : ''}`}
          onClick={() => setActiveTab('recipe')}
        >
          <div className="tab-icon-wrap">
            <Utensils size={20} />
            {selectedIds.length > 0 && (
              <span className="tab-badge green">{selectedIds.length}</span>
            )}
          </div>
          <span className="tab-label">① レシピ＆栄養</span>
        </button>

        <button
          type="button"
          className={`bottom-tab-btn ${activeTab === 'stock' ? 'active' : ''}`}
          onClick={() => setActiveTab('stock')}
        >
          <div className="tab-icon-wrap">
            <Package size={20} />
            {uncheckedShoppingCount > 0 && (
              <span className="tab-badge amber">{uncheckedShoppingCount}</span>
            )}
          </div>
          <span className="tab-label">② 在庫・買い物</span>
        </button>

        <button
          type="button"
          className={`bottom-tab-btn ${activeTab === 'encyclopedia' ? 'active' : ''}`}
          onClick={() => setActiveTab('encyclopedia')}
        >
          <div className="tab-icon-wrap">
            <BookOpen size={20} />
          </div>
          <span className="tab-label">③ 食材図鑑</span>
        </button>

        <button
          type="button"
          className={`bottom-tab-btn ${activeTab === 'craving' ? 'active' : ''}`}
          onClick={() => setActiveTab('craving')}
        >
          <div className="tab-icon-wrap">
            <HeartPulse size={20} />
          </div>
          <span className="tab-label">④ 腹ペコ診断</span>
        </button>
      </nav>

      {/* 全画面切替式・100gお得計算機モーダル（状態そのまま復帰） */}
      <PriceCalculatorModal
        isOpen={isCalcOpen}
        onClose={() => setIsCalcOpen(false)}
      />

      {/* 利用規約・免責事項・お問い合わせ・データ管理モーダル */}
      <InfoAndDisclaimerModal
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
    </div>
  );
};
export default App;
