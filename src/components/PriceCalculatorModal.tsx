// ==========================================
// 機能①＋機能案③：ワンタッチ切替式「100gお得計算機」
// ＆「主要39品目の底値目安リスト・マイ商品自由追加対応マイ底値帳（localStorage保存）」
// ==========================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  Award,
  Delete,
  Sparkles,
  ArrowLeft,
  BookmarkCheck,
  TrendingDown,
  Edit3,
  Check,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_BOTTOM_PRICES } from '../data/masterData';
import type { BottomPriceItem, BottomPriceCategory } from '../types';
import { isPlainObject, writeSafeJson } from '../utils/safeStorage';

interface PriceCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ActiveField = 'priceA' | 'weightA' | 'priceB' | 'weightB';

const WEIGHT_PRESETS = [100, 150, 200, 250, 300, 400, 500, 800, 1000];
const DISCOUNT_OPTIONS = [
  { label: '割引なし', rate: 0 },
  { label: '10%引', rate: 0.1 },
  { label: '20%引', rate: 0.2 },
  { label: '30%引', rate: 0.3 },
  { label: '半額(50%)', rate: 0.5 },
];

const BOTTOM_PRICE_STORAGE_KEY = 'zubora_bottom_prices_v1';

const BP_CATEGORY_META: Record<
  BottomPriceCategory,
  { label: string; shortLabel: string; emoji: string }
> = {
  meat_fish: { label: '肉・魚', shortLabel: '肉・魚', emoji: '🥩' },
  veggie: { label: '野菜・きのこ', shortLabel: '野菜', emoji: '🥬' },
  egg_soy_dairy: { label: '卵・大豆・乳製品', shortLabel: '卵・豆・乳', emoji: '🥚' },
  staple_noodle: { label: '主食・麺・缶詰・シリアル', shortLabel: '主食・麺・缶', emoji: '🍝' },
  beverage: { label: '飲料（牛乳・豆乳・コーヒー等）', shortLabel: '飲料', emoji: '☕' },
  seasoning_oil: { label: '油・調味料・ナッツ', shortLabel: '油・調味料', emoji: '🧂' },
};

