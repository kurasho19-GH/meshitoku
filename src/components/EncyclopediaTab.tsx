// ==========================================
// 機能④：食材図鑑（保存メソッド・日持ち期間・下処理ガイド ＆ ずぼら調理ハック事典統合版）
// ・食材82品目の冷蔵/冷凍保存法、日持ち目安、キッチンバサミ＆レンジ対応バッジ
// ・タブ①から統合された「洗い物と手間を激減させるずぼら調理ハック集（全26選）」を収録
// ==========================================

import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Snowflake,
  ThermometerSnowflake,
  Scissors,
  Zap,
  PlusCircle,
  PackagePlus,
  Sparkles,
  BookOpen,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import {
  INGREDIENTS_MASTER,
  CATEGORY_LABELS,
  ZUBORA_HACKS,
  getIngredientSaltGrams,
} from '../data/masterData';
import type { IngredientCategory } from '../types';
import { AffiliateBanner } from './AffiliateBanner';

interface EncyclopediaTabProps {
  focusedIngredientId: string | null;
  onClearFocusedIngredient: () => void;
  selectedRecipeIds: string[];
  onToggleRecipeIngredient: (id: string) => void;
  onIncrementStock: (id: string) => void;
}

export const EncyclopediaTab: React.FC<EncyclopediaTabProps> = ({
  focusedIngredientId,
  onClearFocusedIngredient,
  selectedRecipeIds,
  onToggleRecipeIngredient,
  onIncrementStock,
}) => {
  const [subMode, setSubMode] = useState<'ingredients' | 'hacks'>('ingredients');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<IngredientCategory | 'ALL'>('ALL');
  const [onlyScissorsOk, setOnlyScissorsOk] = useState<boolean>(false);

  // タブ①から特定の食材図鑑を開いた場合、自動で食材図鑑モードにしてハイライト
  useEffect(() => {
    if (focusedIngredientId) {
      setSubMode('ingredients');
      setActiveCategory('ALL');
      setSearchQuery('');
      setOnlyScissorsOk(false);
    }
  }, [focusedIngredientId]);

  const filteredList = useMemo(() => {
    const list = INGREDIENTS_MASTER.filter((item) => {
      if (activeCategory !== 'ALL' && item.category !== activeCategory) return false;
      if (onlyScissorsOk && !item.storage.scissorsOk) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchNut = item.nutrition.keyNutrients.some((n) => n.toLowerCase().includes(q));
        const matchHack = item.storage.prepHack.toLowerCase().includes(q);
        if (!matchName && !matchNut && !matchHack) return false;
      }
      return true;
    });

    if (focusedIngredientId) {
      list.sort((a, b) =>
        a.id === focusedIngredientId ? -1 : b.id === focusedIngredientId ? 1 : 0
      );
    }
    return list;
  }, [activeCategory, onlyScissorsOk, searchQuery, focusedIngredientId]);

  // ずぼら調理ハック一覧（検索フィルタ＋選択中のタグに関連するものを上位表示）
  const filteredHacks = useMemo(() => {
    const list = ZUBORA_HACKS.filter((hack) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        hack.title.toLowerCase().includes(q) ||
        hack.description.toLowerCase().includes(q) ||
        hack.badge.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      const aMatch = a.relatedIds.some((id) => selectedRecipeIds.includes(id)) ? 1 : 0;
      const bMatch = b.relatedIds.some((id) => selectedRecipeIds.includes(id)) ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [searchQuery, selectedRecipeIds]);

  return (
    <div className="tab-panel">
      {/* 検索＆サブモード切替ヘッダー */}
      <section className="section-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <BookOpen size={18} className="inline-icon" aria-hidden="true" />
              <span>食材図鑑 ＆ ずぼら調理ハック</span>
            </h3>
            <p className="section-subtitle">
              食材を腐らせない冷蔵・冷凍メソッド（全{INGREDIENTS_MASTER.length}品）と、洗い物を激減させる調理ハック（全{ZUBORA_HACKS.length}選）を統合
            </p>
          </div>
          {focusedIngredientId && (
            <button
              type="button"
              className="clear-tags-btn"
              onClick={onClearFocusedIngredient}
            >
              ピン留め解除
            </button>
          )}
        </div>

        {/* 図鑑モード ⇔ 調理ハック事典モード 切替タブ */}
        <div className="enc-submode-tabs">
          <button
            type="button"
            onClick={() => setSubMode('ingredients')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              minHeight: '46px',
              padding: '10px 12px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: '0.9rem',
              background: subMode === 'ingredients' ? '#165b3d' : '#f4f3ee',
              color: subMode === 'ingredients' ? '#ffffff' : '#57534e',
            }}
          >
            <BookOpen size={16} />
            <span>食材別の保存・下処理 ({INGREDIENTS_MASTER.length}品)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubMode('hacks')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              minHeight: '46px',
              padding: '10px 12px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: '0.9rem',
              background: subMode === 'hacks' ? '#a15518' : '#f4f3ee',
              color: subMode === 'hacks' ? '#ffffff' : '#57534e',
            }}
          >
            <Sparkles size={16} />
            <span>⚡ ずぼら調理ハック事典 ({ZUBORA_HACKS.length}選)</span>
          </button>
        </div>

        <div className="enc-search-bar">
          <div className="enc-input-wrap">
            <Search size={16} className="enc-search-icon" />
            <input
              type="text"
              placeholder={
                subMode === 'ingredients'
                  ? '食材名・栄養素（鉄分、カルシウム等）・保存法で検索…'
                  : 'ハック名・調理法（アイラップ、キッチンバサミ、ピーラー等）で検索…'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="enc-search-input"
            />
          </div>
          {subMode === 'ingredients' && (
            <button
              type="button"
              className={`scissors-filter-btn ${onlyScissorsOk ? 'active' : ''}`}
              onClick={() => setOnlyScissorsOk(!onlyScissorsOk)}
            >
              <Scissors size={14} />
              <span>キッチンバサミOKのみ</span>
            </button>
          )}
        </div>

        {/* 食材モード時のみカテゴリタブ表示 */}
        {subMode === 'ingredients' && (
          <div className="category-scroll-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`cat-tab-btn ${activeCategory === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveCategory('ALL')}
            >
              すべて ({INGREDIENTS_MASTER.length})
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
        )}
      </section>

      {/* モードA：食材別の保存・下処理カード一覧 */}
      {subMode === 'ingredients' ? (
        <div className="encyclopedia-cards-grid">
          {filteredList.map((item) => {
            const isFocused = item.id === focusedIngredientId;
            const isSelectedForRecipe = selectedRecipeIds.includes(item.id);
            const relatedHacks = ZUBORA_HACKS.filter((h) =>
              h.relatedIds.includes(item.id)
            );

            return (
              <article
                key={item.id}
                className={`enc-card ${isFocused ? 'focused-highlight' : ''}`}
              >
                <div className="enc-card-header">
                  <div className="enc-title-group">
                    <span className="enc-emoji">{item.emoji}</span>
                    <div>
                      <div className="enc-name-row">
                        <h4 className="enc-name">{item.name}</h4>
                        {isFocused && <span className="focused-pill">📍 選択中</span>}
                      </div>
                      <span className="enc-unit-meta">
                        基準量: {item.nutrition.unitLabel} ({item.nutrition.calories}kcal / タンパク{' '}
                        {(item.nutrition.animalProtein + item.nutrition.plantProtein).toFixed(1)}g / 塩分{' '}
                        {getIngredientSaltGrams(item).toFixed(2)}g)
                      </span>
                    </div>
                  </div>

                  <div className="enc-capability-badges">
                    {item.storage.scissorsOk && (
                      <span
                        className="cap-badge scissors"
                        title="包丁不要・キッチンバサミで処理可能"
                      >
                        <Scissors size={12} /> ハサミOK
                      </span>
                    )}
                    {item.storage.microwaveOk && (
                      <span className="cap-badge microwave" title="電子レンジ調理と好相性">
                        <Zap size={12} /> レンジ◎
                      </span>
                    )}
                  </div>
                </div>

                {/* 保存可能期間の目安バー */}
                <div className="shelf-life-bar">
                  <div className="shelf-life-item fridge">
                    <ThermometerSnowflake size={15} />
                    <span>
                      冷蔵目安: <strong>{item.storage.fridgeDaysLabel}</strong>
                    </span>
                  </div>
                  <div className="shelf-life-item freezer">
                    <Snowflake size={15} />
                    <span>
                      冷凍目安: <strong>{item.storage.freezerWeeksLabel}</strong>
                    </span>
                  </div>
                </div>

                {/* 冷蔵・冷凍・下処理ガイド */}
                <div className="enc-methods-box">
                  <div className="enc-method-row">
                    <span className="method-tag fridge-tag">🧊 冷蔵保存</span>
                    <p>{item.storage.fridgeMethod}</p>
                  </div>
                  <div className="enc-method-row">
                    <span className="method-tag freezer-tag">❄️ 冷凍保存</span>
                    <p>{item.storage.freezerMethod}</p>
                  </div>
                  <div className="enc-method-row hack-row">
                    <span className="method-tag hack-tag">
                      <Sparkles size={12} /> 下処理・ずぼらハック
                    </span>
                    <p>{item.storage.prepHack}</p>
                  </div>

                  {/* 関連する調理ハックがあればカード内に統合表示 */}
                  {relatedHacks.length > 0 && (
                    <div
                      style={{
                        background: '#faf8f3',
                        border: '1px solid #e7d8be',
                        borderRadius: '8px',
                        padding: '6px 8px',
                        marginTop: '2px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          color: '#a15518',
                          display: 'block',
                        }}
                      >
                        ⚡ 使える時短調理ハック ({relatedHacks.length}件):
                      </span>
                      {relatedHacks.map((rh) => (
                        <div
                          key={rh.id}
                          style={{
                            fontSize: '0.72rem',
                            color: '#7c3f12',
                            marginTop: '2px',
                          }}
                        >
                          ・<strong>{rh.title}</strong>（{rh.savedDishCount}）
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 注目栄養素タグ */}
                <div className="enc-nutrient-tags">
                  {item.nutrition.keyNutrients.map((nut) => (
                    <span key={nut} className="enc-nut-pill">
                      ✨ {nut}
                    </span>
                  ))}
                </div>

                {/* ワンタップ連動アクションボタン ＆ 安全な外部レシピ検索リンク */}
                <div className="enc-card-actions" style={{ flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`enc-action-btn ${isSelectedForRecipe ? 'selected' : ''}`}
                    onClick={() => onToggleRecipeIngredient(item.id)}
                  >
                    <PlusCircle size={14} />
                    <span>
                      {isSelectedForRecipe ? 'レシピ検索タグ選択中 ✓' : 'レシピ検索タグに追加'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="enc-action-btn stock"
                    onClick={() => onIncrementStock(item.id)}
                  >
                    <PackagePlus size={14} />
                    <span>家の在庫に＋1</span>
                  </button>
                  <a
                    href={`https://www.kurashiru.com/search?query=${encodeURIComponent(
                      item.name.split('（')[0].split('・')[0] + ' 簡単'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="enc-action-btn"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} />
                    <span>動画レシピを見る</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* モードB：ずぼら調理ハック事典（全26選） */
        <section className="section-card">
          <div className="low-seasoning-alert" style={{ marginBottom: '12px' }}>
            <span>
              🛡️ <strong>耐熱ポリ袋（アイラップ等）レンジ加熱の3大安全ルール：</strong>
              ①必ず<strong>耐熱皿</strong>に乗せる ／ ②袋の<strong>口は結ばない</strong>
              （破裂防止） ／ ③
              <strong>油分の多い食材・オイル添加のレンジ加熱は厳禁</strong>
              （120℃超で袋が溶ける危険あり）
            </span>
          </div>

          <div className="hacks-grid">
            {filteredHacks.map((hack) => {
              const isMatched = hack.relatedIds.some((id) =>
                selectedRecipeIds.includes(id)
              );
              const relatedNames = hack.relatedIds
                .map((id) => INGREDIENTS_MASTER.find((i) => i.id === id))
                .filter((i): i is NonNullable<typeof i> => Boolean(i));

              return (
                <div
                  key={hack.id}
                  className={`hack-card ${isMatched ? 'matched' : ''}`}
                >
                  <div className="hack-card-top">
                    <span className="hack-emoji">{hack.emoji}</span>
                    <span className="hack-badge">{hack.badge}</span>
                    <span className="hack-saved-pill">{hack.savedDishCount}</span>
                    {isMatched && (
                      <span className="hack-match-tag">
                        <CheckCircle2 size={12} /> 選択中タグに使える！
                      </span>
                    )}
                  </div>
                  <h4 className="hack-title">{hack.title}</h4>
                  <p className="hack-desc">{hack.description}</p>
                  {relatedNames.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '4px',
                        marginTop: '8px',
                      }}
                    >
                      {relatedNames.map((ing) => (
                        <button
                          key={ing.id}
                          type="button"
                          onClick={() => onToggleRecipeIngredient(ing.id)}
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: selectedRecipeIds.includes(ing.id)
                              ? '#165b3d'
                              : '#ffffff',
                            color: selectedRecipeIds.includes(ing.id)
                              ? '#ffffff'
                              : '#44403c',
                            border: '1px solid #d6d3cb',
                          }}
                        >
                          {ing.emoji} {ing.hashtag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 画面文脈連動型おすすめ枠 */}
      <AffiliateBanner contextTab="encyclopedia" />
    </div>
  );
};
