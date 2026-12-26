/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V4 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Check, Download, Lock, Share2 } from 'lucide-react';
import { RANK_BEAR_SRC } from './rankBears';
import { compressImageFile } from '../lib/imageResize';
import type { GameStateResponse, RankTierKey } from '../types';
import { resolveAvatarBadgeSrc } from './AvatarBadge';
import { StampBookSection } from './StampBookSection';
import { StampShelf } from './StampShelf';

/** ของสะสม 3 แบบในแท็บการ์ดบุญ: ตราระดับ (จากดวงบุญ), ตราประทับ (จากการเช็กอิน), ชุดน้องหมี (จากการขึ้นระดับ) */
type CollectionTab = 'rank' | 'stamps' | 'bears';

interface MeritCardViewProps {
  state: GameStateResponse;
  onUpdateAvatar: (customAvatarUrl: string) => Promise<void>;
  selectedFrame: string;
  onSelectFrame: (frameKey: string) => void;
  onGoToMap?: () => void;
}

interface RankCardPalette {
  stars: number;
  frameTop: string;
  frameBot: string;
  lip: string;
  horizonArc: string;
  ribbonMain: string;
  ribbonTail: string;
  ringTop: string;
  ringBot: string;
  halo: string;
  shieldFill: string;
  shieldDark: string;
  shieldLight: string;
  motif: 'drop' | 'spark' | 'star' | 'wings' | 'gem' | 'crown';
}

const RANK_CARD_PALETTES: Record<RankTierKey, RankCardPalette> = {
  bronze: {
    stars: 1,
    frameTop: '#E7C29E',
    frameBot: '#C88A56',
    lip: '#9A5F32',
    horizonArc: '#FED7AA',
    ribbonMain: '#B45309',
    ribbonTail: '#78350F',
    ringTop: '#F3CAA2',
    ringBot: '#B45309',
    halo: 'rgba(217, 119, 6, 0.28)',
    shieldFill: '#D97706',
    shieldDark: '#92400E',
    shieldLight: '#FDE68A',
    motif: 'drop',
  },
  silver: {
    stars: 2,
    frameTop: '#E2E8F0',
    frameBot: '#94A3B8',
    lip: '#64748B',
    horizonArc: '#CBD5E1',
    ribbonMain: '#475569',
    ribbonTail: '#334155',
    ringTop: '#F1F5F9',
    ringBot: '#64748B',
    halo: 'rgba(148, 163, 184, 0.34)',
    shieldFill: '#94A3B8',
    shieldDark: '#475569',
    shieldLight: '#F8FAFC',
    motif: 'spark',
  },
  gold: {
    stars: 3,
    frameTop: '#FDE68A',
    frameBot: '#F59E0B',
    lip: '#B45309',
    horizonArc: '#FDE68A',
    ribbonMain: '#D97706',
    ribbonTail: '#92400E',
    ringTop: '#FEF08A',
    ringBot: '#D97706',
    halo: 'rgba(252, 189, 30, 0.42)',
    shieldFill: '#FCBD1E',
    shieldDark: '#B45309',
    shieldLight: '#FEF9C3',
    motif: 'star',
  },
  platinum: {
    stars: 4,
    frameTop: '#BAE6FD',
    frameBot: '#0EA5E9',
    lip: '#0369A1',
    horizonArc: '#7DD3FC',
    ribbonMain: '#0284C7',
    ribbonTail: '#075985',
    ringTop: '#E0F2FE',
    ringBot: '#0284C7',
    halo: 'rgba(14, 165, 233, 0.34)',
    shieldFill: '#38BDF8',
    shieldDark: '#0369A1',
    shieldLight: '#E0F2FE',
    motif: 'wings',
  },
  diamond: {
    stars: 5,
    frameTop: '#93C5FD',
    frameBot: '#2B3BBA',
    lip: '#1E3A8A',
    horizonArc: '#93C5FD',
    ribbonMain: '#2B3BBA',
    ribbonTail: '#1E293B',
    ringTop: '#BFDBFE',
    ringBot: '#2B3BBA',
    halo: 'rgba(43, 59, 186, 0.34)',
    shieldFill: '#3B82F6',
    shieldDark: '#1E3A8A',
    shieldLight: '#DBEAFE',
    motif: 'gem',
  },
  conqueror: {
    stars: 6,
    frameTop: '#FDE047',
    frameBot: '#E42422',
    lip: '#991B1B',
    horizonArc: '#FCD34D',
    ribbonMain: '#C50E44',
    ribbonTail: '#7F1D1D',
    ringTop: '#FEF08A',
    ringBot: '#E42422',
    halo: 'rgba(252, 189, 30, 0.48)',
    shieldFill: '#FCBD1E',
    shieldDark: '#C50E44',
    shieldLight: '#FEF9C3',
    motif: 'crown',
  },
};

const RANK_TIERS: Array<{ key: RankTierKey; label: string; minPts: string; min: number }> = [
  { key: 'bronze', label: 'Bronze', minPts: '0+', min: 0 },
  { key: 'silver', label: 'Silver', minPts: '500+', min: 500 },
  { key: 'gold', label: 'Gold', minPts: '1,500+', min: 1500 },
  { key: 'platinum', label: 'Platinum', minPts: '3,000+', min: 3000 },
  { key: 'diamond', label: 'Diamond', minPts: '5,000+', min: 5000 },
  { key: 'conqueror', label: 'Conqueror', minPts: '7,500+', min: 7500 },
];

