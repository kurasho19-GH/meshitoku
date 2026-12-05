// ==========================================
// 機能③：家の食材ストック帳簿 ＆ 買い物リスト連動
// ・在庫の＋/－簡単増減＆調味料の「残りわずか」ワンタップ管理
// ・買い物リストで購入チェックした食材をワンタップで在庫帳簿へ一括入庫
// ・在庫帳簿から使いたい食材をワンタップで「レシピ」の検索タグへ連動
// ==========================================

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Minus,
  ShoppingCart,
  PackageCheck,
  Package,
  Trash2,
  CheckSquare,
  Square,
  AlertCircle,
  Hash,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  INGREDIENTS_MASTER,
  CATEGORY_LABELS,
} from '../data/masterData';
import type {
  IngredientCategory,
  StockRecord,
  ShoppingItem,
} from '../types';
import { AffiliateBanner } from './AffiliateBanner';

interface StockAndShoppingTabProps {
  stockMap: Record<string, StockRecord>;
  onUpdateStockQuantity: (ingredientId: string, delta: number) => void;
  onSetSeasoningStatus: (ingredientId: string, level: 'plenty' | 'low' | 'out') => void;
  shoppingList: ShoppingItem[];
  onAddShoppingItem: (name: string, memo?: string, ingredientId?: string) => void;
  onToggleShoppingItem: (id: string) => void;
  onDeleteShoppingItem: (id: string) => void;
  onRestockCheckedItems: () => void;
  selectedRecipeIds: string[];
  onToggleRecipeIngredient: (id: string) => void;
  onJumpToRecipeTab: () => void;
}