export const PriceCalculatorModal: React.FC<PriceCalculatorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [priceA, setPriceA] = useState<string>('298');
  const [weightA, setWeightA] = useState<string>('250');
  const [discountA, setDiscountA] = useState<number>(0);

  const [priceB, setPriceB] = useState<string>('498');
  const [weightB, setWeightB] = useState<string>('450');
  const [discountB, setDiscountB] = useState<number>(0);

  const [activeField, setActiveField] = useState<ActiveField>('priceA');
  const [includeTax, setIncludeTax] = useState<boolean>(false);

  // マイ底値リスト（localStorage永続化：破損データ防御＋標準39品目の自動マージ＋ユーザー自由追加アイテム保持）
  const [bottomPrices, setBottomPrices] = useState<BottomPriceItem[]>(() => {
    try {
      const saved = localStorage.getItem(BOTTOM_PRICE_STORAGE_KEY);
      if (saved) {
        const parsedRaw: unknown = JSON.parse(saved);
        if (!Array.isArray(parsedRaw)) return DEFAULT_BOTTOM_PRICES;
        const parsed = parsedRaw.filter(
          (p): p is BottomPriceItem =>
            isPlainObject(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.defaultTargetPrice === 'number' &&
            Number.isFinite(p.defaultTargetPrice)
        );
        const mergedDefaults = DEFAULT_BOTTOM_PRICES.map((def) => {
          const found = parsed.find((p) => p.id === def.id);
          const validMyBest =
            found && typeof found.myBestPrice === 'number' && Number.isFinite(found.myBestPrice)
              ? found.myBestPrice
              : undefined;
          return found
            ? { ...def, myBestPrice: validMyBest, updatedAt: found.updatedAt }
            : def;
        });
        const customItems = parsed.filter(
          (p) => p.isCustom && !DEFAULT_BOTTOM_PRICES.some((d) => d.id === p.id)
        );
        return [...customItems, ...mergedDefaults];
      }
      return DEFAULT_BOTTOM_PRICES;
    } catch {
      return DEFAULT_BOTTOM_PRICES;
    }
  });

  // 現在比較対象として選択中の底値アイテムID
  const [selectedBpId, setSelectedBpId] = useState<string>('bp_chicken_breast');
  const [editingBpId, setEditingBpId] = useState<string | null>(null);
  const [editPriceInput, setEditPriceInput] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // デフォルトで折りたたみ状態にし、売り場での電卓操作性をシャープに維持
  const [isBottomListOpen, setIsBottomListOpen] = useState<boolean>(false);
  const [activeBpCategory, setActiveBpCategory] = useState<BottomPriceCategory | 'ALL' | 'CUSTOM'>('ALL');

  // 自分の好きな商品を自由追加するミニフォーム用ステート
  const [isAddCustomOpen, setIsAddCustomOpen] = useState<boolean>(false);
  const [customName, setCustomName] = useState<string>('');
  const [customCategory, setCustomCategory] = useState<BottomPriceCategory>('meat_fish');
  const [customUnitType, setCustomUnitType] = useState<'100g' | '1パック/袋'>('100g');
  const [customPrice, setCustomPrice] = useState<string>('');
  const [customMemo, setCustomMemo] = useState<string>('');

  useEffect(() => {
    writeSafeJson(BOTTOM_PRICE_STORAGE_KEY, bottomPrices);
  }, [bottomPrices]);

  // カテゴリ別にグループ化したリスト（上部セレクトボックス用）
  const groupedBottomPrices = useMemo(() => {
    const customs = bottomPrices.filter((b) => b.isCustom);
    const byCat = (Object.keys(BP_CATEGORY_META) as BottomPriceCategory[]).map((cat) => ({
      cat,
      meta: BP_CATEGORY_META[cat],
      items: bottomPrices.filter((b) => !b.isCustom && (b.category ?? 'meat_fish') === cat),
    }));
    return { customs, byCat };
  }, [bottomPrices]);

  // 一覧パネル用のフィルタ済みリスト
  const filteredBottomList = useMemo(() => {
    if (activeBpCategory === 'ALL') return bottomPrices;
    if (activeBpCategory === 'CUSTOM') return bottomPrices.filter((b) => b.isCustom);
    return bottomPrices.filter((b) => (b.category ?? 'meat_fish') === activeBpCategory);
  }, [bottomPrices, activeBpCategory]);

  if (!isOpen) return null;

  const getFieldValue = (field: ActiveField): string => {
    switch (field) {
      case 'priceA':
        return priceA;
      case 'weightA':
        return weightA;
      case 'priceB':
        return priceB;
      case 'weightB':
        return weightB;
    }
  };

  const setFieldValue = (field: ActiveField, val: string) => {
    switch (field) {
      case 'priceA':
        setPriceA(val);
        break;
      case 'weightA':
        setWeightA(val);
        break;
      case 'priceB':
        setPriceB(val);
        break;
      case 'weightB':
        setWeightB(val);
        break;
    }
  };

  // カスタムテンキー操作
  const handleKeypadPress = (digit: string) => {
    const current = getFieldValue(activeField);
    if (digit === 'C') {
      setFieldValue(activeField, '');
      return;
    }
    if (digit === 'BS') {
      setFieldValue(activeField, current.slice(0, -1));
      return;
    }
    if (digit === 'NEXT') {
      const order: ActiveField[] = ['priceA', 'weightA', 'priceB', 'weightB'];
      const nextIdx = (order.indexOf(activeField) + 1) % order.length;
      setActiveField(order[nextIdx]);
      return;
    }
    if (current.length >= 6) return;
    const nextVal = current === '0' ? digit : current + digit;
    setFieldValue(activeField, nextVal);
  };

  const handleWeightPreset = (grams: number) => {
    if (activeField === 'priceA' || activeField === 'weightA') {
      setWeightA(String(grams));
      setActiveField('priceB');
    } else {
      setWeightB(String(grams));
    }
  };

  const handleResetAll = () => {
    setPriceA('');
    setWeightA('');
    setDiscountA(0);
    setPriceB('');
    setWeightB('');
    setDiscountB(0);
    setActiveField('priceA');
  };

  // 単価計算ロジック
  const taxMultiplier = includeTax ? 1.08 : 1.0;
  const numPriceA = (parseFloat(priceA) || 0) * (1 - discountA) * taxMultiplier;
  const numWeightA = parseFloat(weightA) || 0;
  const unitA = numPriceA > 0 && numWeightA > 0 ? (numPriceA / numWeightA) * 100 : null;

  const numPriceB = (parseFloat(priceB) || 0) * (1 - discountB) * taxMultiplier;
  const numWeightB = parseFloat(weightB) || 0;
  const unitB = numPriceB > 0 && numWeightB > 0 ? (numPriceB / numWeightB) * 100 : null;

  // 勝敗判定
  let winner: 'A' | 'B' | 'TIE' | null = null;
  let diffPer100g = 0;
  let totalSavingsForMaxWeight = 0;
  let percentCheaper = 0;
  const compareWeight = Math.max(numWeightA, numWeightB, 100);

  if (unitA !== null && unitB !== null) {
    if (Math.abs(unitA - unitB) < 0.05) {
      winner = 'TIE';
    } else if (unitA < unitB) {
      winner = 'A';
      diffPer100g = unitB - unitA;
      totalSavingsForMaxWeight = (diffPer100g * compareWeight) / 100;
      percentCheaper = Math.round(((unitB - unitA) / unitB) * 100);
    } else {
      winner = 'B';
      diffPer100g = unitA - unitB;
      totalSavingsForMaxWeight = (diffPer100g * compareWeight) / 100;
      percentCheaper = Math.round(((unitA - unitB) / unitA) * 100);
    }
  }

  // 現在選択されている底値アイテムとの比較
  const activeBpItem =
    bottomPrices.find((b) => b.id === selectedBpId) || bottomPrices[0];
  const targetBenchmark = activeBpItem.myBestPrice ?? activeBpItem.defaultTargetPrice;

  // 今日の計算値（100g単価アイテムなら最安の100g単価、1パックアイテムなら最安の価格）
  const currentBestCalculated =
    activeBpItem.unitType === '100g'
      ? unitA !== null && unitB !== null
        ? Math.min(unitA, unitB)
        : unitA ?? unitB
      : numPriceA > 0 && numPriceB > 0
      ? Math.min(numPriceA, numPriceB)
      : numPriceA > 0
      ? numPriceA
      : numPriceB > 0
      ? numPriceB
      : null;

  const showTempNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2600);
  };

  // 計算結果をマイ底値にワンタップ保存
  const handleSaveCalculatedAsBottomPrice = () => {
    if (currentBestCalculated === null) return;
    const rounded = Math.round(currentBestCalculated * 10) / 10;
    setBottomPrices((prev) =>
      prev.map((item) =>
        item.id === activeBpItem.id
          ? {
              ...item,
              myBestPrice: rounded,
              updatedAt: new Date().toLocaleDateString('ja-JP'),
            }
          : item
      )
    );
    showTempNotice(`📌 「${activeBpItem.name}」のマイ底値を ${rounded}円 に更新しました！`);
  };

  // リストからの直接編集保存
  const handleCommitManualEdit = (id: string) => {
    const val = parseFloat(editPriceInput);
    if (!isNaN(val) && val > 0) {
      setBottomPrices((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                myBestPrice: Math.round(val * 10) / 10,
                updatedAt: new Date().toLocaleDateString('ja-JP'),
              }
            : item
        )
      );
    }
    setEditingBpId(null);
  };

  // マイ商品の新規追加
  const handleAddCustomBottomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    const parsedPrice = parseFloat(customPrice);
    if (!trimmedName || isNaN(parsedPrice) || parsedPrice <= 0) return;

    const catEmoji = BP_CATEGORY_META[customCategory].emoji;
    const roundedPrice = Math.round(parsedPrice * 10) / 10;
    const newItem: BottomPriceItem = {
      id: `bp_custom_${Date.now()}`,
      name: trimmedName,
      emoji: catEmoji,
      category: customCategory,
      unitType: customUnitType,
      marketRangeLabel: `マイ登録商品（基準: ${roundedPrice}円 / ${customUnitType}）`,
      defaultTargetPrice: roundedPrice,
      myBestPrice: roundedPrice,
      memo: customMemo.trim() || undefined,
      isCustom: true,
      updatedAt: new Date().toLocaleDateString('ja-JP'),
    };

    setBottomPrices((prev) => [newItem, ...prev]);
    setSelectedBpId(newItem.id);
    setCustomName('');
    setCustomPrice('');
    setCustomMemo('');
    setIsAddCustomOpen(false);
    showTempNotice(`✨ 「${trimmedName}」をマイ底値帳に追加しました！`);
  };

  // マイ商品の削除
  const handleDeleteCustomItem = (id: string, name: string) => {
    setBottomPrices((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedBpId === id && next.length > 0) {
        setSelectedBpId(next[0].id);
      }
      return next;
    });
    showTempNotice(`🗑️ 「${name}」をマイ底値帳から削除しました`);
  };

  const customCount = bottomPrices.filter((b) => b.isCustom).length;

  return (
    <div className="calc-overlay">
      <div className="calc-container">
        {/* ヘッダー：元の画面に戻るボタン常駐 */}
        <div className="calc-header">
          <div className="calc-title-box">
            <span className="calc-icon-badge">🧮</span>
            <div>
              <h2 className="calc-title">100gお得計算機 ＆ マイ底値帳</h2>
              <p className="calc-subtitle">割引シール・大容量の損得判定 ＆ スーパー底値カンペ</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="calc-back-btn"
            aria-label="元の画面に戻る"
          >
            <ArrowLeft size={16} />
            <span>↩ 元の画面に戻る</span>
          </button>
        </div>

        {savedNotice && (
          <div
            style={{
              background: '#0f172a',
              color: '#fff',
              padding: '8px 12px',
              borderRadius: '10px',
              fontSize: '0.78rem',
              fontWeight: 800,
              marginBottom: '8px',
              textAlign: 'center',
            }}
          >
            {savedNotice}
          </div>
        )}

        {/* 判定結果バナー */}
        <div className={`calc-judge-banner ${winner ? `winner-${winner.toLowerCase()}` : ''}`}>
          {winner === null && (
            <div className="judge-placeholder">
              💡 商品Aと商品Bの「価格」と「内容量(g/ml/個)」を入力してください
            </div>
          )}
          {winner === 'TIE' && (
            <div className="judge-result">
              <strong>⚖️ どちらも同じ単価（100gあたり {unitA?.toFixed(1)}円）です！</strong>
              <span>使いやすい容量の方を選んでOK！</span>
            </div>
          )}
          {(winner === 'A' || winner === 'B') && (
            <div className="judge-result">
              <div className="judge-headline">
                <Award size={20} />
                <span>
                  <strong>商品{winner}</strong> の方が 100gあたり{' '}
                  <strong className="judge-highlight">
                    {diffPer100g.toFixed(1)}円（{percentCheaper}%）お得！
                  </strong>
                </span>
              </div>
              <div className="judge-subline">
                {compareWeight}g分買った場合、合計で{' '}
                <strong>約{Math.round(totalSavingsForMaxWeight)}円</strong> 節約できます✨
              </div>
            </div>
          )}
        </div>

        {/* 機能案③：選択中の食材の底値比較バー＆ワンタップ底値記録（カテゴリ別optgroup整理） */}
        <div
          style={{
            background: '#fffbeb',
            border: '1.5px solid #fcd34d',
            borderRadius: '12px',
            padding: '9px 11px',
            marginBottom: '10px',
            fontSize: '0.77rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              flexWrap: 'wrap',
              marginBottom: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <TrendingDown size={15} color="#d97706" />
              <strong style={{ color: '#78350f' }}>底値相場チェック:</strong>
              <select
                value={selectedBpId}
                onChange={(e) => setSelectedBpId(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: '1px solid #f59e0b',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  background: '#ffffff',
                  maxWidth: '100%',
                }}
              >
                {groupedBottomPrices.customs.length > 0 && (
                  <optgroup label="⭐ マイ追加商品">
                    {groupedBottomPrices.customs.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.emoji} {bp.name}（マイ底値: {bp.myBestPrice ?? bp.defaultTargetPrice}円/{bp.unitType}）
                      </option>
                    ))}
                  </optgroup>
                )}
                {groupedBottomPrices.byCat.map((group) => (
                  <optgroup
                    key={group.cat}
                    label={`${group.meta.emoji} ${group.meta.label}`}
                  >
                    {group.items.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.emoji} {bp.name}（目安: {bp.myBestPrice ?? bp.defaultTargetPrice}円/{bp.unitType}）
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {currentBestCalculated !== null && (
              <button
                type="button"
                onClick={handleSaveCalculatedAsBottomPrice}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: '#d97706',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.72rem',
                  padding: '4px 10px',
                  borderRadius: '999px',
                }}
              >
                <BookmarkCheck size={13} />
                <span>
                  今の最安({currentBestCalculated.toFixed(1)}円)をマイ底値に保存
                </span>
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px',
              color: '#92400e',
            }}
          >
            <span>
              📋 {activeBpItem.marketRangeLabel} ／ あなたの基準:{' '}
              <strong>
                {targetBenchmark}円/{activeBpItem.unitType}
              </strong>
            </span>
            {currentBestCalculated !== null && (
              <span
                style={{
                  fontWeight: 800,
                  color:
                    currentBestCalculated <= targetBenchmark ? '#15803d' : '#b45309',
                }}
              >
                {currentBestCalculated <= targetBenchmark
                  ? `🏆 底値基準より ${(targetBenchmark - currentBestCalculated).toFixed(1)}円 安い！即買い推奨！`
                  : `📊 底値基準より +${(currentBestCalculated - targetBenchmark).toFixed(1)}円（通常価格帯）`}
              </span>
            )}
          </div>
        </div>

        {/* 税表示切替 ＆ クリアバー */}
        <div className="calc-toolbar">
          <button
            type="button"
            className={`tax-toggle-btn ${includeTax ? 'active' : ''}`}
            onClick={() => setIncludeTax(!includeTax)}
          >
            {includeTax ? '✅ 税込(+8%)で計算中' : '税抜価格のまま計算（タップで+8%税込）'}
          </button>
          <button type="button" className="calc-reset-btn" onClick={handleResetAll}>
            <RotateCcw size={14} /> クリア
          </button>
        </div>

        {/* 商品A vs 商品B 比較カード */}
        <div className="calc-cards-grid">
          {/* 商品A */}
          <div className={`calc-product-card card-a ${winner === 'A' ? 'is-winner' : ''}`}>
            <div className="product-card-header">
              <span className="product-badge badge-a">商品 A</span>
              {winner === 'A' && <span className="winner-crown">👑 お得！</span>}
            </div>

            <div className="calc-input-group">
              <label>価格（円）</label>
              <button
                type="button"
                className={`calc-field-box ${activeField === 'priceA' ? 'focused' : ''}`}
                onClick={() => setActiveField('priceA')}
              >
                <span className="field-val">{priceA || '0'}</span>
                <span className="field-unit">円</span>
              </button>
              {discountA > 0 && (
                <div className="discounted-note">
                  割引後: <strong>{Math.round(numPriceA)}円</strong>
                </div>
              )}
            </div>

            <div className="calc-input-group">
              <label>内容量（g / ml / 個）</label>
              <button
                type="button"
                className={`calc-field-box ${activeField === 'weightA' ? 'focused' : ''}`}
                onClick={() => setActiveField('weightA')}
              >
                <span className="field-val">{weightA || '0'}</span>
                <span className="field-unit">g</span>
              </button>
            </div>

            <div className="discount-chips">
              {DISCOUNT_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`discount-chip ${discountA === opt.rate ? 'active' : ''}`}
                  onClick={() => setDiscountA(opt.rate)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="unit-price-result">
              <span>100g(ml)単価</span>
              <strong>{unitA !== null ? `${unitA.toFixed(1)} 円` : '---'}</strong>
            </div>
          </div>

          {/* 商品B */}
          <div className={`calc-product-card card-b ${winner === 'B' ? 'is-winner' : ''}`}>
            <div className="product-card-header">
              <span className="product-badge badge-b">商品 B</span>
              {winner === 'B' && <span className="winner-crown">👑 お得！</span>}
            </div>

            <div className="calc-input-group">
              <label>価格（円）</label>
              <button
                type="button"
                className={`calc-field-box ${activeField === 'priceB' ? 'focused' : ''}`}
                onClick={() => setActiveField('priceB')}
              >
                <span className="field-val">{priceB || '0'}</span>
                <span className="field-unit">円</span>
              </button>
              {discountB > 0 && (
                <div className="discounted-note">
                  割引後: <strong>{Math.round(numPriceB)}円</strong>
                </div>
              )}
            </div>

            <div className="calc-input-group">
              <label>内容量（g / ml / 個）</label>
              <button
                type="button"
                className={`calc-field-box ${activeField === 'weightB' ? 'focused' : ''}`}
                onClick={() => setActiveField('weightB')}
              >
                <span className="field-val">{weightB || '0'}</span>
                <span className="field-unit">g</span>
              </button>
            </div>

            <div className="discount-chips">
              {DISCOUNT_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`discount-chip ${discountB === opt.rate ? 'active' : ''}`}
                  onClick={() => setDiscountB(opt.rate)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="unit-price-result">
              <span>100g(ml)単価</span>
              <strong>{unitB !== null ? `${unitB.toFixed(1)} 円` : '---'}</strong>
            </div>
          </div>
        </div>

        {/* よく使う内容量ワンタップボタン */}
        <div className="weight-preset-bar">
          <span className="preset-label">
            <Sparkles size={13} /> 容量ワンタップ ({activeField.includes('A') ? '商品A' : '商品B'}):
          </span>
          <div className="preset-buttons">
            {WEIGHT_PRESETS.map((g) => (
              <button
                key={g}
                type="button"
                className="preset-g-btn"
                onClick={() => handleWeightPreset(g)}
              >
                {g}g
              </button>
            ))}
          </div>
        </div>

        {/* 大型数字テンキー */}
        <div className="calc-keypad">
          {['7', '8', '9', 'BS', '4', '5', '6', 'C', '1', '2', '3', 'NEXT', '0', '00'].map((key) => {
            if (key === 'BS') {
              return (
                <button
                  key={key}
                  type="button"
                  className="keypad-btn key-action"
                  onClick={() => handleKeypadPress('BS')}
                >
                  <Delete size={18} /> 1字消す
                </button>
              );
            }
            if (key === 'C') {
              return (
                <button
                  key={key}
                  type="button"
                  className="keypad-btn key-clear"
                  onClick={() => handleKeypadPress('C')}
                >
                  クリア
                </button>
              );
            }
            if (key === 'NEXT') {
              return (
                <button
                  key={key}
                  type="button"
                  className="keypad-btn key-next"
                  onClick={() => handleKeypadPress('NEXT')}
                >
                  次へ ➔
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                className={`keypad-btn ${key === '00' ? 'key-double' : ''}`}
                onClick={() => handleKeypadPress(key)}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* 機能案③：主要39品目の底値目安リスト ＆ マイ商品自由追加（デフォルト折りたたみ） */}
        <div
          style={{
            marginTop: '12px',
            borderTop: '2px dashed #e2e8f0',
            paddingTop: '10px',
          }}
        >
          <button
            type="button"
            onClick={() => setIsBottomListOpen(!isBottomListOpen)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderRadius: '10px',
              background: isBottomListOpen ? '#fef3c7' : '#f8fafc',
              border: '1px solid #cbd5e1',
              fontWeight: 800,
              fontSize: '0.82rem',
              color: '#0f172a',
            }}
          >
            <span>
              {isBottomListOpen
                ? '📋 底値一覧・マイ商品追加を閉じる ▲'
                : `📋 底値一覧を開く（全${bottomPrices.length}品目：肉魚・野菜・麺・飲料・油 ＋ マイ商品追加） ▾`}
            </span>
          </button>

          {isBottomListOpen && (
            <div style={{ marginTop: '8px' }}>
              {/* 上部コントロール：説明 ＆ マイ商品追加トグル */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px',
                  marginBottom: '8px',
                }}
              >
                <p style={{ fontSize: '0.7rem', color: '#64748b', margin: 0 }}>
                  タップで上の比較対象にセット。鉛筆アイコンで行きつけスーパーの底値に書き換え可能！
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddCustomOpen(!isAddCustomOpen)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 10px',
                    borderRadius: '999px',
                    background: isAddCustomOpen ? '#e2e8f0' : '#16a34a',
                    color: isAddCustomOpen ? '#0f172a' : '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                  }}
                >
                  {isAddCustomOpen ? (
                    <>
                      <X size={13} /> 閉じる
                    </>
                  ) : (
                    <>
                      <Plus size={13} /> 自分の好きな商品をマイ底値帳に追加
                    </>
                  )}
                </button>
              </div>

              {/* マイ商品追加インラインフォーム */}
              {isAddCustomOpen && (
                <form
                  onSubmit={handleAddCustomBottomItem}
                  style={{
                    background: '#f0fdf4',
                    border: '1.5px solid #86efac',
                    borderRadius: '10px',
                    padding: '9px 10px',
                    marginBottom: '10px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    alignItems: 'center',
                    fontSize: '0.74rem',
                  }}
                >
                  <input
                    type="text"
                    required
                    placeholder="商品名 (例: プロテインバー, 炭酸水箱)"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    style={{
                      flex: '1 1 160px',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.75rem',
                    }}
                  />
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as BottomPriceCategory)}
                    style={{
                      padding: '5px 6px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.74rem',
                      background: '#fff',
                    }}
                  >
                    {(Object.keys(BP_CATEGORY_META) as BottomPriceCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {BP_CATEGORY_META[cat].emoji} {BP_CATEGORY_META[cat].shortLabel}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customUnitType}
                    onChange={(e) => setCustomUnitType(e.target.value as '100g' | '1パック/袋')}
                    style={{
                      padding: '5px 6px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.74rem',
                      background: '#fff',
                    }}
                  >
                    <option value="100g">100g(ml)単価で比較</option>
                    <option value="1パック/袋">1パック/本/袋の価格で比較</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder="目標底値(円)"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    style={{
                      width: '105px',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.75rem',
                    }}
                  />
                  <input
                    type="text"
                    placeholder="メモ任意 (例: 業スーで158円)"
                    value={customMemo}
                    onChange={(e) => setCustomMemo(e.target.value)}
                    style={{
                      flex: '1 1 150px',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.75rem',
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      background: '#16a34a',
                      color: '#fff',
                      fontWeight: 800,
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '0.74rem',
                    }}
                  >
                    ＋ 登録する
                  </button>
                </form>
              )}

              {/* カテゴリ絞り込みピル */}
              <div
                style={{
                  display: 'flex',
                  gap: '5px',
                  overflowX: 'auto',
                  paddingBottom: '6px',
                  marginBottom: '6px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveBpCategory('ALL')}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '999px',
                    fontSize: '0.71rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    background: activeBpCategory === 'ALL' ? '#f59e0b' : '#f1f5f9',
                    color: activeBpCategory === 'ALL' ? '#ffffff' : '#475569',
                  }}
                >
                  すべて ({bottomPrices.length})
                </button>
                {customCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveBpCategory('CUSTOM')}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      fontSize: '0.71rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      background: activeBpCategory === 'CUSTOM' ? '#16a34a' : '#dcfce7',
                      color: activeBpCategory === 'CUSTOM' ? '#ffffff' : '#166534',
                    }}
                  >
                    ⭐ マイ追加 ({customCount})
                  </button>
                )}
                {(Object.keys(BP_CATEGORY_META) as BottomPriceCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveBpCategory(cat)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      fontSize: '0.71rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      background: activeBpCategory === cat ? '#f59e0b' : '#f1f5f9',
                      color: activeBpCategory === cat ? '#ffffff' : '#475569',
                    }}
                  >
                    {BP_CATEGORY_META[cat].emoji} {BP_CATEGORY_META[cat].shortLabel}
                  </button>
                ))}
              </div>

              {/* 底値カードグリッド */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))',
                  gap: '6px',
                  maxHeight: '250px',
                  overflowY: 'auto',
                  paddingRight: '4px',
                }}
              >
                {filteredBottomList.map((bp) => {
                  const isSelected = bp.id === selectedBpId;
                  const isEditing = bp.id === editingBpId;
                  const effectivePrice = bp.myBestPrice ?? bp.defaultTargetPrice;

                  return (
                    <div
                      key={bp.id}
                      onClick={() => setSelectedBpId(bp.id)}
                      style={{
                        border: isSelected ? '2px solid #f59e0b' : '1px solid #e2e8f0',
                        background: isSelected ? '#fffbeb' : '#f8fafc',
                        borderRadius: '10px',
                        padding: '7px 9px',
                        cursor: 'pointer',
                        fontSize: '0.74rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <strong style={{ color: '#0f172a' }}>
                          {bp.emoji} {bp.name}
                        </strong>
                        {isEditing ? (
                          <div
                            style={{ display: 'flex', alignItems: 'center', gap: '3px' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="number"
                              step="0.1"
                              value={editPriceInput}
                              onChange={(e) => setEditPriceInput(e.target.value)}
                              style={{
                                width: '56px',
                                padding: '2px 4px',
                                fontSize: '0.74rem',
                                border: '1px solid #f59e0b',
                                borderRadius: '4px',
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitManualEdit(bp.id)}
                              style={{
                                background: '#16a34a',
                                color: '#fff',
                                borderRadius: '4px',
                                padding: '2px 5px',
                              }}
                            >
                              <Check size={12} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <span
                              style={{
                                fontWeight: 800,
                                color: bp.myBestPrice ? '#15803d' : '#b45309',
                                background: bp.myBestPrice ? '#dcfce7' : '#fef3c7',
                                padding: '1px 6px',
                                borderRadius: '999px',
                                fontSize: '0.7rem',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {bp.myBestPrice ? 'マイ底値 ' : '目安 '}
                              {effectivePrice}円/{bp.unitType}
                            </span>
                            <button
                              type="button"
                              title="マイ底値を手動編集"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingBpId(bp.id);
                                setEditPriceInput(String(effectivePrice));
                              }}
                              style={{ color: '#64748b', padding: '2px' }}
                            >
                              <Edit3 size={12} />
                            </button>
                            {bp.isCustom && (
                              <button
                                type="button"
                                title="マイ商品を削除"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteCustomItem(bp.id, bp.name);
                                }}
                                style={{ color: '#ef4444', padding: '2px' }}
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: '0.67rem', color: '#64748b', marginTop: '2px' }}>
                        {bp.marketRangeLabel}
                      </div>
                      {bp.memo && (
                        <div style={{ fontSize: '0.66rem', color: '#475569', marginTop: '1px' }}>
                          💡 {bp.memo}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
