export const VOLUNTEER_RANKS = [
  {
    tierKey: 'bronze',
    minPoints: 0,
    title: 'ผู้เริ่มเดินทางบุญ',
    titleEn: 'Bronze',
    emoji: '🛡️',
    nextAt: 500,
    accentHex: '#B45309',
    frameBg: '#FEF3C7',
  },
  {
    tierKey: 'silver',
    minPoints: 500,
    title: 'แสงประทีปอาสา',
    titleEn: 'Silver',
    emoji: '⚔️',
    nextAt: 1500,
    accentHex: '#64748B',
    frameBg: '#F1F5F9',
  },
  {
    tierKey: 'gold',
    minPoints: 1500,
    title: 'ผู้พิทักษ์เส้นทางบุญ',
    titleEn: 'Gold',
    emoji: '🏅',
    nextAt: 3000,
    accentHex: '#D97706',
    frameBg: '#FEF9C3',
  },
  {
    tierKey: 'platinum',
    minPoints: 3000,
    title: 'ขุนพลกัลยาณมิตร',
    titleEn: 'Platinum',
    emoji: '🪽',
    nextAt: 5000,
    accentHex: '#0284C7',
    frameBg: '#E0F2FE',
  },
  {
    tierKey: 'diamond',
    minPoints: 5000,
    title: 'เพชรยอดมงกุฎอาสา',
    titleEn: 'Diamond',
    emoji: '💎',
    nextAt: 7500,
    accentHex: '#2563EB',
    frameBg: '#DBEAFE',
  },
  {
    tierKey: 'conqueror',
    minPoints: 7500,
    title: 'ผู้พิชิตเส้นทางธรรมยาตรา',
    titleEn: 'Conqueror',
    emoji: '👑',
    nextAt: null,
    accentHex: '#B45309',
    frameBg: '#FEF08A',
  },
];

export const COOP_MILESTONES = [15000, 50000, 150000, 300000];
export const SELFIE_BONUS_POINTS = 50;
export const TOTAL_TRIP_DAYS = 31;

export function computeCoopTarget(totalMerit) {
  for (const milestone of COOP_MILESTONES) {
    if (totalMerit < milestone) return milestone;
  }
  return Math.ceil((totalMerit + 50000) / 50000) * 50000;
}

export function computeRank(points) {
  const safePoints = Math.max(0, Number(points) || 0);
  let current = VOLUNTEER_RANKS[0];
  for (const rank of VOLUNTEER_RANKS) {
    if (safePoints >= rank.minPoints) {
      current = rank;
    }
  }
  const progressPct = current.nextAt
    ? Math.min(100, Math.round(((safePoints - current.minPoints) / (current.nextAt - current.minPoints)) * 100))
    : 100;
  return { ...current, points: safePoints, progressPct };
}

/**
 * คืนค่าวันที่ปัจจุบันในเขตเวลา Asia/Bangkok (UTC+7) รูปแบบ YYYY-MM-DD
 */
export function getBangkokDateString(nowMs = Date.now()) {
  const bkkMs = nowMs + 7 * 60 * 60 * 1000;
  return new Date(bkkMs).toISOString().slice(0, 10);
}

export function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
