// ==========================================
// メシトク - 利用規約・免責事項・お問い合わせ・プライバシー・データ引き継ぎモーダル
// ==========================================

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldAlert,
  Lock,
  ExternalLink,
  Database,
  Copy,
  Upload,
  RotateCcw,
  Check,
  MessageSquare,
} from 'lucide-react';
import { ENABLE_AFFILIATE_OFFERS } from '../data/masterData';

interface InfoAndDisclaimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CONTACT_FORM_URL = 'https://forms.gle/S4cr2mt2ZVBhASXPA';

const BACKUP_KEYS = [
  'zubora_nutrition_stock_v1',
  'zubora_nutrition_shopping_v1',
  'zubora_nutrition_selected_tags_v1',
  'zubora_bottom_prices_v1',
  'zubora_daily_meals_v1',
  'lastTrackedDate',
  'zubora_target_gender_v1',
  'zubora_portion_map_v1',
];

export const InfoAndDisclaimerModal: React.FC<InfoAndDisclaimerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [restoreJsonText, setRestoreJsonText] = useState<string>('');
  const [isRestoreOpen, setIsRestoreOpen] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // モーダル開閉時の背面スクロールロック・フォーカス移動＆復帰・Escapeキー閉じ
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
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

  if (!isOpen) return null;

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3200);
  };

  // 全ローカルデータをJSON文字列としてクリップボードにコピー
  const handleCopyBackup = async () => {
    try {
      const dump: Record<string, unknown> = {
        app: 'meshitoku',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        data: {} as Record<string, string>,
      };
      const dataObj = dump.data as Record<string, string>;
      BACKUP_KEYS.forEach((k) => {
        const val = localStorage.getItem(k);
        if (val !== null) {
          dataObj[k] = val;
        }
      });
      const jsonStr = JSON.stringify(dump);
      await navigator.clipboard.writeText(jsonStr);
      notify('✅ バックアップ用データをクリップボードにコピーしました！メモ帳等に貼り付けて保管できます');
    } catch {
      notify('⚠️ クリップボードへのコピーに失敗しました。ブラウザの権限をご確認ください');
    }
  };

  // JSON文字列からデータを復元してリロード（旧バックアップ識別子との後方互換も確保）
  const handleApplyRestore = () => {
    try {
      const parsed = JSON.parse(restoreJsonText.trim());
      const validAppIds = ['meshitoku', 'zubora-nutrition-advisor'];
      if (
        !parsed ||
        !validAppIds.includes(parsed.app) ||
        typeof parsed.data !== 'object' ||
        parsed.data === null
      ) {
        notify('⚠️ バックアップデータの形式が正しくありません');
        return;
      }
      BACKUP_KEYS.forEach((k) => {
        if (typeof parsed.data[k] === 'string') {
          localStorage.setItem(k, parsed.data[k]);
        }
      });
      window.location.reload();
    } catch {
      notify('⚠️ JSONデータの読み取りに失敗しました。コピー漏れがないかご確認ください');
    }
  };

  // 全データ初期化
  const handleFullReset = () => {
    BACKUP_KEYS.forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  };

  return (
    <div
      className="calc-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
    >
      <div
        ref={modalContainerRef}
        tabIndex={-1}
        className="calc-container info-modal-container"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="calc-header">
          <div className="calc-title-box">
            <div>
              <h2 id="info-modal-title" className="calc-title">利用規約・免責事項・データ管理</h2>
              <p className="calc-subtitle">メシトク｜買い物・在庫・栄養・レシピを一本化</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="calc-back-btn"
            aria-label="閉じる"
          >
            <X size={16} />
            <span>閉じる</span>
          </button>
        </div>

        {statusMsg && (
          <div className="modal-status-notice" role="status" aria-live="polite">
            {statusMsg}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            fontSize: '0.875rem',
            lineHeight: 1.65,
            color: '#334155',
          }}
        >
          {/* 1. 免責事項 */}
          <section
            style={{
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              borderRadius: '12px',
              padding: '11px 13px',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#92400e',
                margin: '0 0 6px 0',
              }}
            >
              <ShieldAlert size={16} color="#d97706" />
              1. 免責事項・ご利用上の注意
            </h3>
            <p
              style={{
                margin: '0 0 8px 0',
                fontWeight: 800,
                color: '#78350f',
                background: '#fef3c7',
                padding: '6px 9px',
                borderRadius: '8px',
              }}
            >
              ※ 表示される栄養価・価格比較・調理情報は一般的な目安であり、医療・栄養指導や特定の効果を保証するものではありません。
            </p>
            <ul style={{ margin: 0, paddingLeft: '18px', color: '#78350f' }}>
              <li>
                栄養素・食塩相当量・目標基準値・保存日数等は、文部科学省『日本食品標準成分表（八訂）増補2023年』および厚生労働省『日本人の食事摂取基準（2025年版）』等を参考にした概算値です。実際の商品の成分・アレルゲン・消費期限はお手元のパッケージ表示をご確認ください。
              </li>
              <li>
                <strong>腎臓疾患（カリウム・タンパク質・塩分制限）・高血圧・糖尿病等の持病をお持ちの方、通院・服薬中の方、妊娠中・授乳中の方、乳幼児（1歳未満のはちみつ禁忌等）、食物アレルギーをお持ちの方</strong>は、必ず主治医・管理栄養士の指導に従ってください。
              </li>
            </ul>
          </section>

          {/* 2. お問い合わせフォーム */}
          <section
            style={{
              background: '#eff6ff',
              border: '1px solid #93c5fd',
              borderRadius: '12px',
              padding: '11px 13px',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#1e3a8a',
                margin: '0 0 6px 0',
              }}
            >
              <MessageSquare size={16} color="#2563eb" />
              2. お問い合わせ・ご要望窓口
            </h3>
            <p style={{ margin: '0 0 8px 0', color: '#1e40af' }}>
              不具合のご報告・ご要望はこちらのお問い合わせフォーム（対象アプリで「メシトク」を選択）よりお送りください。
            </p>
            <a
              href={CONTACT_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#2563eb',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.76rem',
                padding: '7px 14px',
                borderRadius: '8px',
                textDecoration: 'none',
              }}
            >
              <span>📮 お問い合わせフォームを開く</span>
              <ExternalLink size={13} />
            </a>
          </section>

          {/* 3. プライバシー・端末内保存仕様 */}
          <section
            style={{
              background: '#f0fdf4',
              border: '1px solid #86efac',
              borderRadius: '12px',
              padding: '11px 13px',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#14532d',
                margin: '0 0 6px 0',
              }}
            >
              <Lock size={16} color="#16a34a" />
              3. プライバシー保護 ＆ データの保存場所について
            </h3>
            <p style={{ margin: 0, color: '#166534' }}>
              会員登録は不要です。登録された<strong>「家の在庫台帳」「買い物リスト」「マイ底値帳」「3食トラッカー記録」などのデータは外部サーバーへ一切送信されず、お使いの端末ブラウザ内（localStorage）のみに安全に保存</strong>されます。
              <br />
              ※ブラウザの「閲覧履歴・サイトデータの消去」を実行した場合やシークレットモード利用時はデータがリセットされますので、機種変更時などは下のバックアップ機能をご活用ください。
            </p>
          </section>

          {/* 4. 外部レシピ連携・広告掲載ポリシー */}
          <section
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '11px 13px',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#0f172a',
                margin: '0 0 6px 0',
              }}
            >
              <ExternalLink size={16} color="#475569" />
              4. 外部レシピ検索連携 ＆ 広告掲載ポリシー
            </h3>
            <p style={{ margin: 0 }}>
              本アプリのレシピ検索リンクは、選択された食材キーワードをもとに外部レシピサービス（クックパッド・クラシル・楽天レシピ・YouTube等）の検索結果ページを新しいタブで開く便利機能であり、各サービス運営会社との公式提携を示すものではありません。
              {ENABLE_AFFILIATE_OFFERS && (
                <>
                  <br />
                  また、アプリ内の「PR」表記があるおすすめ枠には各種アフィリエイトプログラム（楽天アフィリエイト・Amazonアソシエイト等）が含まれます。Amazonのアソシエイトとして、メシトクは適格販売により収入を得ています。
                </>
              )}
            </p>
          </section>

          {/* 5. データ引き継ぎ（バックアップ／復元）＆ 初期化 */}
          <section
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              padding: '11px 13px',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#0f172a',
                margin: '0 0 8px 0',
              }}
            >
              <Database size={16} color="#2563eb" />
              5. データのバックアップ引き継ぎ ＆ 初期化
            </h3>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                onClick={handleCopyBackup}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  background: '#16a34a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  minHeight: '44px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                }}
              >
                <Copy size={14} />
                <span>在庫・マイ底値をバックアップ（コピー）</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRestoreOpen(!isRestoreOpen)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  background: '#ffffff',
                  border: '1px solid #94a3b8',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  minHeight: '44px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                }}
              >
                <Upload size={14} />
                <span>バックアップから復元する</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: '#fff1f2',
                    border: '1px solid #fda4af',
                    color: '#be123c',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    minHeight: '44px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                  }}
                >
                  <RotateCcw size={14} />
                  <span>初期状態にリセット</span>
                </button>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', width: '100%', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={handleFullReset}
                    style={{
                      background: '#dc2626',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      minHeight: '44px',
                      padding: '10px 14px',
                      borderRadius: '8px',
                    }}
                  >
                    本当に全データを初期化する
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    style={{
                      background: '#e2e8f0',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      minHeight: '44px',
                      padding: '10px 14px',
                      borderRadius: '8px',
                    }}
                  >
                    キャンセル
                  </button>
                </div>
              )}
            </div>

            {isRestoreOpen && (
              <div style={{ marginTop: '10px' }}>
                <textarea
                  rows={3}
                  placeholder='コピーしたバックアップ文字列（{"app":"meshitoku"...}）をここに貼り付けてください'
                  value={restoreJsonText}
                  onChange={(e) => setRestoreJsonText(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid #94a3b8',
                    fontSize: '1rem',
                    fontFamily: 'monospace',
                    marginBottom: '8px',
                  }}
                />
                <button
                  type="button"
                  onClick={handleApplyRestore}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    minHeight: '44px',
                    padding: '10px 16px',
                    borderRadius: '8px',
                  }}
                >
                  <Check size={14} />
                  <span>このデータを復元して再読み込み</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