/** ตราแบบพื้นโปร่งใส (ตัดจาก public/ranks/*.jpg) สำหรับตู้โชว์ตราเกียรติยศ */
const RANK_SHOWCASE_SRC: Record<RankTierKey, string> = {
  bronze: '/ranks/bronze.webp',
  silver: '/ranks/silver.webp',
  gold: '/ranks/gold.webp',
  platinum: '/ranks/platinum.webp',
  diamond: '/ranks/diamond.webp',
  conqueror: '/ranks/conqueror.webp',
};

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke?: string,
  strokeWidth = 2,
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawRankShieldCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: RankCardPalette,
  scale = 1.65,
) {
  ctx.save();

  // Soft radial halo behind crest
  const haloR = (88 * scale) / 1.65;
  const haloGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, haloR);
  haloGrad.addColorStop(0, palette.halo);
  haloGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  const s = scale; // scale factor relative to 80x80 design space
  ctx.translate(cx - 40 * s, cy - 40 * s);
  ctx.scale(s, s);

  // Side wings for Platinum & Conqueror
  if (palette.motif === 'wings' || palette.motif === 'crown') {
    ctx.fillStyle = palette.shieldLight;
    ctx.strokeStyle = palette.shieldDark;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(12, 34);
    ctx.bezierCurveTo(4, 30, 3, 20, 11, 18);
    ctx.bezierCurveTo(9, 23, 12, 26, 17, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(68, 34);
    ctx.bezierCurveTo(76, 30, 77, 20, 69, 18);
    ctx.bezierCurveTo(71, 23, 68, 26, 63, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Top crown for Conqueror
  if (palette.motif === 'crown') {
    ctx.fillStyle = '#FCBD1E';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(25, 18);
    ctx.lineTo(29, 7);
    ctx.lineTo(36, 14);
    ctx.lineTo(40, 5);
    ctx.lineTo(44, 14);
    ctx.lineTo(51, 7);
    ctx.lineTo(55, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Outer shield with soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.moveTo(40, 14);
  ctx.lineTo(62, 22);
  ctx.lineTo(60, 44);
  ctx.bezierCurveTo(59, 56, 49, 64, 40, 69);
  ctx.bezierCurveTo(31, 64, 21, 56, 20, 44);
  ctx.lineTo(18, 22);
  ctx.closePath();
  ctx.fillStyle = palette.shieldFill;
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Inner faceted border
  ctx.beginPath();
  ctx.moveTo(40, 17.5);
  ctx.lineTo(58.8, 24.2);
  ctx.lineTo(57.2, 43.4);
  ctx.bezierCurveTo(56.2, 53.2, 48, 60.2, 40, 64.8);
  ctx.bezierCurveTo(32, 60.2, 23.8, 53.2, 22.8, 43.4);
  ctx.lineTo(21.2, 24.2);
  ctx.closePath();
  ctx.strokeStyle = palette.shieldDark;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Right-half flat 2.5D facet shade
  ctx.beginPath();
  ctx.moveTo(40, 17.5);
  ctx.lineTo(58.8, 24.2);
  ctx.lineTo(57.2, 43.4);
  ctx.bezierCurveTo(56.2, 53.2, 48, 60.2, 40, 64.8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fill();

  // Center emblem motif
  ctx.fillStyle = palette.shieldLight;
  if (palette.motif === 'drop') {
    ctx.beginPath();
    ctx.moveTo(40, 26);
    ctx.bezierCurveTo(40, 26, 32, 36, 32, 42);
    ctx.arc(40, 42, 8, Math.PI, 0, true);
    ctx.bezierCurveTo(48, 36, 40, 26, 40, 26);
    ctx.closePath();
    ctx.fill();
  } else if (palette.motif === 'spark') {
    ctx.beginPath();
    ctx.moveTo(40, 24);
    ctx.lineTo(43.5, 35.5);
    ctx.lineTo(55, 39);
    ctx.lineTo(43.5, 42.5);
    ctx.lineTo(40, 54);
    ctx.lineTo(36.5, 42.5);
    ctx.lineTo(25, 39);
    ctx.lineTo(36.5, 35.5);
    ctx.closePath();
    ctx.fill();
  } else if (palette.motif === 'gem') {
    ctx.beginPath();
    ctx.moveTo(40, 25);
    ctx.lineTo(51, 37);
    ctx.lineTo(40, 53);
    ctx.lineTo(29, 37);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.shieldDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    drawStarShape(ctx, 40, 39, 13, 5.5, palette.shieldLight);
  }

  ctx.restore();
}

function drawCurvedRibbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  palette: RankCardPalette,
  rw = 570,
) {
  ctx.save();
  const x0 = cx - rw / 2;

  // Left & Right tails
  ctx.fillStyle = palette.ribbonTail;
  ctx.beginPath();
  ctx.moveTo(x0 - 24, cy - 8);
  ctx.lineTo(x0 + 36, cy - 20);
  ctx.lineTo(x0 + 36, cy + 32);
  ctx.lineTo(x0 - 40, cy + 40);
  ctx.lineTo(x0 - 16, cy + 16);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x0 + rw + 24, cy - 8);
  ctx.lineTo(x0 + rw - 36, cy - 20);
  ctx.lineTo(x0 + rw - 36, cy + 32);
  ctx.lineTo(x0 + rw + 40, cy + 40);
  ctx.lineTo(x0 + rw + 16, cy + 16);
  ctx.closePath();
  ctx.fill();

  // Main curved ribbon body
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = palette.ribbonMain;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 + 14, cy - 22);
  ctx.quadraticCurveTo(cx, cy - 46, x0 + rw - 14, cy - 22);
  ctx.lineTo(x0 + rw - 24, cy + 34);
  ctx.quadraticCurveTo(cx, cy + 12, x0 + 24, cy + 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Ribbon label
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Kanit", "Noto Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

function drawStatBadgeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  kind: 'merit' | 'stops' | 'missions',
) {
  ctx.save();
  // Soft white circle holder
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle =
    kind === 'merit' ? '#FFFBEB' : kind === 'stops' ? '#ECFDF5' : '#EEF2FF';
  ctx.beginPath();
  ctx.arc(cx, cy, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  if (kind === 'merit') {
    drawStarShape(ctx, cx, cy, 18, 8.2, '#FCBD1E', '#D97706', 2.4);
  } else if (kind === 'stops') {
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 12, Math.PI, 0, false);
    ctx.bezierCurveTo(cx + 12, cy + 5, cx, cy + 17, cx, cy + 17);
    ctx.bezierCurveTo(cx, cy + 17, cx - 12, cy + 5, cx - 12, cy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 13, cy - 13, 26, 29, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2B3BBA';
    ctx.beginPath();
    ctx.roundRect(cx - 7, cy - 17, 14, 7, 2.5);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 6.5, cy + 2);
    ctx.lineTo(cx - 1.5, cy + 7);
    ctx.lineTo(cx + 7.5, cy - 3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  wid: number,
  fill: string | CanvasGradient,
  stroke: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Laurel wreath hugging both sides of the avatar ring (gold tier). */
function drawLaurel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke: string) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const theta = Math.PI / 2 + side * (0.42 + t * 1.75);
      const px = cx + Math.cos(theta) * (r + 4);
      const py = cy + Math.sin(theta) * (r + 4);
      const travel = theta + side * (Math.PI / 2);
      const len = 44 - t * 10;
      drawLeaf(ctx, px, py, travel - side * 0.55, len, 11, fill, stroke);
      drawLeaf(ctx, px, py, travel + side * 0.25, len - 8, 9, fill, stroke);
    }
  }
}

/** Swept feathers on both sides (platinum = silver, conqueror = gold). */
function drawWings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  light: string,
  dark: string,
  stroke: string,
  big: boolean,
) {
  const count = big ? 6 : 5;
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const baseY = cy - r * 0.55 + i * (big ? 24 : 26);
      const baseX = cx + side * (r + 6 - i * 3);
      const ang = -1.05 + i * 0.3;
      const angle = side === 1 ? ang : Math.PI - ang;
      const len = (big ? 112 : 92) - i * (big ? 12 : 11);
      const g = ctx.createLinearGradient(baseX, baseY, baseX + Math.cos(angle) * len, baseY + Math.sin(angle) * len);
      g.addColorStop(0, dark);
      g.addColorStop(1, light);
      drawLeaf(ctx, baseX, baseY, angle, len, big ? 17 : 14, g, stroke);
    }
  }
}

function drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string, stroke: string) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.7, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.7, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.35, y - size * 0.1);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Crystal shards radiating from the ring (diamond tier). */
function drawShards(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const angles = [150, 172, 194, 216, 30, 8, -14, -36];
  angles.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const len = 52 - (i % 4) * 6;
    const spread = 0.13;
    const tipX = cx + Math.cos(a) * (r + 8 + len);
    const tipY = cy + Math.sin(a) * (r + 8 + len);
    const g = ctx.createLinearGradient(cx + Math.cos(a) * r, cy + Math.sin(a) * r, tipX, tipY);
    g.addColorStop(0, '#2563EB');
    g.addColorStop(1, '#DBEAFE');
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - spread) * (r + 6), cy + Math.sin(a - spread) * (r + 6));
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(cx + Math.cos(a + spread) * (r + 6), cy + Math.sin(a + spread) * (r + 6));
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

/** Silver spikes at left, right and bottom of the ring. */
function drawSpikes(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (const deg of [0, 180, 90]) {
    const a = (deg * Math.PI) / 180;
    drawGem(ctx, cx + Math.cos(a) * (r + 28), cy + Math.sin(a) * (r + 28), 21, '#F1F5F9', '#475569');
  }
}

