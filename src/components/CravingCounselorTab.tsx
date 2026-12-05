// ==========================================
// 機能⑥：腹ペコカウンセリング（欲求翻訳AI・体調コントロール）
// 「今、無性に何が食べたい？」から身体の不足栄養素SOSを翻訳し、
// 血糖値スパイクやドカ食いを防ぐ代替食材＆在庫連動レシピを提案
// ==========================================

import React, { useState, useRef } from 'react';
import {
  HeartPulse,
  Sparkles,
  ArrowRight,
  ArrowDown,
  ShoppingCart,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import {
  CRAVING_DIAGNOSES,
  INGREDIENTS_MASTER,
} from '../data/masterData';
import type { StockRecord } from '../types';
import { AffiliateBanner } from './AffiliateBanner';

interface CravingCounselorTabProps {
  stockMap: Record<string, StockRecord>;
  onJumpToRecipeWithIngredients: (ids: string[]) => void;
  onAddShoppingItem: (name: string, memo?: string, ingredientId?: string) => void;
}

export const CravingCounselorTab: React.FC<CravingCounselorTabProps> = ({
  stockMap,
  onJumpToRecipeWithIngredients,
  onAddShoppingItem,
}) => {
  const [selectedCravingId, setSelectedCravingId] = useState<string>(CRAVING_DIAGNOSES[0].id);
  const [hasPickedCraving, setHasPickedCraving] = useState<boolean>(false);
  const [showFloatingJump, setShowFloatingJump] = useState<boolean>(false);
  const diagnosisReportRef = useRef<HTMLElement | null>(null);

  const activeDiagnosis =
    CRAVING_DIAGNOSES.find((c) => c.id === selectedCravingId) || CRAVING_DIAGNOSES[0];

  const handleSelectCraving = (id: string) => {
    setSelectedCravingId(id);
    setHasPickedCraving(true);
    setShowFloatingJump(true);
  };

  const handleScrollToResult = () => {
    setShowFloatingJump(false);
    const el = diagnosisReportRef.current;
    if (!el) return;
    const headerHeight =
      document.querySelector('.app-header')?.getBoundingClientRect().height ?? 76;
    const targetTop = el.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  };

  const hasStock = (id: string): boolean => {
    const rec = stockMap[id];
    if (!rec) return false;
    return rec.quantity > 0;
  };

  // おすすめマスター食材オブジェクト
  const recommendedIngredients = activeDiagnosis.recommendedIngredientIds
    .map((id) => INGREDIENTS_MASTER.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i));

  return (
    <div className="tab-panel">
      {/* 1. 質問カード：今、無性に何が食べたいですか？ */}
      <section className="section-card">
        <div className="section-header-row">
          <div>
            <h3 className="section-title">
              <HeartPulse size={18} className="inline-icon" aria-hidden="true" /><span>腹ペコ相談（食べたい欲求の栄養診断）</span>
            </h3>
            <p className="section-subtitle">
              「今、無性に食べたいもの」をタップしてください。身体が出している本当の栄養SOSを翻訳します
            </p>
          </div>
        </div>

        <div className="craving-selector-grid">
          {CRAVING_DIAGNOSES.map((craving) => {
            const isSelected = craving.id === selectedCravingId;
            return (
              <button
                key={craving.id}
                type="button"
                className={`craving-choice-btn ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                style={
                  isSelected
                    ? {
                        borderColor: craving.accentColor,
                        backgroundColor: `${craving.accentColor}12`,
                      }
                    : undefined
                }
                onClick={() => handleSelectCraving(craving.id)}
              >
                <span className="craving-choice-emoji">{craving.emoji}</span>
                <div className="craving-choice-text">
                  <strong>{craving.cravingTitle}</strong>
                  <small>{craving.cravingSub}</small>
                </div>
              </button>
            );
          })}
        </div>

        {/* 欲求を選択したら表示される「診断結果を見る」ボタン（セクション内） */}
        {hasPickedCraving && (
          <div style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="craving-jump-inline-btn"
              onClick={handleScrollToResult}
            >
              <span>{activeDiagnosis.emoji} 診断結果を見る</span>
              <ArrowDown size={18} />
            </button>
          </div>
        )}
      </section>

      {/* 2. 診断結果レポート */}
      <section
        ref={diagnosisReportRef}
        className="section-card diagnosis-report-card"
        style={{ borderTop: `4px solid ${activeDiagnosis.accentColor}` }}
      >
        <div className="diagnosis-header">
          <span className="diagnosis-big-emoji">{activeDiagnosis.emoji}</span>
          <div>
            <span className="diagnosis-label-pill">身体からのSOS診断結果</span>
            <h3 className="diagnosis-main-title">{activeDiagnosis.cravingTitle}</h3>
          </div>
        </div>

        {/* 不足している栄養素サイン */}
        <div className="lacking-nutrients-box">
          <span className="lacking-box-title">隠れている不足栄養素・体調サイン</span>
          <div className="lacking-badges-row">
            {activeDiagnosis.lackingNutrients.map((nut) => (
              <span key={nut} className="lacking-nutrient-badge">
                {nut}
              </span>
            ))}
          </div>
        </div>

        {/* なぜ欲しくなるのか（メカニズム解説） */}
        <div className="mechanism-explanation-box">
          <h4>なぜ無性に欲しくなるのか（身体のメカニズム）</h4>
          <p>{activeDiagnosis.bodyMechanism}</p>
        </div>

        {/* 今すぐできる1分アクション */}
        <div className="quick-action-callout">
          <Sparkles size={18} />
          <div>
            <strong>今すぐできる1分リセット術</strong>
            <p>{activeDiagnosis.quickActionAdvice}</p>
          </div>
        </div>

        {/* 罪悪感ゼロのスマート置き換えリスト */}
        <div className="smart-alternatives-section">
          <h4 className="sub-heading">スマート代替フード3選</h4>
          <div className="alternatives-grid">
            {activeDiagnosis.smartAlternatives.map((alt) => (
              <div key={alt.name} className="alt-food-card">
                <span className="alt-food-emoji">{alt.emoji}</span>
                <div>
                  <strong className="alt-food-name">{alt.name}</strong>
                  <p className="alt-food-reason">{alt.reason}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 家の在庫と連動したおすすめ対策食材 */}
        <div className="counselor-stock-link-box">
          <div className="csl-header">
            <h4 className="sub-heading">
              この栄養不足を解消するおすすめ食材（在庫照合）
            </h4>
            <button
              type="button"
              className="csl-jump-btn"
              onClick={() =>
                onJumpToRecipeWithIngredients(
                  activeDiagnosis.recommendedIngredientIds.slice(0, 3)
                )
              }
            >
              <span>上位3食材でレシピ＆栄養グラフを開く</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="csl-ingredients-row">
            {recommendedIngredients.map((item) => {
              const inStock = hasStock(item.id);
              return (
                <div
                  key={item.id}
                  className={`csl-ing-chip ${inStock ? 'in-stock' : ''}`}
                >
                  <span>
                    {item.emoji} <strong>{item.name}</strong>
                  </span>
                  {inStock ? (
                    <span className="csl-stock-ok">
                      <CheckCircle2 size={12} /> 家に在庫あり！
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="csl-add-cart-btn"
                      onClick={() =>
                        onAddShoppingItem(
                          `${item.emoji} ${item.name}`,
                          `腹ペコ対策（${activeDiagnosis.lackingNutrients[0]}補給）`,
                          item.id
                        )
                      }
                    >
                      <ShoppingCart size={12} /> 買い物リストへ
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 免責表記（法務・医療リスク対策） */}
        <div className="medical-disclaimer-box">
          <ShieldAlert size={16} />
          <p>
            ※本機能は一般的な栄養学の知見に基づく食生活のヒントであり、医師の診断・医療行為に代わるものではありません。体調不良や貧血症状等が続く場合は医療機関へご相談ください。
          </p>
        </div>
      </section>

      {/* 3. 画面文脈連動型おすすめ枠 */}
      <AffiliateBanner contextTab="craving" />

      {/* 欲求選択直後に指元へ現れるフローティング「診断結果を見る」ボタン */}
      {showFloatingJump && (
        <div className="craving-jump-floating-wrap">
          <button
            type="button"
            className="craving-jump-floating-btn"
            onClick={handleScrollToResult}
          >
            <span>{activeDiagnosis.emoji} 診断結果を見る</span>
            <ArrowDown size={18} />
          </button>
        </div>
      )}
    </div>
  );
};
