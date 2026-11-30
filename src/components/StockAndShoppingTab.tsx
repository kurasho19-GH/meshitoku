// ==========================================
// 機能③：家の食材ストック帳簿 ＆ 買い物リスト連動（スリム化版）
// ・自前レシピ34選の表示を廃止し、軽快な「買い物リスト × 在庫帳簿」に特化
// ・在庫の＋/－簡単増減＆調味料の「残りわずか」ワンタップ管理
// ・買い物リストで購入チェックした食材をワンタップで在庫帳簿へ一括入庫
// ・在庫帳簿から使いたい食材をワンタップで「①レシピ＆栄養」の検索タグへ連動
// ==========================================

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Minus,
  ShoppingCart,
  PackageCheck,
  Trash2,
  CheckSquare,
  Square,
  Sparkles,
  AlertCircle,
  Hash,
  ArrowRight,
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
              <ShoppingCart size={18} className="inline-icon" /> 買い物リスト（スーパー売り場用）
            </h3>
            <p className="section-subtitle">
              買ったものにチェックを入れて「在庫へ反映」を押すと家の在庫帳簿へ自動登録されます
            </p>
          </div>
          {checkedCount > 0 && (
            <button
              type="button"
              className="restock-bulk-btn"
              onClick={onRestockCheckedItems}
            >
              <PackageCheck size={15} />
              <span>購入済み({checkedCount}品)を在庫へ反映</span>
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
          />
          <input
            type="text"
            placeholder="数量/メモ"
            value={customItemMemo}
            onChange={(e) => setCustomItemMemo(e.target.value)}
            className="shopping-memo-input"
          />
          <button type="submit" className="shopping-submit-btn">
            <Plus size={16} /> 追加
          </button>
        </form>

        {/* 残りわずかの調味料ワンタップ追加アラート */}
        {lowSeasonings.length > 0 && (
          <div className="low-seasoning-alert">
            <AlertCircle size={15} />
            <span>残りわずかの調味料:</span>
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
                    {item.emoji} {item.name} {alreadyAdded ? '（リスト済）' : '＋買い物リストへ'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 買い物リスト一覧 */}
        {shoppingList.length === 0 ? (
          <div className="empty-box">
            🛒 買い物リストは空です。下の在庫帳簿の「買う」ボタンまたは上の入力欄から追加できます！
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
                >
                  {s.checked ? <CheckSquare size={20} /> : <Square size={20} />}
                  <span className="shopping-item-name">{s.name}</span>
                  {s.memo && <span className="shopping-item-memo">{s.memo}</span>}
                </button>
                <button
                  type="button"
                  className="shopping-del-btn"
                  onClick={() => onDeleteShoppingItem(s.id)}
                  aria-label="削除"
                >
                  <Trash2 size={15} />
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
            <h3 className="section-title">📦 家の冷蔵庫・パントリー在庫帳簿</h3>
            <p className="section-subtitle">
              「＋」「－」で残量を簡単調整。今日使いたい在庫に「＃検索タグ」を付けて外部レシピ検索へ直行できます
            </p>
          </div>
          {selectedRecipeIds.length > 0 && (
            <button
              type="button"
              className="restock-bulk-btn"
              onClick={onJumpToRecipeTab}
            >
              <span>選択中のタグ({selectedRecipeIds.length}品)でレシピ検索へ</span>
              <ArrowRight size={14} />
            </button>
          )}
        </div>

        {/* カテゴリ切替タブ */}
        <div className="category-scroll-tabs">
          <button
            type="button"
            className={`cat-tab-btn ${activeCategory === 'IN_STOCK' ? 'active' : ''}`}
            onClick={() => setActiveCategory('IN_STOCK')}
          >
            ✅ 現在在庫あり ({totalInStockCount})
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

        {/* 在庫アイテムリスト */}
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
                <div className="stock-item-main">
                  <span className="stock-item-emoji">{item.emoji}</span>
                  <div className="stock-item-text">
                    <div className="stock-item-name-row">
                      <strong>{item.name}</strong>
                      {item.storage.fridgeDays <= 3 && inStock && (
                        <span className="freshness-warn-pill">
                          ⏰ 目安{item.storage.fridgeDaysLabel}
                        </span>
                      )}
                    </div>
                    <span className="stock-storage-hint">
                      冷蔵: {item.storage.fridgeDaysLabel} / 冷凍: {item.storage.freezerWeeksLabel}
                    </span>
                  </div>
                </div>

                {/* 調味料は3段階ステータスボタン、一般食材は＋/－カウンター */}
                <div className="stock-controls-row">
                  {item.isSeasoning ? (
                    <div className="seasoning-level-btns">
                      <button
                        type="button"
                        className={`lvl-btn ${rec.statusLevel === 'plenty' && rec.quantity > 0 ? 'active-plenty' : ''}`}
                        onClick={() => onSetSeasoningStatus(item.id, 'plenty')}
                      >
                        ◎ あり
                      </button>
                      <button
                        type="button"
                        className={`lvl-btn ${rec.statusLevel === 'low' ? 'active-low' : ''}`}
                        onClick={() => onSetSeasoningStatus(item.id, 'low')}
                      >
                        △ 残少
                      </button>
                      <button
                        type="button"
                        className={`lvl-btn ${rec.statusLevel === 'out' || rec.quantity === 0 ? 'active-out' : ''}`}
                        onClick={() => onSetSeasoningStatus(item.id, 'out')}
                      >
                        × なし
                      </button>
                    </div>
                  ) : (
                    <div className="qty-stepper">
                      <button
                        type="button"
                        className="qty-btn minus"
                        onClick={() => onUpdateStockQuantity(item.id, -1)}
                        disabled={rec.quantity <= 0}
                        aria-label="減らす"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="qty-display">
                        <strong>{rec.quantity}</strong> <small>{item.defaultUnit}</small>
                      </span>
                      <button
                        type="button"
                        className="qty-btn plus"
                        onClick={() => onUpdateStockQuantity(item.id, 1)}
                        aria-label="増やす"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className={`to-cart-mini-btn ${isSelectedForRecipe ? 'active-tag' : ''}`}
                      style={
                        isSelectedForRecipe
                          ? {
                              background: '#16a34a',
                              color: '#ffffff',
                              borderColor: '#15803d',
                            }
                          : undefined
                      }
                      onClick={() => onToggleRecipeIngredient(item.id)}
                      title="レシピ検索タグに追加/解除"
                    >
                      <Hash size={12} />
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
                      title="買い物リストへ転送"
                    >
                      <ShoppingCart size={13} />
                      <span>{inCart ? '済' : '買う'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {displayedIngredients.length === 0 && (
          <div className="empty-box">
            <Sparkles size={18} />
            <span>上のカテゴリタブ（肉・魚、野菜など）から、今お家にある食材の「＋」を押して登録してください！</span>
          </div>
        )}
      </section>

      {/* 3. 画面文脈連動型おすすめ枠 */}
      <AffiliateBanner contextTab="stock" />
    </div>
  );
};