export const StockAndShoppingTab: React.FC<StockAndShoppingTabProps> = ({
  stockMap,
  onUpdateStockQuantity,
  onSetSeasoningStatus,
  shoppingList,
  onAddShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
  onRestockCheckedItems,
  selectedRecipeIds,
  onToggleRecipeIngredient,
  onJumpToRecipeTab,
}) => {
  const [activeCategory, setActiveCategory] = useState<IngredientCategory | 'IN_STOCK'>('IN_STOCK');
  const [customItemName, setCustomItemName] = useState<string>('');
  const [customItemMemo, setCustomItemMemo] = useState<string>('');

  // 在庫有無ヘルパー
  const hasStock = (id: string): boolean => {
    const rec = stockMap[id];
    if (!rec) return false;
    const item = INGREDIENTS_MASTER.find((i) => i.id === id);
    if (item?.isSeasoning) {
      return rec.statusLevel !== 'out' && rec.quantity > 0;
    }
    return rec.quantity > 0;
  };

  // 既に買い物リストに入っているか
  const isInShoppingList = (ingredientId: string): boolean => {
    return shoppingList.some((s) => s.ingredientId === ingredientId && !s.checked);
  };

  // 表示する在庫食材リスト
  const displayedIngredients = useMemo(() => {
    if (activeCategory === 'IN_STOCK') {
      return INGREDIENTS_MASTER.filter((item) => hasStock(item.id));
    }
    return INGREDIENTS_MASTER.filter((item) => item.category === activeCategory);
  }, [activeCategory, stockMap]);

  // 残りわずかな調味料の抽出
  const lowSeasonings = useMemo(() => {
    return INGREDIENTS_MASTER.filter(
      (item) => item.isSeasoning && stockMap[item.id]?.statusLevel === 'low'
    );
  }, [stockMap]);

  // 手動の買い物アイテム追加
  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customItemName.trim()) return;
    onAddShoppingItem(customItemName.trim(), customItemMemo.trim() || '1個');
    setCustomItemName('');
    setCustomItemMemo('');
  };

  const checkedCount = shoppingList.filter((s) => s.checked).length;
  const totalInStockCount = INGREDIENTS_MASTER.filter((i) => hasStock(i.id)).length;

  return (
    <div className="tab-panel">
      {/* 1. 買い物リストセクション */}
      <section className="section-card shopping-section-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <ShoppingCart size={18} className="inline-icon" aria-hidden="true" />
              <span>買い物リスト</span>
            </h3>
            <p className="section-subtitle">
              購入チェック後に「在庫へ反映」を押すと家の在庫帳簿へ一括入庫されます
            </p>
          </div>
          {checkedCount > 0 && (
            <button
              type="button"
              className="restock-bulk-btn tabular-nums"
              onClick={onRestockCheckedItems}
            >
              <PackageCheck size={16} aria-hidden="true" />
              <span>購入済み ({checkedCount}品) を在庫へ反映</span>
            </button>
          )}
        </div>

        {/* 自由入力フォーム */}
        <form className="shopping-add-form" onSubmit={handleManualAdd}>
          <input
            type="text"
            placeholder="買うものを追加（例：牛乳、卵、フルグラ…）"
            value={customItemName}
            onChange={(e) => setCustomItemName(e.target.value)}
            className="shopping-text-input"
            aria-label="買うものを追加"
          />
          <input
            type="text"
            placeholder="数量/メモ"
            value={customItemMemo}
            onChange={(e) => setCustomItemMemo(e.target.value)}
            className="shopping-memo-input"
            aria-label="数量またはメモ"
          />
          <button type="submit" className="shopping-submit-btn">
            <Plus size={16} aria-hidden="true" />
            <span>追加</span>
          </button>
        </form>

        {/* 残りわずかの調味料ワンタップ追加アラート */}
        {lowSeasonings.length > 0 && (
          <div className="low-seasoning-alert">
            <div className="low-seasoning-head">
              <AlertCircle size={15} aria-hidden="true" />
              <span>残りわずかの調味料</span>
            </div>
            <div className="low-seasoning-chips">
              {lowSeasonings.map((item) => {
                const alreadyAdded = isInShoppingList(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={alreadyAdded}
                    className={`low-add-chip ${alreadyAdded ? 'added' : ''}`}
                    onClick={() =>
                      onAddShoppingItem(item.name, '残りわずか補充', item.id)
                    }
                  >
                    <span>{item.name}</span>
                    <span className="low-add-chip-action">
                      {alreadyAdded ? 'リスト済' : '＋追加'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 買い物リスト一覧 */}
        {shoppingList.length === 0 ? (
          <div className="empty-box">
            買い物リストは空です。下の在庫帳簿の「買う」ボタンまたは上の入力欄から追加できます。
          </div>
        ) : (
          <div className="shopping-items-list">
            {shoppingList.map((s) => (
              <div
                key={s.id}
                className={`shopping-row ${s.checked ? 'is-checked' : ''}`}
              >
                <button
                  type="button"
                  className="shopping-check-btn"
                  onClick={() => onToggleShoppingItem(s.id)}
                  aria-pressed={s.checked}
                >
                  {s.checked ? (
                    <CheckSquare size={20} className="shopping-check-icon is-checked" aria-hidden="true" />
                  ) : (
                    <Square size={20} className="shopping-check-icon" aria-hidden="true" />
                  )}
                  <span className="shopping-item-name">{s.name}</span>
                  {s.memo && <span className="shopping-item-memo">{s.memo}</span>}
                </button>
                <button
                  type="button"
                  className="shopping-del-btn"
                  onClick={() => onDeleteShoppingItem(s.id)}
                  aria-label={`「${s.name}」を買い物リストから削除`}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. 家の食材ストック帳簿（localStorage永続化） */}
      <section className="section-card stock-ledger-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <Package size={18} className="inline-icon" aria-hidden="true" />
              <span>家の冷蔵庫・パントリー在庫</span>
            </h3>
            <p className="section-subtitle">
              「＋ / －」で残量を管理。使いたい食材に「検索タグ」を付けてレシピへ直行できます
            </p>
          </div>
          {selectedRecipeIds.length > 0 && (
            <button
              type="button"
              className="restock-bulk-btn tabular-nums"
              onClick={onJumpToRecipeTab}
            >
              <span>選択中 ({selectedRecipeIds.length}品) でレシピ検索</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* カテゴリ切替タブ */}
        <div className="category-scroll-tabs" role="tablist" aria-label="在庫カテゴリ">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'IN_STOCK'}
            className={`cat-tab-btn tabular-nums ${activeCategory === 'IN_STOCK' ? 'active' : ''}`}
            onClick={() => setActiveCategory('IN_STOCK')}
          >
            在庫あり ({totalInStockCount})
          </button>
          {(Object.keys(CATEGORY_LABELS) as IngredientCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`cat-tab-btn ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {CATEGORY_LABELS[cat].label}
            </button>
          ))}
        </div>

        {/* 在庫アイテムリスト：左に食材名＋鮮度、右に数量ステッパーを主役配置 */}
        <div className="stock-ledger-grid">
          {displayedIngredients.map((item) => {
            const rec = stockMap[item.id] || {
              ingredientId: item.id,
              quantity: 0,
              statusLevel: 'out',
              updatedAt: '',
            };
            const inStock = hasStock(item.id);
            const inCart = isInShoppingList(item.id);
            const isSelectedForRecipe = selectedRecipeIds.includes(item.id);

            return (
              <div
                key={item.id}
                className={`stock-item-card ${inStock ? 'has-stock' : 'no-stock'}`}
              >
                {/* 主役行：左（食材名＋必要時のみ鮮度ラベル）／ 右（数量ステッパー or 調味料残量） */}
                <div className="stock-primary-row">
                  <div className="stock-item-title-col">
                    <div className="stock-item-name-row">
                      <span className="stock-item-name">{item.name}</span>
                      {item.storage.fridgeDays <= 3 && inStock && (
                        <span className="freshness-warn-pill">
                          <Clock size={12} aria-hidden="true" />
                          <span>目安{item.storage.fridgeDaysLabel}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="stock-stepper-col">
                    {item.isSeasoning ? (
                      <div className="seasoning-level-btns" role="group" aria-label={`${item.name}の残量`}>
                        <button
                          type="button"
                          className={`lvl-btn ${rec.statusLevel === 'plenty' && rec.quantity > 0 ? 'active-plenty' : ''}`}
                          onClick={() => onSetSeasoningStatus(item.id, 'plenty')}
                          aria-pressed={rec.statusLevel === 'plenty' && rec.quantity > 0}
                        >
                          あり
                        </button>
                        <button
                          type="button"
                          className={`lvl-btn ${rec.statusLevel === 'low' ? 'active-low' : ''}`}
                          onClick={() => onSetSeasoningStatus(item.id, 'low')}
                          aria-pressed={rec.statusLevel === 'low'}
                        >
                          残少
                        </button>
                        <button
                          type="button"
                          className={`lvl-btn ${rec.statusLevel === 'out' || rec.quantity === 0 ? 'active-out' : ''}`}
                          onClick={() => onSetSeasoningStatus(item.id, 'out')}
                          aria-pressed={rec.statusLevel === 'out' || rec.quantity === 0}
                        >
                          なし
                        </button>
                      </div>
                    ) : (
                      <div className="qty-stepper" aria-label={`${item.name}の在庫数`}>
                        <button
                          type="button"
                          className="qty-btn minus"
                          onClick={() => onUpdateStockQuantity(item.id, -1)}
                          disabled={rec.quantity <= 0}
                          aria-label={`${item.name}を減らす`}
                        >
                          <Minus size={16} aria-hidden="true" />
                        </button>
                        <span className="qty-display tabular-nums">
                          <strong>{rec.quantity}</strong>
                          <small>{item.defaultUnit}</small>
                        </span>
                        <button
                          type="button"
                          className="qty-btn plus"
                          onClick={() => onUpdateStockQuantity(item.id, 1)}
                          aria-label={`${item.name}を増やす`}
                        >
                          <Plus size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* セカンダリ行：保存目安 ＋ 控えめな補助アクション（検索タグ・買う） */}
                <div className="stock-secondary-row">
                  <span className="stock-storage-hint">
                    冷蔵 {item.storage.fridgeDaysLabel} / 冷凍 {item.storage.freezerWeeksLabel}
                  </span>

                  <div className="stock-sub-actions">
                    <button
                      type="button"
                      className={`to-cart-mini-btn ${isSelectedForRecipe ? 'active-tag' : ''}`}
                      onClick={() => onToggleRecipeIngredient(item.id)}
                      aria-pressed={isSelectedForRecipe}
                    >
                      <Hash size={13} aria-hidden="true" />
                      <span>{isSelectedForRecipe ? '選択中' : '検索タグ'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={inCart}
                      className={`to-cart-mini-btn ${inCart ? 'in-cart' : ''}`}
                      onClick={() =>
                        onAddShoppingItem(
                          `${item.emoji} ${item.name}`,
                          `1${item.defaultUnit}`,
                          item.id
                        )
                      }
                    >
                      <ShoppingCart size={13} aria-hidden="true" />
                      <span>{inCart ? 'リスト済' : '買う'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {displayedIngredients.length === 0 && (
          <div className="empty-box">
            上のカテゴリタブ（肉・魚、野菜など）から、家にある食材の「＋」を押して登録できます。
          </div>
        )}
      </section>

      {/* 3. 画面文脈連動型おすすめ枠 */}
      <AffiliateBanner contextTab="stock" />
    </div>
  );
};