/** Decorations that sit behind the avatar ring, one look per rank (brief 5.1). */
function drawRankFrameBehind(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  tier: RankTierKey,
  palette: RankCardPalette,
) {
  ctx.save();
  if (tier === 'gold') {
    drawLaurel(ctx, cx, cy, r + 10, '#FBBF24', '#92400E');
  } else if (tier === 'platinum') {
    drawWings(ctx, cx, cy, r + 8, '#F1F5F9', '#64748B', '#334155', false);
  } else if (tier === 'diamond') {
    drawShards(ctx, cx, cy, r + 8);
  } else if (tier === 'conqueror') {
    drawWings(ctx, cx, cy, r + 8, '#FEF08A', '#D97706', '#92400E', true);
  } else if (tier === 'silver') {
    drawSpikes(ctx, cx, cy, r + 8);
  } else {
    // Bronze: a plain copper ring only; a faint outer band keeps it from looking bare.
    ctx.strokeStyle = palette.ringBot;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Small accents drawn over the ring (gems on the higher ranks). */
function drawRankFrameFront(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, tier: RankTierKey) {
  if (tier === 'platinum') {
    drawGem(ctx, cx - r - 16, cy, 11, '#67E8F9', '#0E7490');
    drawGem(ctx, cx + r + 16, cy, 11, '#67E8F9', '#0E7490');
    drawGem(ctx, cx, cy + r + 16, 13, '#67E8F9', '#0E7490');
  } else if (tier === 'diamond') {
    drawGem(ctx, cx, cy + r + 18, 18, '#93C5FD', '#1E3A8A');
  } else if (tier === 'conqueror') {
    drawGem(ctx, cx - r - 16, cy, 12, '#60A5FA', '#1E3A8A');
    drawGem(ctx, cx + r + 16, cy, 12, '#60A5FA', '#1E3A8A');
    drawGem(ctx, cx, cy + r + 18, 16, '#60A5FA', '#1E3A8A');
  } else if (tier === 'gold') {
    drawGem(ctx, cx, cy + r + 18, 12, '#FDE68A', '#92400E');
  }
}

/**
 * Transparent hole of each rank frame PNG/WebP (public/ranks/frame-<tier>.webp),
 * measured on the 1024x1024 originals from commit 92c6ce9 (no crest): centre and the median radius
 * of the inner edge (platinum gems touch the hole sideways). The frames differ, so the card scales and
 * places each one until its hole sits exactly on the profile picture.
 */
const RANK_FRAME_HOLES: Record<RankTierKey, { cx: number; cy: number; r: number }> = {
  bronze: { cx: 511.5, cy: 515, r: 317 },
  silver: { cx: 511.5, cy: 513, r: 312 },
  gold: { cx: 511, cy: 511.5, r: 300 },
  platinum: { cx: 511.5, cy: 515.5, r: 316 },
  diamond: { cx: 511.5, cy: 515, r: 317 },
  conqueror: { cx: 511.5, cy: 515, r: 317.5 },
};

export function MeritCardView({ state, onUpdateAvatar, onGoToMap }: MeritCardViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sharedMsg, setSharedMsg] = useState('');
  const [pickedTier, setPickedTier] = useState<RankTierKey | null>(null);
  const [collectionTab, setCollectionTab] = useState<CollectionTab>('rank');
  const [uploading, setUploading] = useState(false);

  const missionCompletedTotal =
    state.stats.totalDailyMissions > 0
      ? state.stats.dailyMissionsCompleted
      : state.stats.missionsCompleted;
  const missionTargetTotal =
    state.stats.totalDailyMissions > 0
      ? state.stats.totalDailyMissions
      : state.stats.totalMissions;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Layout follows Ni's brief 5.2: floating-island map on top, rank frame around the
    // avatar (brief 5.1), rank ribbon under the avatar, then a cream passport panel.
    const w = 900;
    const h = 1212;
    canvas.width = w;
    canvas.height = h;

    const tierKey = state.rank.tierKey;
    const palette = RANK_CARD_PALETTES[tierKey] ?? RANK_CARD_PALETTES.bronze;

    // ภาพเกมชุดเดียวกับในแอป (ดาวบุญ / หินพวงมาลัย / ตรายาง) แทนไอคอนแบนที่วาดด้วยโค้ด
    const gameIcons: Partial<Record<'merit' | 'stops' | 'missions', HTMLImageElement>> = {};
    // น้องหมี V-PEACE ชุดแรงค์ปัจจุบัน (บรีฟข้อ 15.1) ยืนบนเกาะซ้ายของรูปโปรไฟล์ ติดไปกับภาพที่แชร์ด้วย
    let bearImg: HTMLImageElement | null = null;
    function drawGameIcon(kind: 'merit' | 'stops' | 'missions', icx: number, icy: number, box: number): boolean {
      const img = gameIcons[kind];
      if (!ctx || !img) return false;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = box / Math.max(iw, ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.save();
      ctx.shadowColor = 'rgba(120, 72, 20, 0.28)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(img, icx - dw / 2, icy - dh / 2, dw, dh);
      ctx.restore();
      return true;
    }

    function drawCard(
      mapImg: HTMLImageElement | null,
      photoImg: HTMLImageElement | null,
      emblemImg: HTMLImageElement | null,
      frameImg: HTMLImageElement | null,
      rankImg: HTMLImageElement | null,
    ) {
      if (!ctx) return;
      const mapH = 541;

      // Sky backdrop for the whole canvas (shows in the gutters beside the panel)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#38BDF8');
      sky.addColorStop(0.45, '#BAE6FD');
      sky.addColorStop(1, '#E0F2FE');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Floating-island route map (V2 artwork, 1800x1080)
      if (mapImg) {
        ctx.drawImage(mapImg, 0, 0, w, mapH);
        const fade = ctx.createLinearGradient(0, mapH - 70, 0, mapH);
        fade.addColorStop(0, 'rgba(186, 230, 253, 0)');
        fade.addColorStop(1, 'rgba(186, 230, 253, 1)');
        ctx.fillStyle = fade;
        ctx.fillRect(0, mapH - 70, w, 70);
      }

      const cx = w / 2;
      const avatarCy = tierKey === 'gold' ? 434 : 442; // กรอบ Gold มีลอเรลยื่นลงล่างมากกว่า ยกขึ้นให้ช่องบนล่างเท่ากัน
      const avatarR = 107;

      // Soft aura behind the rank frame
      const aura = ctx.createRadialGradient(cx, avatarCy, avatarR, cx, avatarCy, 262);
      aura.addColorStop(0, 'rgba(236, 248, 255, 0.9)');
      aura.addColorStop(0.55, 'rgba(224, 242, 254, 0.6)');
      aura.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, avatarCy, 262, 0, Math.PI * 2);
      ctx.fill();
      const tint = ctx.createRadialGradient(cx, avatarCy, avatarR, cx, avatarCy, 210);
      tint.addColorStop(0, palette.halo);
      tint.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(cx, avatarCy, 210, 0, Math.PI * 2);
      ctx.fill();

      // Top passport pill
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#FFF8E7';
      ctx.beginPath();
      ctx.roundRect(cx - 300, 22, 600, 64, 32);
      ctx.fill();
      ctx.strokeStyle = '#E8C27A';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1E2A6E';
      ctx.font = '800 26px "Kanit", "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DHAMMAYATRA MERIT PASSPORT', cx, 44, 560);
      // ชื่อไทยบรรทัดเล็ก ให้ผู้สูงอายุอ่านออกว่าการ์ดนี้คืออะไร
      ctx.fillStyle = '#8A5A1F';
      ctx.font = '700 20px "Kanit", "Noto Sans Thai", sans-serif';
      ctx.fillText('พาสปอร์ตบุญธรรมยาตรา', cx, 70, 560);

      // RBK seal (top-right)
      const sealX = 836;
      const sealY = 54;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(sealX, sealY, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E42422';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
      if (emblemImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sealX, sealY, 31, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(emblemImg, sealX - 31, sealY - 31, 62, 62);
        ctx.restore();
      } else {
        ctx.fillStyle = '#2B3BBA';
        ctx.font = '800 18px "Kanit", sans-serif';
        ctx.fillText('RBK', sealX, sealY + 1);
      }

      // === Cream passport panel with a rank-coloured double border ===
      const panelX = 34;
      const panelY = 538;
      const panelW = w - 68;
      const panelH = h - panelY - 26;
      ctx.save();
      ctx.shadowColor = 'rgba(30, 58, 138, 0.20)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 12;
      const border = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
      border.addColorStop(0, palette.frameTop);
      border.addColorStop(1, palette.frameBot);
      ctx.fillStyle = border;
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, panelW, panelH, 46);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#FFF9EC';
      ctx.beginPath();
      ctx.roundRect(panelX + 12, panelY + 12, panelW - 24, panelH - 24, 36);
      ctx.fill();
      ctx.strokeStyle = palette.frameBot;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(panelX + 22, panelY + 22, panelW - 44, panelH - 44, 30);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // === Rank frame around the avatar (brief 5.1) ===
      // With the artwork loaded, the frame image is drawn over the photo; until then
      // (or if it fails to load) the code-drawn frame stands in.
      if (!frameImg) {
        drawRankFrameBehind(ctx, cx, avatarCy, avatarR, tierKey, palette);
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 8;
        const ringGrad = ctx.createLinearGradient(cx - avatarR, avatarCy - avatarR, cx + avatarR, avatarCy + avatarR);
        ringGrad.addColorStop(0, palette.ringTop);
        ringGrad.addColorStop(1, palette.ringBot);
        ctx.fillStyle = ringGrad;
        ctx.beginPath();
        ctx.arc(cx, avatarCy, avatarR + 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = palette.shieldDark;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, avatarCy, avatarR + 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, avatarCy, avatarR + 2, 0, Math.PI * 2);
      ctx.fill();

      // The photo reaches a little past the hole so no gap shows under the frame edge.
      const photoR = frameImg ? avatarR + 4 : avatarR - 3;
      if (photoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, avatarCy, photoR, 0, Math.PI * 2);
        ctx.clip();
        // Member photos are portrait headshots: crop a square from near the top
        // (like CSS object-top) so the head is never cut off by a centre crop.
        const iw = photoImg.naturalWidth || photoImg.width;
        const ih = photoImg.naturalHeight || photoImg.height;
        const side = Math.min(iw, ih);
        const sx = (iw - side) / 2;
        const sy = ih > iw ? (ih - side) * 0.12 : 0;
        ctx.drawImage(photoImg, sx, sy, side, side, cx - photoR, avatarCy - photoR, photoR * 2, photoR * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(cx, avatarCy, photoR, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '76px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.volunteer.avatarEmoji, cx, avatarCy + 4);
      }

      if (frameImg) {
        const hole = RANK_FRAME_HOLES[tierKey] ?? RANK_FRAME_HOLES.bronze;
        const unit = frameImg.naturalWidth / 1024;
        const s = avatarR / (hole.r * unit);
        const size = frameImg.naturalWidth * s;
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(frameImg, cx - hole.cx * unit * s, avatarCy - hole.cy * unit * s, size, size);
        ctx.restore();
        // ตราเกียรติยศลอยแยกเหนือกรอบ (กรอบชุดใหม่ 92c6ce9 ไม่มีตราติดมา) มีแสงเรืองด้านหลัง
        if (rankImg) {
          const ew = 190;
          const eh = ew * ((rankImg.naturalHeight || 1) / (rankImg.naturalWidth || 1));
          // ขอบล่างที่มองเห็นของตราทุกระดับอยู่ที่ y 282 ช่องว่างเหนือกรอบจึงเท่ากันทุกระดับ
          const BADGE_VISIBLE_BOTTOM: Record<string, number> = { bronze: 0.977, silver: 0.977, gold: 0.898, platinum: 0.836, diamond: 0.973, conqueror: 0.883 };
          const ey = 282 - eh * (BADGE_VISIBLE_BOTTOM[tierKey] ?? 0.977);
          const glowCy = ey + eh / 2;
          const glow = ctx.createRadialGradient(cx, glowCy, 10, cx, glowCy, ew * 0.85);
          glow.addColorStop(0, 'rgba(255, 251, 230, 0.95)');
          glow.addColorStop(0.45, 'rgba(253, 224, 71, 0.35)');
          glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, glowCy, ew * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.shadowColor = 'rgba(15, 23, 42, 0.3)';
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 6;
          ctx.drawImage(rankImg, cx - ew / 2, ey, ew, eh);
          ctx.restore();
        }
      } else {
        drawRankFrameFront(ctx, cx, avatarCy, avatarR, tierKey);
        drawRankShieldCrest(ctx, cx, avatarCy - avatarR - 40, palette, 1.2);
      }

      // น้องหมีชุดแรงค์: ภาพ 512x512 เท้าอยู่ชิดขอบล่าง วางให้ยืนบนขอบบนของแผงครีม (panelY 538) หันหน้าเข้าหารูปโปรไฟล์
      if (bearImg) {
        const bs = 290;
        const bx = 4;
        const footY = 558;
        // แสงนวลหลังตัว แยกน้องหมีออกจากเกาะและเจดีย์ในภาพแผนที่
        const halo = ctx.createRadialGradient(bx + bs * 0.5, footY - bs * 0.48, 10, bx + bs * 0.5, footY - bs * 0.48, bs * 0.5);
        halo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        halo.addColorStop(0.6, 'rgba(255, 255, 255, 0.45)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx + bs * 0.5, footY - bs * 0.48, bs * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.beginPath();
        ctx.ellipse(bx + bs * 0.5, footY - 4, bs * 0.26, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 4;
        ctx.drawImage(bearImg, bx, footY - bs, bs, bs);
        ctx.restore();
      }

      // Rank ribbon under the avatar
      drawCurvedRibbon(ctx, cx, 640, `${state.rank.titleEn.toUpperCase()} · ${state.rank.title}`, palette, 540);

      // === Identity ===
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center';
      const displayName = state.volunteer.displayName;
      const nameFontSize = displayName.length > 26 ? 36 : displayName.length > 20 ? 40 : 46;
      ctx.fillStyle = '#3B2414';
      ctx.font = `800 ${nameFontSize}px "Kanit", "Noto Sans Thai", sans-serif`;
      ctx.fillText(displayName, cx, 732, panelW - 90);
      ctx.fillStyle = '#0F766E';
      ctx.font = '700 26px "Kanit", "Noto Sans Thai", sans-serif';
      const subLabel = state.volunteer.memberCode
        ? `${state.volunteer.teamName} · #${state.volunteer.memberCode}`
        : `${state.volunteer.teamName} · RBK VOLUNTEER`;
      ctx.fillText(subLabel, cx, 776, panelW - 90);

      // === ตัวเลขเด่น: ดวงบุญสะสม (ref Subway Surfers profile card "HIGH SCORE") ===
      const heroW = 470;
      const heroH = 128;
      const heroX = cx - heroW / 2;
      const heroY = 818;
      ctx.fillStyle = '#E8B04B';
      ctx.beginPath();
      ctx.roundRect(heroX, heroY + 7, heroW, heroH, 30);
      ctx.fill();
      const heroGrad = ctx.createLinearGradient(0, heroY, 0, heroY + heroH);
      heroGrad.addColorStop(0, '#FFF6D8');
      heroGrad.addColorStop(1, '#FDE7A6');
      ctx.fillStyle = heroGrad;
      ctx.beginPath();
      ctx.roundRect(heroX, heroY, heroW, heroH, 30);
      ctx.fill();
      ctx.strokeStyle = '#E8C27A';
      ctx.lineWidth = 3;
      ctx.stroke();
      // ป้ายหัวเล็กสีกรมท่าบนกรอบ
      const tagW = 200;
      const tagH = 38;
      ctx.fillStyle = '#1E2A6E';
      ctx.beginPath();
      ctx.roundRect(cx - tagW / 2, heroY - tagH / 2, tagW, tagH, 12);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 22px "Kanit", "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ดวงบุญสะสม', cx, heroY + 1, tagW - 20);
      // ดาว + ตัวเลขใหญ่ จัดกลางเป็นกลุ่มเดียว
      const meritText = state.rank.points.toLocaleString();
      ctx.font = '800 76px "Kanit", "Plus Jakarta Sans", sans-serif';
      const numW = Math.min(ctx.measureText(meritText).width, heroW - 150);
      const starR = 36;
      const groupW = starR * 2 + 14 + numW;
      const groupX = cx - groupW / 2;
      const rowY = heroY + heroH / 2 + 10;
      if (!drawGameIcon('merit', groupX + starR, rowY - 4, starR * 2)) {
        drawStarShape(ctx, groupX + starR, rowY - 4, 30, 14.4, '#F59E0B', '#B45309');
      }
      ctx.fillStyle = '#7C2D12';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(meritText, groupX + starR * 2 + 14, rowY, heroW - 150);
      ctx.textBaseline = 'alphabetic';

      // === แผ่นป้ายรอง 2 แผ่น: ตัวหลังเล็กและจางกว่า ===
      const plates: Array<{ kind: 'stops' | 'missions'; label: string; done: number; total: number }> = [
        { kind: 'stops', label: 'จุดเส้นทาง', done: state.stats.daysCheckedIn, total: state.stats.totalStops },
        { kind: 'missions', label: 'ภารกิจรายวัน', done: missionCompletedTotal, total: missionTargetTotal },
      ];
      const plateW = 372;
      const plateH = 108;
      const plateGap = 24;
      const plateY = 990;
      const plateStartX = cx - (plateW * 2 + plateGap) / 2;
      plates.forEach((pl, idx) => {
        const px = plateStartX + idx * (plateW + plateGap);
        ctx.fillStyle = '#F2D9A6';
        ctx.beginPath();
        ctx.roundRect(px, plateY + 6, plateW, plateH, 24);
        ctx.fill();
        ctx.fillStyle = '#FFF4DC';
        ctx.beginPath();
        ctx.roundRect(px, plateY, plateW, plateH, 24);
        ctx.fill();
        ctx.strokeStyle = '#E8C27A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // วัดกลุ่ม ไอคอน + ชื่อ + ตัวเลข แล้ววางทั้งกลุ่มไว้กลางแผ่น (เข้าแนวกลางเดียวกับหัวการ์ด)
        const iconBox = 84;
        const iconGap = 12;
        const doneText = pl.done.toLocaleString();
        const totalText = `/${pl.total.toLocaleString()}`;
        const labelFont = '700 22px "Noto Sans Thai", sans-serif';
        const doneFont = '800 46px "Kanit", "Plus Jakarta Sans", sans-serif';
        const totalFont = '700 28px "Kanit", "Plus Jakarta Sans", sans-serif';
        ctx.font = labelFont;
        const labelW = ctx.measureText(pl.label).width;
        ctx.font = doneFont;
        const doneW = ctx.measureText(doneText).width;
        ctx.font = totalFont;
        const totalW = ctx.measureText(totalText).width;
        const maxTextW = plateW - 32 - iconBox - iconGap;
        const textW = Math.min(maxTextW, Math.max(labelW, doneW + 4 + totalW));
        const groupX = px + (plateW - (iconBox + iconGap + textW)) / 2;
        const iconCx = groupX + iconBox / 2;
        if (!drawGameIcon(pl.kind, iconCx, plateY + plateH / 2, iconBox)) {
          drawStatBadgeIcon(ctx, iconCx, plateY + plateH / 2, pl.kind);
        }
        const textX = groupX + iconBox + iconGap;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#6B4F2A';
        ctx.font = labelFont;
        ctx.fillText(pl.label, textX, plateY + 40, maxTextW);
        // ยังเป็น 0 ใช้สีอ่อน ไม่ให้ดูเหมือนถูกตัดคะแนน เริ่มมีแล้วค่อยเป็นสีเข้ม
        ctx.fillStyle = pl.done > 0 ? '#1E2A6E' : '#A7AFCB';
        ctx.font = doneFont;
        ctx.fillText(doneText, textX, plateY + 90);
        ctx.fillStyle = '#8A93B5';
        ctx.font = totalFont;
        ctx.fillText(totalText, textX + doneW + 4, plateY + 90);
      });

      // คำอนุโมทนาปิดท้ายการ์ด
      ctx.fillStyle = '#8B6B3E';
      ctx.font = '700 24px "Kanit", "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('“ขออนุโมทนาบุญในความเสียสละและรอยยิ้มแห่งความดี”', cx, 1150, panelW - 90);
    }

    let mapImg: HTMLImageElement | null = null;
    let photoImg: HTMLImageElement | null = null;
    let emblemImg: HTMLImageElement | null = null;
    let frameImg: HTMLImageElement | null = null;
    let rankImg: HTMLImageElement | null = null;
    let cancelled = false;

    const redraw = () => {
      if (!cancelled) {
        drawCard(mapImg, photoImg, emblemImg, frameImg, rankImg);
      }
    };
    redraw();

    const mImg = new Image();
    mImg.onload = () => {
      mapImg = mImg;
      redraw();
    };
    mImg.src = '/assets/merit-passport-map.jpg';

    const eImg = new Image();
    eImg.onload = () => {
      emblemImg = eImg;
      redraw();
    };
    eImg.src = '/assets/rbk-emblem.jpg';

    const fImg = new Image();
    fImg.onload = () => {
      frameImg = fImg;
      redraw();
    };
    fImg.src = `/ranks/frame-${tierKey}.webp`;

    const rImg = new Image();
    rImg.onload = () => {
      rankImg = rImg;
      redraw();
    };
    rImg.src = RANK_SHOWCASE_SRC[tierKey];

    const bImg = new Image();
    bImg.onload = () => {
      bearImg = bImg;
      redraw();
    };
    bImg.src = RANK_BEAR_SRC[tierKey];

    const iconSrcs = {
      merit: '/assets/game/merit-star.webp',
      stops: '/assets/game/route-stone-marigold-done.webp',
      missions: '/assets/passport-stamp-tool.webp',
    } as const;
    (Object.keys(iconSrcs) as Array<keyof typeof iconSrcs>).forEach((kind) => {
      const img = new Image();
      img.onload = () => {
        gameIcons[kind] = img;
        redraw();
      };
      img.src = iconSrcs[kind];
    });

    const avatarSrc = resolveAvatarBadgeSrc(state.volunteer.avatarUrl, state.volunteer.avatarEmoji);
    if (avatarSrc) {
      const pImg = new Image();
      pImg.onload = () => {
        photoImg = pImg;
        redraw();
      };
      pImg.src = avatarSrc;
    }

    // Kanit may still be loading on first paint; redraw once fonts are ready.
    void document.fonts?.ready.then(redraw);

    return () => {
      cancelled = true;
    };
  }, [state, missionCompletedTotal, missionTargetTotal]);

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setSharedMsg('');
    try {
      const compressed = await compressImageFile(file, 360, 0.8);
      await onUpdateAvatar(compressed);
      setSharedMsg('อัปเดตรูปโปรไฟล์ส่วนตัวบนการ์ดเรียบร้อยแล้วครับ!');
    } catch (err) {
      setSharedMsg(err instanceof Error ? err.message : 'เปลี่ยนรูปโปรไฟล์ไม่สำเร็จ');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `merit-card-${state.volunteer.displayName}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setSharedMsg('บันทึกรูปการ์ดความปลื้มลงเครื่องเรียบร้อย พร้อมส่งเข้ากลุ่ม LINE ได้เลยครับ!');
  }

  async function handleShare() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const text = `⭐ ${state.volunteer.displayName} (${state.rank.titleEn} · ${state.rank.title}) สะสม ${state.rank.points} ดวงบุญ เช็กอิน ${state.stats.daysCheckedIn}/${state.stats.totalStops} วัน และพิชิต ${missionCompletedTotal}/${missionTargetTotal} ภารกิจธรรมยาตราแล้ว! อนุโมทนาบุญร่วมกันนะครับ`;

    try {
      if (navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob && navigator.canShare) {
          const file = new File([blob], 'merit-card.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title: 'การ์ดความปลื้ม ธรรมยาตรา RBK VOLUNTEER', text, files: [file] });
            return;
          }
        }
        await navigator.share({ title: 'การ์ดความปลื้ม ธรรมยาตรา RBK VOLUNTEER', text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setSharedMsg('คัดลอกข้อความอนุโมทนาบุญแล้ว นำไปวางในกลุ่ม LINE พร้อมแนบรูปการ์ดได้เลยครับ!');
    } catch {
      handleDownload();
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-center space-y-3.5">
        {/* หัวข้อเหลือไว้ให้โปรแกรมอ่านหน้าจอ ปุ่มเปลี่ยนรูปย้ายไปเป็นปุ่มกล้องที่มุมรูปบนการ์ด */}
        <h2 className="sr-only">การ์ดความปลื้มประจำตัว</h2>

        {/* Interactive 3D Foil Merit Passport Canvas (Pokémon TCG Pocket + AFK Journey Gold Sparkles) */}
        {(() => {
          const tier = state.rank.tierKey;
          const isRadiantTier = tier === 'diamond' || tier === 'conqueror';
          const isHighTier = tier === 'gold' || tier === 'platinum' || isRadiantTier;
          const sparkles = isRadiantTier
            ? [
                { left: '10%', top: '14%', size: 8, delay: '0s' },
                { left: '88%', top: '18%', size: 9, delay: '0.6s' },
                { left: '16%', top: '48%', size: 6, delay: '1.1s' },
                { left: '84%', top: '52%', size: 7, delay: '1.7s' },
                { left: '26%', top: '80%', size: 8, delay: '0.9s' },
                { left: '76%', top: '76%', size: 6, delay: '2.1s' },
                { left: '52%', top: '10%', size: 7, delay: '1.4s' },
              ]
            : isHighTier
              ? [
                  { left: '12%', top: '16%', size: 7, delay: '0s' },
                  { left: '86%', top: '20%', size: 8, delay: '0.8s' },
                  { left: '18%', top: '76%', size: 6, delay: '1.5s' },
                  { left: '82%', top: '72%', size: 7, delay: '2.0s' },
                ]
              : [];

          return (
            <div className="space-y-1.5">
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
                  e.currentTarget.style.setProperty('--tilt-x', `${(-ny * 6).toFixed(2)}deg`);
                  e.currentTarget.style.setProperty('--tilt-y', `${(nx * 6).toFixed(2)}deg`);
                  const sheen = e.currentTarget.querySelector<HTMLElement>('[data-foil-sheen]');
                  if (sheen) {
                    sheen.classList.remove('animate-foil-sweep');
                    void sheen.offsetWidth;
                    sheen.classList.add('animate-foil-sweep');
                  }
                  window.setTimeout(() => {
                    e.currentTarget.style.setProperty('--tilt-x', '0deg');
                    e.currentTarget.style.setProperty('--tilt-y', '0deg');
                  }, 650);
                }}
                onPointerMove={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
                  e.currentTarget.style.setProperty('--tilt-x', `${(-ny * 5).toFixed(2)}deg`);
                  e.currentTarget.style.setProperty('--tilt-y', `${(nx * 5).toFixed(2)}deg`);
                }}
                onPointerLeave={(e) => {
                  e.currentTarget.style.setProperty('--tilt-x', '0deg');
                  e.currentTarget.style.setProperty('--tilt-y', '0deg');
                }}
                style={{
                  transform:
                    'perspective(900px) rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))',
                  transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className={`relative rounded-3xl overflow-hidden bg-[#F3F7FC] cursor-pointer select-none ${
                  isRadiantTier
                    ? 'shadow-[0_10px_28px_rgba(245,158,11,0.30)] ring-2 ring-[#FDE047]/80'
                    : isHighTier
                      ? 'shadow-[0_8px_22px_rgba(245,158,11,0.22)] ring-1 ring-[#FDE68A]/80'
                      : 'shadow-sm'
                }`}
              >
                <canvas ref={canvasRef} className="w-full h-auto block" />

                {/* ปุ่มกล้องที่มุมขวาล่างของรูปโปรไฟล์บนการ์ด (รูปอยู่ที่ x 450, y 442 รัศมี 107 จาก 900×1212) */}
                <label
                  onClick={(e) => e.stopPropagation()}
                  aria-label={uploading ? 'กำลังอัปโหลดรูป' : 'เปลี่ยนรูปโปรไฟล์'}
                  className="absolute z-10 left-[calc(50%+19px)] top-[calc(40.8%-22px)] w-10 h-10 before:absolute before:-inset-0.5 before:content-[''] rounded-full bg-white border-2 border-ink shadow-[0_3px_0_var(--rbk-ink)] text-rbk-navy flex items-center justify-center cursor-pointer active:translate-y-0.5 active:shadow-none focus-within:ring-4 focus-within:ring-rbk-sky/50"
                >
                  {uploading ? (
                    <span className="w-4 h-4 rounded-full border-2 border-rbk-navy border-t-transparent animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="w-5 h-5" aria-hidden="true" />
                  )}
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} className="sr-only" />
                </label>

                {/* Ambient Foil Sheen for High Tiers */}
                {isHighTier && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                  >
                    <div
                      className="absolute inset-y-0 -left-1/2 w-1/2 animate-foil-ambient"
                      style={{
                        background:
                          'linear-gradient(105deg, transparent 0%, rgba(255,251,235,0.08) 28%, rgba(254,240,138,0.36) 50%, rgba(255,255,255,0.12) 72%, transparent 100%)',
                      }}
                    />
                  </div>
                )}

                {/* Tap-to-Glint Foil Sweep (all tiers) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <div
                    data-foil-sheen
                    className="absolute inset-y-0 -left-1/2 w-1/2 opacity-0"
                    style={{
                      background:
                        'linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.18) 30%, rgba(254,240,138,0.52) 50%, rgba(255,255,255,0.18) 70%, transparent 100%)',
                    }}
                  />
                </div>

                {/* Painterly Gold Sparkles (gold / platinum / diamond / conqueror) */}
                {sparkles.length > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                  >
                    {sparkles.map((sp, i) => (
                      <span
                        key={i}
                        className="absolute rounded-full bg-gradient-to-br from-[#FFFBEB] via-[#FDE047] to-[#F59E0B] shadow-[0_0_8px_rgba(253,224,71,0.9)] animate-sparkle-float"
                        style={{
                          left: sp.left,
                          top: sp.top,
                          width: `${sp.size}px`,
                          height: `${sp.size}px`,
                          animationDelay: sp.delay,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* เป้าหมายรวมของทีม (ย้ายออกจากการ์ดแชร์ เพราะเป็นข้อมูลของทั้งทีม ไม่ใช่ของคนที่แชร์) */}
        {(() => {
          const coopPct = Math.max(0, Math.min(100, Math.round(state.coop.progressPct || 0)));
          return (
            <section className="rounded-2xl bg-rbk-jade-soft border border-emerald-200 px-3 py-2.5 text-left" aria-labelledby="coop-goal-title">
              <div className="flex items-center justify-between gap-2">
                <h3 id="coop-goal-title" className="font-display text-[13px] font-extrabold text-rbk-jade-ink">
                  เป้าหมายรวมของทีม
                </h3>
                <span className="shrink-0 rounded-full bg-white border border-emerald-300 px-2 py-px text-[11px] font-num font-extrabold text-rbk-jade-ink">
                  {coopPct}%
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-bold text-ink-soft leading-snug">พลังดวงบุญสั่งสมรวมทีมน้อมบูชาธรรมพระผู้ปราบมาร</p>
              <div
                className="relative mt-1.5 h-[18px] rounded-full bg-white border-2 border-emerald-500 overflow-hidden"
                role="progressbar"
                aria-label="ความคืบหน้าเป้าหมายรวมของทีม"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={coopPct}
              >
                <div
                  className="relative h-full rounded-full bg-gradient-to-r from-rbk-jade to-[#059669] transition-all duration-500 overflow-hidden"
                  style={{ width: `${coopPct}%` }}
                >
                  <div aria-hidden="true" className="absolute inset-0 rbk-bar-animated-stripes" />
                </div>
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-num font-extrabold text-ink [text-shadow:0_1px_0_#fff]">
                  {state.coop.totalMerit.toLocaleString()} / {state.coop.targetMerit.toLocaleString()} ดวงบุญ
                </span>
              </div>
            </section>
          );
        })()}

        {/* 3x2 Collectible 6-Tier Rank Grid (Crossy Road Collection Style) */}
        {(() => {
          const currentIdx = RANK_TIERS.findIndex((t) => t.key === state.rank.tierKey);
          const unlockedRanksCount = Math.max(1, currentIdx + 1);
          const nextTier = currentIdx >= 0 && currentIdx < RANK_TIERS.length - 1 ? RANK_TIERS[currentIdx + 1] : null;
          const pointsToNext = state.rank.nextAt !== null ? Math.max(0, state.rank.nextAt - state.rank.points) : 0;
          const tierProgressPct = Math.max(0, Math.min(100, Math.round(state.rank.progressPct || 0)));
          const currentTier = RANK_TIERS[Math.max(0, currentIdx)];
          const stampedDays = state.routeStops.filter((s) => s.status === 'completed').length;
          const collectionTabs: { key: CollectionTab; label: string; count: string }[] = [
            { key: 'rank', label: 'ตรา', count: `${unlockedRanksCount}/6` },
            { key: 'stamps', label: 'ตราประทับ', count: `${stampedDays}/${state.routeStops.length}` },
            { key: 'bears', label: 'ชุดหมี', count: `${unlockedRanksCount}/6` },
          ];

          return (
            <section className="pt-1 text-left space-y-2.5" aria-labelledby="collection-hub-title">
              <h3 id="collection-hub-title" className="sr-only">ของสะสม</h3>
              {/* ตราปัจจุบัน + หลอดความคืบหน้าหนา ตัวเลขอยู่ในหลอด (ref Subway Surfers achievements) */}
              <div className="flex items-center gap-3 rounded-2xl bg-rbk-sky-soft border border-sky-200 px-3 py-2.5">
                <div className="relative w-[68px] h-[68px] shrink-0">
                  <span aria-hidden="true" className="absolute inset-1 rounded-full bg-rbk-gold/45 blur-lg animate-calm-pulse" />
                  <img
                    src={RANK_SHOWCASE_SRC[currentTier.key]}
                    alt={`ตรา ${currentTier.label}`}
                    width={68}
                    height={68}
                    draggable={false}
                    className="relative w-full h-full object-contain select-none drop-shadow-[0_4px_4px_rgba(23,32,51,0.25)]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-ink-soft leading-none">ระดับปัจจุบัน</p>
                  <p className="font-display text-base font-extrabold text-ink leading-tight">{currentTier.label}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div
                      className="relative flex-1 h-[18px] rounded-full bg-white border-2 border-rbk-navy overflow-hidden"
                      role="progressbar"
                      aria-label={nextTier ? `ความคืบหน้าสู่ระดับ ${nextTier.label}` : 'ระดับสูงสุดแล้ว'}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={nextTier ? tierProgressPct : 100}
                    >
                      <div
                        className="relative h-full rounded-full bg-gradient-to-r from-rbk-gold to-[#F59E0B] transition-all duration-500 overflow-hidden"
                        style={{ width: `${nextTier ? tierProgressPct : 100}%` }}
                      >
                        <div aria-hidden="true" className="absolute inset-0 rbk-bar-animated-stripes" />
                      </div>
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-num font-extrabold text-ink [text-shadow:0_1px_0_#fff]">
                        {nextTier
                          ? `${state.rank.points.toLocaleString()} / ${nextTier.min.toLocaleString()}`
                          : 'สูงสุด'}
                      </span>
                    </div>
                    {nextTier && (
                      <img
                        src={RANK_SHOWCASE_SRC[nextTier.key]}
                        alt=""
                        aria-hidden="true"
                        width={28}
                        height={28}
                        draggable={false}
                        className="w-7 h-7 shrink-0 object-contain select-none grayscale opacity-45"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] font-bold text-ink-soft leading-snug">
                    {nextTier
                      ? `อีก ${pointsToNext.toLocaleString()} ดวงบุญ ถึงระดับ ${nextTier.label}`
                      : 'พิชิตระดับสูงสุด Conqueror แล้ว'}
                  </p>
                </div>
              </div>

              {/* ของสะสมรวมที่เดียว แบ่งเป็นแถบ (ข้อ 9 จากการเล่นทดสอบ): แต่ละแถบบอกว่าได้มาจากอะไร */}
              <div
                role="tablist"
                aria-label="ของสะสม"
                className="grid grid-cols-3 gap-1 rounded-2xl bg-white border-2 border-rbk-navy p-1 shadow-[0_3px_0_rgba(23,32,51,0.28)]"
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
                  e.preventDefault();
                  const at = collectionTabs.findIndex((t) => t.key === collectionTab);
                  const next =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? collectionTabs.length - 1
                        : (at + (e.key === 'ArrowRight' ? 1 : -1) + collectionTabs.length) % collectionTabs.length;
                  setCollectionTab(collectionTabs[next].key);
                  document.getElementById(`collection-tab-${collectionTabs[next].key}`)?.focus();
                }}
              >
                {collectionTabs.map((t) => {
                  const on = t.key === collectionTab;
                  return (
                    <button
                      key={t.key}
                      id={`collection-tab-${t.key}`}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      aria-controls={`collection-panel-${t.key}`}
                      tabIndex={on ? 0 : -1}
                      onClick={() => setCollectionTab(t.key)}
                      className={`min-h-[48px] rounded-xl px-1 py-1 flex flex-col items-center justify-center leading-tight transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/50 active:scale-[0.97] ${
                        on ? 'bg-rbk-navy text-white shadow-[0_2px_0_rgba(23,32,51,0.35)]' : 'text-ink hover:bg-rbk-sky-soft'
                      }`}
                    >
                      <span className="font-display text-[14px] font-extrabold whitespace-nowrap">{t.label}</span>
                      <span className={`text-[11px] font-num font-bold ${on ? 'text-rbk-gold' : 'text-ink-soft'}`}>{t.count}</span>
                    </button>
                  );
                })}
              </div>

              {collectionTab === 'rank' && (
                <div
                  id="collection-panel-rank"
                  role="tabpanel"
                  aria-labelledby="collection-tab-rank"
                  className="space-y-2.5 animate-tab-enter"
                >
                  <p className="text-xs font-semibold text-ink-soft">ได้จากดวงบุญสะสม ขึ้นระดับใหม่ได้ตราใหม่</p>
                  {/* แถบหัวสะสม (ref Brawl Stars profile: "12 / 109 Collected") */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-rbk-navy px-3 py-2 shadow-[0_3px_0_rgba(23,32,51,0.28)]">
                    <h3 id="rank-collection-title" className="font-display text-[13px] font-extrabold text-white">
                      คอลเลกชันตราเกียรติยศ
                    </h3>
                    <span className="shrink-0 rounded-full bg-rbk-gold border border-ink/20 px-2.5 py-0.5 text-[11px] font-num font-extrabold text-ink">
                      สะสม {unlockedRanksCount}/6
                    </span>
                  </div>

                  {/* ตู้โชว์ตรา 2 ชั้น (ภาพ Gemini บรีฟข้อ 9.1): ตราวางบนแท่นตามพิกัดในภาพ 1200x900
                      แท่นกลางที่ x = 16.6% / 50% / 83.3%, ผิวแท่นแถวบน y ≈ 42%, แถวล่าง y ≈ 89%, หน้าไม้ชั้นใช้วางชื่อระดับ */}
                  <div className="@container relative w-full aspect-[4/3] rounded-2xl overflow-hidden shadow-[0_3px_0_rgba(184,134,46,0.35)]">
                    <img
                      src="/assets/game/rank-showcase.webp"
                      alt=""
                      aria-hidden="true"
                      width={900}
                      height={675}
                      loading="lazy"
                      draggable={false}
                      className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
                    />
                    <ul className="absolute inset-0">
                      {RANK_TIERS.map((tier, idx) => {
                        const col = idx % 3;
                        const row = Math.floor(idx / 3);
                        const isActive = idx === currentIdx;
                        const isUnlocked = idx <= currentIdx;
                        const isPicked = pickedTier === tier.key;
                        return (
                          <li
                            key={tier.key}
                            className="absolute w-[30%] -translate-x-1/2"
                            style={{
                              left: `${[16.63, 50, 83.33][col]}%`,
                              top: row === 0 ? '15%' : '61.4%',
                              height: row === 0 ? '35.4%' : '35.8%',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setPickedTier(isPicked ? null : tier.key)}
                              aria-pressed={isPicked}
                              aria-current={isActive ? 'true' : undefined}
                              aria-label={`ตรา ${tier.label} · ${isActive ? 'ระดับปัจจุบัน' : isUnlocked ? 'ได้แล้ว' : `รอปลดล็อก ${tier.minPts} ดวงบุญ`}`}
                              className={`group relative block w-full h-full rounded-xl transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rbk-navy ${
                                isPicked ? 'bg-white/35 ring-2 ring-rbk-gold' : 'hover:bg-white/20'
                              }`}
                            >
                              {/* ตรา: ฐานตราแตะผิวแท่น */}
                              <span className="absolute left-1/2 -translate-x-1/2 bottom-[23.5%] w-[58%] aspect-square">
                                {isActive && (
                                  <span aria-hidden="true" className="absolute -inset-1 rounded-full bg-rbk-gold/55 blur-md animate-calm-pulse" />
                                )}
                                <img
                                  src={RANK_SHOWCASE_SRC[tier.key]}
                                  alt=""
                                  width={56}
                                  height={56}
                                  loading="lazy"
                                  draggable={false}
                                  className={`relative w-full h-full object-contain object-bottom select-none transition-transform duration-150 group-hover:-translate-y-0.5 ${
                                    isUnlocked ? 'drop-shadow-[0_3px_3px_rgba(23,32,51,0.25)]' : 'brightness-0 opacity-20'
                                  }`}
                                />
                                {!isUnlocked && (
                                  <span className="absolute inset-x-0 bottom-[18%] flex justify-center">
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-white border border-line px-1.5 py-px shadow-sm text-[10px] font-num font-bold text-ink-soft whitespace-nowrap">
                                      <Lock className="w-3 h-3" aria-hidden="true" />
                                      {tier.minPts}
                                    </span>
                                  </span>
                                )}
                                {isUnlocked && !isActive && (
                                  <span className="absolute -right-1 bottom-0 flex items-center justify-center w-5 h-5 rounded-full bg-rbk-jade border-2 border-white shadow-sm">
                                    <Check className="w-3 h-3 text-white stroke-[3]" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                              {isActive && (
                                <span className="absolute left-1/2 -translate-x-1/2 top-0 rounded-full bg-rbk-crimson px-1.5 py-px text-[10px] font-bold leading-tight text-white shadow-sm whitespace-nowrap">
                                  ปัจจุบัน
                                </span>
                              )}
                              {/* ชื่อระดับบนหน้าไม้ชั้นวาง */}
                              <span className="absolute inset-x-0 bottom-0 h-[11%] flex items-center justify-center">
                                <span
                                  className={`rounded-full bg-[#FFF8EA]/90 px-1.5 font-extrabold leading-none ${
                                    isActive ? 'text-rbk-crimson' : isUnlocked ? 'text-ink' : 'text-ink-soft'
                                  }`}
                                  style={{ fontSize: 'clamp(9px, 3.4cqw, 12px)' }}
                                >
                                  {tier.label}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* รายละเอียดตราที่แตะ (ไม่มีนับถอยหลัง ไม่มีข้อความกดดัน) */}
                  <p className="min-h-[1.25rem] text-center text-[11px] font-bold text-ink-soft" aria-live="polite">
                    {pickedTier
                      ? (() => {
                          const t = RANK_TIERS.find((x) => x.key === pickedTier)!;
                          const tIdx = RANK_TIERS.findIndex((x) => x.key === pickedTier);
                          if (tIdx === currentIdx) return `${t.label} · ระดับปัจจุบันของคุณ`;
                          if (tIdx < currentIdx) return `${t.label} · ได้ตรานี้แล้ว`;
                          return `${t.label} · สะสม ${t.min.toLocaleString()} ดวงบุญ (อีก ${Math.max(0, t.min - state.rank.points).toLocaleString()})`;
                        })()
                      : 'แตะตราเพื่อดูว่าได้มาอย่างไร'}
                  </p>

                </div>
              )}

              {collectionTab === 'stamps' && (
                <div
                  id="collection-panel-stamps"
                  role="tabpanel"
                  aria-labelledby="collection-tab-stamps"
                  className="space-y-3 animate-tab-enter"
                >
                  <p className="text-xs font-semibold text-ink-soft">ได้เมื่อเช็กอินหรือทำภารกิจครบในแต่ละวัน วันละ 1 ตรา</p>
                  <StampShelf state={state} embedded />
                  <StampBookSection state={state} onGoToMap={onGoToMap} />
                </div>
              )}

              {collectionTab === 'bears' && (
                <div
                  id="collection-panel-bears"
                  role="tabpanel"
                  aria-labelledby="collection-tab-bears"
                  className="space-y-2.5 animate-tab-enter"
                >
                  <p className="text-xs font-semibold text-ink-soft">ได้ชุดใหม่ทุกครั้งที่ขึ้นระดับ</p>
                  {/* ตู้ชุดน้องหมี V-PEACE (บรีฟ Gemini ข้อ 15.1): เพิ่มจากตู้ตรา ไม่ได้แทน ชุดที่ยังไม่ถึงเป็นเงาดำพร้อมแต้มที่ต้องสะสม */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-rbk-navy px-3 py-2 shadow-[0_3px_0_rgba(23,32,51,0.28)]">
                    <h3 className="font-display text-[13px] font-extrabold text-white">ตู้ชุดน้องหมี V-PEACE</h3>
                    <span className="shrink-0 rounded-full bg-rbk-gold border border-ink/20 px-2.5 py-0.5 text-[11px] font-num font-extrabold text-ink">
                      ชุด {unlockedRanksCount}/6
                    </span>
                  </div>
                  <ul className="grid grid-cols-3 gap-2" aria-label="ชุดน้องหมีตามระดับ">
                    {RANK_TIERS.map((tier, idx) => {
                      const isActive = idx === currentIdx;
                      const isUnlocked = idx <= currentIdx;
                      return (
                        <li
                          key={tier.key}
                          aria-label={`ชุดน้องหมี ${tier.label} · ${isActive ? 'ใส่อยู่' : isUnlocked ? 'ได้แล้ว' : `รอปลดล็อก ${tier.minPts} ดวงบุญ`}`}
                          className={`relative rounded-2xl border-2 pt-1.5 pb-1.5 text-center overflow-hidden ${
                            isActive
                              ? 'bg-rbk-gold-soft border-rbk-gold shadow-[0_3px_0_rgba(184,134,46,0.45)]'
                              : isUnlocked
                                ? 'bg-rbk-sky-soft border-sky-200 shadow-[0_3px_0_rgba(23,32,51,0.10)]'
                                : 'bg-ground border-line'
                          }`}
                        >
                          <div className="relative mx-auto w-full aspect-square">
                            {isActive && (
                              <span aria-hidden="true" className="absolute inset-[18%] rounded-full bg-rbk-gold/50 blur-lg animate-calm-pulse" />
                            )}
                            <img
                              src={RANK_BEAR_SRC[tier.key]}
                              alt=""
                              width={512}
                              height={512}
                              loading="lazy"
                              draggable={false}
                              className={`relative w-full h-full object-contain select-none ${
                                isUnlocked ? 'drop-shadow-[0_3px_3px_rgba(23,32,51,0.22)]' : 'brightness-0 opacity-15'
                              } ${isActive ? 'animate-bear-bob' : ''}`}
                            />
                            {!isUnlocked && (
                              <span className="absolute inset-0 flex items-center justify-center">
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-white border border-line px-1.5 py-px shadow-sm text-[10px] font-num font-bold text-ink-soft whitespace-nowrap">
                                  <Lock className="w-3 h-3" aria-hidden="true" />
                                  {tier.minPts}
                                </span>
                              </span>
                            )}
                            {isActive && (
                              <span className="absolute left-1/2 -translate-x-1/2 top-0 rounded-full bg-rbk-crimson px-1.5 py-px text-[10px] font-bold leading-tight text-white shadow-sm whitespace-nowrap">
                                ใส่อยู่
                              </span>
                            )}
                          </div>
                          <span
                            className={`block text-[11px] font-extrabold leading-tight ${
                              isActive ? 'text-rbk-crimson' : isUnlocked ? 'text-ink' : 'text-ink-soft'
                            }`}
                          >
                            {tier.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          );
        })()}

        {/* บันทึกการเดินทาง: ชื่อและภาพชุดเดียวกับการ์ดแชร์ หลอดหนาแบบหลอดระดับตรา */}
        <section className="pt-3 border-t border-line/70 text-left space-y-2.5" aria-labelledby="travel-log-title">
          <div className="rounded-xl bg-rbk-navy px-3 py-2 shadow-[0_3px_0_rgba(23,32,51,0.28)]">
            <h3 id="travel-log-title" className="font-display text-[13px] font-extrabold text-white">
              บันทึกการเดินทางสะสม
            </h3>
          </div>
          <ul className="grid grid-cols-3 gap-2">
            {[
              {
                key: 'stops',
                label: 'จุดเส้นทาง',
                img: '/assets/game/route-stone-marigold-done.webp',
                done: state.stats.daysCheckedIn,
                total: state.stats.totalStops,
                unit: 'จุด',
                tile: 'bg-rbk-sky-soft border-sky-200',
                ink: 'text-rbk-navy',
                bar: 'from-rbk-sky to-rbk-sky-deep',
              },
              {
                key: 'missions',
                label: 'ภารกิจรายวัน',
                img: '/assets/passport-stamp-tool.webp',
                done: missionCompletedTotal,
                total: missionTargetTotal,
                unit: 'ภารกิจ',
                tile: 'bg-rbk-jade-soft border-emerald-200',
                ink: 'text-rbk-jade-ink',
                bar: 'from-rbk-jade to-[#059669]',
              },
              {
                key: 'friends',
                label: 'ชวนเพื่อน',
                img: '/assets/game/react-heart.webp',
                done: state.referral?.rewardedCount ?? 0,
                total: state.referral?.maxRewarded ?? 10,
                unit: 'ท่าน',
                tile: 'bg-rbk-gold-soft border-amber-200',
                ink: 'text-amber-700',
                bar: 'from-rbk-gold to-[#F59E0B]',
              },
            ].map(({ key, label, img, done, total, unit, tile, ink, bar }) => {
              const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
              return (
                <li
                  key={key}
                  aria-label={`${label} ${done} จาก ${total} ${unit}`}
                  className={`rounded-2xl border-2 px-1 min-[360px]:px-2 pt-2 pb-2.5 min-w-0 text-center shadow-[0_3px_0_rgba(23,32,51,0.10)] ${tile}`}
                >
                  <img
                    src={img}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className="mx-auto h-10 w-10 object-contain drop-shadow-[0_3px_3px_rgba(120,72,20,0.25)]"
                  />
                  <p className={`mt-1 truncate text-[10px] min-[360px]:text-[11px] font-extrabold leading-tight ${ink}`} aria-hidden="true">
                    {label}
                  </p>
                  <div className="mt-0.5 font-num leading-none text-ink" aria-hidden="true">
                    <span className="text-2xl font-extrabold">{done}</span>
                    <span className="text-xs font-bold text-ink-soft">/{total}</span>
                  </div>
                  <div
                    className="mt-2 h-2.5 rounded-full bg-white border border-ink/15 overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ${bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* ชั้นวางตราสะสมและสมุดตราย้ายไปอยู่ในแถบ "ตราประทับ" ของของสะสมด้านบน */}

      {/* แชร์การ์ดบุญ — ย้ายมาท้ายหน้า หลังดูชั้นวางตราและสมุดตราแล้ว */}
      <section className="rbk-card-soft p-4 space-y-3" aria-labelledby="share-card-title">
        <div>
          <h3 id="share-card-title" className="font-display text-base font-extrabold text-ink">แชร์การ์ดบุญ</h3>
          <p className="text-xs font-medium text-ink-soft mt-0.5">บันทึกการ์ดด้านบนเป็นรูป หรือส่งให้เพื่อนใน LINE</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={handleDownload} className="rbk-btn rbk-btn-white text-sm py-3 px-3">
            <Download className="w-4 h-4 text-rbk-navy" aria-hidden="true" />
            <span>บันทึกรูป PNG</span>
          </button>
          <button type="button" onClick={handleShare} className="rbk-btn rbk-btn-jade text-sm py-3 px-3">
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>แชร์เข้า LINE</span>
          </button>
        </div>
        <div aria-live="polite">
          {sharedMsg && (
            <p className="text-xs font-bold text-rbk-jade-ink bg-rbk-jade-soft border border-emerald-300 rounded-xl px-3 py-2.5">
              {sharedMsg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
