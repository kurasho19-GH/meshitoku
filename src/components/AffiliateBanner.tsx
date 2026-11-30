// ==========================================
// 機能⑦：画面文脈連動型アフィリエイト・おすすめ導線カード
// ENABLE_AFFILIATE_OFFERS フラグ（初期値 false）で表示ON/OFFを一括管理
// ==========================================

import React from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import { CONTEXTUAL_OFFERS, ENABLE_AFFILIATE_OFFERS } from '../data/masterData';
import type { MainTab } from '../types';

interface AffiliateBannerProps {
  contextTab: MainTab;
}

export const AffiliateBanner: React.FC<AffiliateBannerProps> = ({ contextTab }) => {
  // 全体フラグが false の場合は非表示（ASP審査通過＆本番URL差し替え後に true へ切替）
  if (!ENABLE_AFFILIATE_OFFERS) return null;

  const offer = CONTEXTUAL_OFFERS.find((o) => o.contextTab === contextTab);
  if (!offer || offer.enabled === false) return null;

  return (
    <div className="contextual-offer-card">
      <div className="offer-context-header">
        <span className="offer-pr-tag">PR・参謀の知恵袋</span>
        <span className="offer-context-label">{offer.contextLabel}</span>
      </div>
      <div className="offer-body">
        <div className="offer-emoji-box">{offer.emoji}</div>
        <div className="offer-content">
          <div className="offer-title-row">
            <span className="offer-highlight-badge">
              <Sparkles size={12} /> {offer.badge}
            </span>
            <h4 className="offer-title">{offer.title}</h4>
          </div>
          <p className="offer-subtitle">{offer.subtitle}</p>
          <a
            href={offer.searchQueryUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="offer-cta-link"
          >
            <span>{offer.ctaText}</span>
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </div>
  );
};
