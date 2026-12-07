// ==========================================
// 機能①＋機能案③：ワンタッチ切替式「100gお得計算機」
// ＆「主要39品目の底値目安リスト・マイ商品自由追加対応マイ底値帳（localStorage保存）」
// ==========================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RotateCcw,
  Award,
  Delete,
  ArrowLeft,
  BookmarkCheck,
  TrendingDown,
  Edit3,
  Check,
  Plus,
  Trash2,
  X,
  Keyboard,
  ChevronDown,
  ChevronUp,
  Undo2,
  Calculator,
} from 'lucide-react';
import { DEFAULT_BOTTOM_PRICES } from '../data/masterData';
import type { BottomPriceItem, BottomPriceCategory } from '../types';
import { isPlainObject, writeSafeJson } from '../utils/safeStorage';

interface PriceCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ActiveField = 'priceA' | 'weightA' | 'priceB' | 'weightB';

interface CalcSnapshot {
  priceA: string;
  weightA: string;
  discountA: number;
  priceB: string;
  weightB: string;
  discountB: number;
}

const WEIGHT_PRESETS = [100, 150, 200, 250, 300, 400, 500, 800, 1000];
const DISCOUNT_OPTIONS = [
  { label: '割引なし', rate: 0 },
  { label: '10%引き', rate: 0.1 },
  { label: '20%引き', rate: 0.2 },
  { label: '30%引き', rate: 0.3 },
  { label: '半額 (50%)', rate: 0.5 },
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

  // OSキーボードとの二重出現を防ぐため、デフォルトは内蔵テンキー優先（inputMode="none"）
  const [useOsKeyboard, setUseOsKeyboard] = useState<boolean>(false);

  // クリア操作のUndo用スナップショット
  const [undoSnapshot, setUndoSnapshot] = useState<CalcSnapshot | null>(null);

  useEffect(() => {
    if (!undoSnapshot) return;
    const t = window.setTimeout(() => setUndoSnapshot(null), 6000);
    return () => window.clearTimeout(t);
  }, [undoSnapshot]);

  // マイ商品の誤削除防止（2段階確認用ID）
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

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

  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // モーダル開閉時の背面スクロールロック・フォーカス移動＆復帰・Escapeキー閉じ
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // モーダル本体へ初期フォーカスを移動（操作位置を明確化）
    requestAnimationFrame(() => {
      modalContainerRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  // カテゴリ別にグループ化したリスト（セレクトボックス用）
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
    setUndoSnapshot(null);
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
    setUndoSnapshot(null);
    if (activeField === 'priceA' || activeField === 'weightA') {
      setWeightA(String(grams));
      setActiveField('priceB');
    } else {
      setWeightB(String(grams));
    }
  };

  const handleResetAll = () => {
    const hasAnyValue =
      priceA !== '' ||
      weightA !== '' ||
      priceB !== '' ||
      weightB !== '' ||
      discountA > 0 ||
      discountB > 0;
    if (hasAnyValue) {
      setUndoSnapshot({ priceA, weightA, discountA, priceB, weightB, discountB });
    }
    setPriceA('');
    setWeightA('');
    setDiscountA(0);
    setPriceB('');
    setWeightB('');
    setDiscountB(0);
    setActiveField('priceA');
  };

  const handleUndoReset = () => {
    if (!undoSnapshot) return;
    setPriceA(undoSnapshot.priceA);
    setWeightA(undoSnapshot.weightA);
    setDiscountA(undoSnapshot.discountA);
    setPriceB(undoSnapshot.priceB);
    setWeightB(undoSnapshot.weightB);
    setDiscountB(undoSnapshot.discountB);
    setUndoSnapshot(null);
  };

  // 単価計算ロジック（既存仕様を完全維持）
  const taxMultiplier = includeTax ? 1.08 : 1.0;
  const numPriceA = (parseFloat(priceA) || 0) * (1 - discountA) * taxMultiplier;
  const numWeightA = parseFloat(weightA) || 0;
  const unitA = numPriceA > 0 && numWeightA > 0 ? (numPriceA / numWeightA) * 100 : null;

  const numPriceB = (parseFloat(priceB) || 0) * (1 - discountB) * taxMultiplier;
  const numWeightB = parseFloat(weightB) || 0;
  const unitB = numPriceB > 0 && numWeightB > 0 ? (numPriceB / numWeightB) * 100 : null;

  // 勝敗判定（既存仕様を完全維持）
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

  // 現在選択されている底値アイテムとの比較（既存仕様を完全維持）
  const activeBpItem =
    bottomPrices.find((b) => b.id === selectedBpId) || bottomPrices[0];
  const targetBenchmark = activeBpItem.myBestPrice ?? activeBpItem.defaultTargetPrice;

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
    showTempNotice(`「${activeBpItem.name}」のマイ底値を ${rounded}円 に更新しました`);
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
    showTempNotice(`「${trimmedName}」をマイ底値帳に追加しました`);
  };

  // マイ商品の削除（2段階確認後に実行）
  const handleDeleteCustomItem = (id: string, name: string) => {
    setBottomPrices((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedBpId === id && next.length > 0) {
        setSelectedBpId(next[0].id);
      }
      return next;
    });
    setPendingDeleteId(null);
    showTempNotice(`「${name}」をマイ底値帳から削除しました`);
  };

  const customCount = bottomPrices.filter((b) => b.isCustom).length;

  return (
    <div
      className="calc-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="calc-modal-title"
    >
      <div
        ref={modalContainerRef}
        tabIndex={-1}
        className="calc-container"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー：簡潔なタイトル＋元の画面に戻るボタン */}
        <div className="calc-header">
          <div className="calc-title-box">
            <span className="calc-icon-mark" aria-hidden="true">
              <Calculator size={18} />
            </span>
            <div>
              <h2 id="calc-modal-title" className="calc-title">100gお得計算機</h2>
              <p className="calc-subtitle">単価比較 ＆ マイ底値帳</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="calc-back-btn"
            aria-label="元の画面に戻る"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>戻る</span>
          </button>
        </div>

        {/* 保存・削除通知またはクリアUndoバー */}
        {savedNotice && (
          <div className="modal-status-notice" role="status" aria-live="polite">
            {savedNotice}
          </div>
        )}
        {undoSnapshot && (
          <div className="calc-undo-bar" role="status" aria-live="polite">
            <span>入力をクリアしました</span>
            <button type="button" className="calc-undo-btn" onClick={handleUndoReset}>
              <Undo2 size={14} aria-hidden="true" />
              <span>元に戻す</span>
            </button>
          </div>
        )}

        {/* 専用計器ディスプレイ：左右の100g単価を巨大等幅数字で瞬間比較＋差額リードアウト */}
        <div
          className={`calc-instrument-display ${winner ? `winner-${winner.toLowerCase()}` : ''}`}
          aria-live="polite"
        >
          <div className="instrument-readout-grid">
            <div className={`instrument-cell ${winner === 'A' ? 'is-winner' : ''}`}>
              <div className="instrument-cell-head">
                <span className="instrument-micro-label">商品 A / 100g単価</span>
                {winner === 'A' && <span className="instrument-win-tag">お得</span>}
              </div>
              <div className="instrument-big-num tabular-nums">
                {unitA !== null ? unitA.toFixed(1) : '---'}
                {unitA !== null && <span className="instrument-unit">円</span>}
              </div>
            </div>

            <div className={`instrument-cell ${winner === 'B' ? 'is-winner' : ''}`}>
              <div className="instrument-cell-head">
                <span className="instrument-micro-label">商品 B / 100g単価</span>
                {winner === 'B' && <span className="instrument-win-tag">お得</span>}
              </div>
              <div className="instrument-big-num tabular-nums">
                {unitB !== null ? unitB.toFixed(1) : '---'}
                {unitB !== null && <span className="instrument-unit">円</span>}
              </div>
            </div>
          </div>

          <div className="instrument-verdict-bar">
            {winner === null && (
              <span className="instrument-verdict-muted">
                価格と内容量(g / ml / 個)を入力すると単価差を即計算します
              </span>
            )}
            {winner === 'TIE' && (
              <span className="instrument-verdict-main tabular-nums">
                どちらも同じ単価（100gあたり {unitA?.toFixed(1)}円）
              </span>
            )}
            {(winner === 'A' || winner === 'B') && (
              <div className="instrument-verdict-detail tabular-nums">
                <span className="instrument-verdict-main">
                  <Award size={15} aria-hidden="true" />
                  <strong>商品{winner}</strong> が 100gあたり{' '}
                  <strong className="instrument-diff-em">
                    {diffPer100g.toFixed(1)}円（{percentCheaper}%）お得
                  </strong>
                </span>
                <span className="instrument-verdict-sub">
                  {compareWeight}g換算で <strong>約{Math.round(totalSavingsForMaxWeight)}円</strong> 節約
                  {currentBestCalculated !== null && (
                    <>
                      {' '}／ {activeBpItem.name}基準比{' '}
                      <strong className={currentBestCalculated <= targetBenchmark ? 'is-deal' : ''}>
                        {currentBestCalculated <= targetBenchmark
                          ? `-${(targetBenchmark - currentBestCalculated).toFixed(1)}円（買い時）`
                          : `+${(currentBestCalculated - targetBenchmark).toFixed(1)}円`}
                      </strong>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 商品A vs 商品B 並列比較グリッド（375px幅でも横並び2カラム維持） */}
        <div className="calc-cards-grid">
          {/* 商品A */}
          <div className={`calc-product-card card-a ${winner === 'A' ? 'is-winner' : ''}`}>
            <div className="product-card-header">
              <span className="product-badge badge-a">商品 A</span>
              {winner === 'A' && <span className="winner-pill">お得</span>}
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-price-a">価格 (円)</label>
              <div
                className={`calc-field-box ${activeField === 'priceA' ? 'focused' : ''}`}
                onClick={() => setActiveField('priceA')}
              >
                <input
                  id="calc-price-a"
                  type="text"
                  inputMode={useOsKeyboard ? 'decimal' : 'none'}
                  pattern="[0-9.]*"
                  placeholder="0"
                  value={priceA}
                  onFocus={() => setActiveField('priceA')}
                  onChange={(e) => setFieldValue('priceA', e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
                  className="calc-field-input tabular-nums"
                />
                <span className="field-unit">円</span>
              </div>
              {discountA > 0 && (
                <div className="discounted-note tabular-nums">
                  割引後 {Math.round(numPriceA)}円
                </div>
              )}
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-weight-a">内容量 (g / ml / 個)</label>
              <div
                className={`calc-field-box ${activeField === 'weightA' ? 'focused' : ''}`}
                onClick={() => setActiveField('weightA')}
              >
                <input
                  id="calc-weight-a"
                  type="text"
                  inputMode={useOsKeyboard ? 'decimal' : 'none'}
                  pattern="[0-9.]*"
                  placeholder="0"
                  value={weightA}
                  onFocus={() => setActiveField('weightA')}
                  onChange={(e) => setFieldValue('weightA', e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
                  className="calc-field-input tabular-nums"
                />
                <span className="field-unit">g</span>
              </div>
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-discount-a">割引シール</label>
              <select
                id="calc-discount-a"
                value={discountA}
                onChange={(e) => setDiscountA(parseFloat(e.target.value))}
                className={`calc-discount-select ${discountA > 0 ? 'has-discount' : ''}`}
              >
                {DISCOUNT_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.rate}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 商品B */}
          <div className={`calc-product-card card-b ${winner === 'B' ? 'is-winner' : ''}`}>
            <div className="product-card-header">
              <span className="product-badge badge-b">商品 B</span>
              {winner === 'B' && <span className="winner-pill">お得</span>}
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-price-b">価格 (円)</label>
              <div
                className={`calc-field-box ${activeField === 'priceB' ? 'focused' : ''}`}
                onClick={() => setActiveField('priceB')}
              >
                <input
                  id="calc-price-b"
                  type="text"
                  inputMode={useOsKeyboard ? 'decimal' : 'none'}
                  pattern="[0-9.]*"
                  placeholder="0"
                  value={priceB}
                  onFocus={() => setActiveField('priceB')}
                  onChange={(e) => setFieldValue('priceB', e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
                  className="calc-field-input tabular-nums"
                />
                <span className="field-unit">円</span>
              </div>
              {discountB > 0 && (
                <div className="discounted-note tabular-nums">
                  割引後 {Math.round(numPriceB)}円
                </div>
              )}
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-weight-b">内容量 (g / ml / 個)</label>
              <div
                className={`calc-field-box ${activeField === 'weightB' ? 'focused' : ''}`}
                onClick={() => setActiveField('weightB')}
              >
                <input
                  id="calc-weight-b"
                  type="text"
                  inputMode={useOsKeyboard ? 'decimal' : 'none'}
                  pattern="[0-9.]*"
                  placeholder="0"
                  value={weightB}
                  onFocus={() => setActiveField('weightB')}
                  onChange={(e) => setFieldValue('weightB', e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
                  className="calc-field-input tabular-nums"
                />
                <span className="field-unit">g</span>
              </div>
            </div>

            <div className="calc-input-group">
              <label htmlFor="calc-discount-b">割引シール</label>
              <select
                id="calc-discount-b"
                value={discountB}
                onChange={(e) => setDiscountB(parseFloat(e.target.value))}
                className={`calc-discount-select ${discountB > 0 ? 'has-discount' : ''}`}
              >
                {DISCOUNT_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.rate}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* よく使う内容量ワンタップボタン（1行横スクロールで省スペース化） */}
        <div className="weight-preset-bar">
          <span className="preset-label">
            容量ワンタップ（{activeField.includes('A') ? '商品A' : '商品B'}）
          </span>
          <div className="preset-buttons">
            {WEIGHT_PRESETS.map((g) => (
              <button
                key={g}
                type="button"
                className="preset-g-btn tabular-nums"
                onClick={() => handleWeightPreset(g)}
              >
                {g}g
              </button>
            ))}
          </div>
        </div>

        {/* 税表示切替・入力方式切替・クリアバー */}
        <div className="calc-toolbar">
          <button
            type="button"
            className={`tax-toggle-btn ${includeTax ? 'active' : ''}`}
            onClick={() => setIncludeTax(!includeTax)}
            aria-pressed={includeTax}
          >
            {includeTax ? '税込(+8%) 計算中' : '税抜（+8%税込に切替）'}
          </button>
          <button
            type="button"
            className={`tax-toggle-btn ${useOsKeyboard ? 'active' : ''}`}
            onClick={() => setUseOsKeyboard(!useOsKeyboard)}
            aria-pressed={useOsKeyboard}
            title="スマホ標準の数字キーボードを使う場合はONにしてください"
          >
            <Keyboard size={14} aria-hidden="true" />
            <span>{useOsKeyboard ? 'OS入力ON' : 'テンキー優先'}</span>
          </button>
          <button type="button" className="calc-reset-btn" onClick={handleResetAll}>
            <RotateCcw size={15} aria-hidden="true" />
            <span>クリア</span>
          </button>
        </div>

        {/* 大型数字テンキー（OSキーボードOFF時は親指だけで完結） */}
        {!useOsKeyboard && (
          <div className="calc-keypad" aria-label="数字テンキー">
            {['7', '8', '9', 'BS', '4', '5', '6', 'C', '1', '2', '3', 'NEXT', '0', '00'].map((key) => {
              if (key === 'BS') {
                return (
                  <button
                    key={key}
                    type="button"
                    className="keypad-btn key-action"
                    onClick={() => handleKeypadPress('BS')}
                    aria-label="1文字消す"
                  >
                    <Delete size={18} aria-hidden="true" />
                    <span>消す</span>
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
                    項目クリア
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
                    次へ
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  className={`keypad-btn tabular-nums ${key === '00' ? 'key-double' : ''}`}
                  onClick={() => handleKeypadPress(key)}
                >
                  {key}
                </button>
              );
            })}
          </div>
        )}

        {/* 底値相場チェック（フラットなセパレーター構成に整理） */}
        <div className="bp-section-block">
          <div className="bp-compare-top">
            <div className="bp-select-wrap">
              <div className="bp-label-row">
                <TrendingDown size={16} aria-hidden="true" className="inline-icon" />
                <label htmlFor="bp-target-select" className="bp-section-label">
                  底値相場チェック
                </label>
              </div>
              <select
                id="bp-target-select"
                value={selectedBpId}
                onChange={(e) => setSelectedBpId(e.target.value)}
                className="bp-select-control"
              >
                {groupedBottomPrices.customs.length > 0 && (
                  <optgroup label="マイ追加商品">
                    {groupedBottomPrices.customs.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.name}（マイ底値: {bp.myBestPrice ?? bp.defaultTargetPrice}円/{bp.unitType}）
                      </option>
                    ))}
                  </optgroup>
                )}
                {groupedBottomPrices.byCat.map((group) => (
                  <optgroup key={group.cat} label={group.meta.label}>
                    {group.items.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.name}（基準: {bp.myBestPrice ?? bp.defaultTargetPrice}円/{bp.unitType}）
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
                className="bp-save-btn tabular-nums"
              >
                <BookmarkCheck size={16} aria-hidden="true" />
                <span>今の最安 ({currentBestCalculated.toFixed(1)}円) をマイ底値に保存</span>
              </button>
            )}
          </div>

          <div className="bp-compare-meta tabular-nums">
            <span>
              {activeBpItem.marketRangeLabel} ／ 基準:{' '}
              <strong>
                {targetBenchmark}円/{activeBpItem.unitType}
              </strong>
            </span>
            {currentBestCalculated !== null && (
              <span
                className={
                  currentBestCalculated <= targetBenchmark
                    ? 'bp-diff-badge is-deal'
                    : 'bp-diff-badge is-normal'
                }
              >
                {currentBestCalculated <= targetBenchmark
                  ? `底値基準より -${(targetBenchmark - currentBestCalculated).toFixed(1)}円（買い時）`
                  : `底値基準より +${(currentBestCalculated - targetBenchmark).toFixed(1)}円`}
              </span>
            )}
          </div>
        </div>

        {/* 主要39品目の底値目安リスト ＆ マイ商品自由追加（デフォルト折りたたみ） */}
        <div className="bp-accordion-wrap">
          <button
            type="button"
            onClick={() => setIsBottomListOpen(!isBottomListOpen)}
            className={`bp-accordion-trigger ${isBottomListOpen ? 'is-open' : ''}`}
            aria-expanded={isBottomListOpen}
          >
            <span>
              底値一覧・マイ商品追加（全{bottomPrices.length}品目）
            </span>
            {isBottomListOpen ? (
              <ChevronUp size={18} aria-hidden="true" />
            ) : (
              <ChevronDown size={18} aria-hidden="true" />
            )}
          </button>

          {isBottomListOpen && (
            <div className="bp-accordion-body">
              <div className="bp-list-header">
                <p className="bp-list-hint">
                  タップで上の比較対象にセット。編集ボタンで行きつけスーパーの底値に更新できます。
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddCustomOpen(!isAddCustomOpen)}
                  className={`bp-add-toggle-btn ${isAddCustomOpen ? 'is-open' : ''}`}
                >
                  {isAddCustomOpen ? (
                    <>
                      <X size={16} aria-hidden="true" />
                      <span>フォームを閉じる</span>
                    </>
                  ) : (
                    <>
                      <Plus size={16} aria-hidden="true" />
                      <span>マイ商品を追加</span>
                    </>
                  )}
                </button>
              </div>

              {/* マイ商品追加インラインフォーム */}
              {isAddCustomOpen && (
                <form onSubmit={handleAddCustomBottomItem} className="bp-custom-form">
                  <input
                    type="text"
                    required
                    placeholder="商品名 (例: プロテインバー, 炭酸水箱)"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="bp-form-input bp-input-wide"
                  />
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as BottomPriceCategory)}
                    className="bp-form-select"
                  >
                    {(Object.keys(BP_CATEGORY_META) as BottomPriceCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {BP_CATEGORY_META[cat].shortLabel}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customUnitType}
                    onChange={(e) => setCustomUnitType(e.target.value as '100g' | '1パック/袋')}
                    className="bp-form-select"
                  >
                    <option value="100g">100g(ml)単価で比較</option>
                    <option value="1パック/袋">1パック/本/袋の価格で比較</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9.]*"
                    required
                    placeholder="目標底値(円)"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="bp-form-input bp-input-price tabular-nums"
                  />
                  <input
                    type="text"
                    placeholder="メモ任意 (例: 業スーで158円)"
                    value={customMemo}
                    onChange={(e) => setCustomMemo(e.target.value)}
                    className="bp-form-input bp-input-wide"
                  />
                  <button type="submit" className="bp-form-submit">
                    登録する
                  </button>
                </form>
              )}

              {/* カテゴリ絞り込みピル */}
              <div className="bp-cat-filter-row">
                <button
                  type="button"
                  onClick={() => setActiveBpCategory('ALL')}
                  className={`bp-cat-pill ${activeBpCategory === 'ALL' ? 'active' : ''}`}
                >
                  すべて ({bottomPrices.length})
                </button>
                {customCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveBpCategory('CUSTOM')}
                    className={`bp-cat-pill ${activeBpCategory === 'CUSTOM' ? 'active' : ''}`}
                  >
                    マイ商品 ({customCount})
                  </button>
                )}
                {(Object.keys(BP_CATEGORY_META) as BottomPriceCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveBpCategory(cat)}
                    className={`bp-cat-pill ${activeBpCategory === cat ? 'active' : ''}`}
                  >
                    {BP_CATEGORY_META[cat].shortLabel}
                  </button>
                ))}
              </div>

              {/* 底値アイテム一覧 */}
              <div className="bp-cards-grid">
                {filteredBottomList.map((bp) => {
                  const effectivePrice = bp.myBestPrice ?? bp.defaultTargetPrice;
                  const isEditing = editingBpId === bp.id;
                  const isSelected = selectedBpId === bp.id;
                  const isConfirmingDelete = pendingDeleteId === bp.id;

                  return (
                    <div
                      key={bp.id}
                      onClick={() => {
                        if (!isEditing && !isConfirmingDelete) setSelectedBpId(bp.id);
                      }}
                      className={`bp-list-item ${isSelected ? 'is-selected' : ''}`}
                    >
                      <div className="bp-item-top">
                        <div className="bp-item-title-wrap">
                          <span className="bp-item-name">{bp.name}</span>
                          {bp.isCustom && <span className="bp-custom-tag">マイ</span>}
                        </div>

                        {isEditing ? (
                          <div className="bp-edit-inline" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              inputMode="decimal"
                              pattern="[0-9.]*"
                              value={editPriceInput}
                              onChange={(e) =>
                                setEditPriceInput(e.target.value.replace(/[^0-9.]/g, ''))
                              }
                              className="bp-edit-input tabular-nums"
                              aria-label={`${bp.name}のマイ底値`}
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitManualEdit(bp.id)}
                              aria-label="保存"
                              className="bp-icon-btn is-save"
                            >
                              <Check size={18} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBpId(null)}
                              aria-label="キャンセル"
                              className="bp-icon-btn"
                            >
                              <X size={18} aria-hidden="true" />
                            </button>
                          </div>
                        ) : isConfirmingDelete ? (
                          <div className="bp-delete-confirm" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomItem(bp.id, bp.name)}
                              className="bp-confirm-del-btn"
                            >
                              削除する
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="bp-confirm-cancel-btn"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div className="bp-item-actions">
                            <span
                              className={`bp-price-tag tabular-nums ${bp.myBestPrice ? 'is-my' : ''}`}
                            >
                              {bp.myBestPrice ? 'マイ底値 ' : '目安 '}
                              {effectivePrice}円/{bp.unitType}
                            </span>
                            <button
                              type="button"
                              title="マイ底値を手動編集"
                              aria-label={`${bp.name}のマイ底値を手動編集`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteId(null);
                                setEditingBpId(bp.id);
                                setEditPriceInput(String(effectivePrice));
                              }}
                              className="bp-icon-btn"
                            >
                              <Edit3 size={17} aria-hidden="true" />
                            </button>
                            {bp.isCustom && (
                              <button
                                type="button"
                                title="マイ商品を削除"
                                aria-label={`${bp.name}を削除`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingBpId(null);
                                  setPendingDeleteId(bp.id);
                                }}
                                className="bp-icon-btn is-danger"
                              >
                                <Trash2 size={17} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="bp-item-meta">{bp.marketRangeLabel}</div>
                      {bp.memo && <div className="bp-item-memo">メモ: {bp.memo}</div>}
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
