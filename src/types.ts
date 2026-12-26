export interface DirectoryMember {
  /** เลขอ้างอิงชั่วคราวสำหรับแตะชื่อเข้าใช้งาน (ไม่ใช่รหัสสมาชิก) */
  ref: number;
  /** รหัสสมาชิกแบบปิดไว้ เห็นแค่ 2 ตัวท้าย */
  codeHint: string;
  fullName: string;
  position: string;
  department: string;
  level: string;
  status: string;
  meritCount: number;
  avatarUrl: string;
}

export type RegistrationSource = 'vpeace_verified' | 'self_registered' | 'demo_seed';
export type RankTierKey = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'conqueror';

export interface VolunteerProfile {
  id: string;
  displayName: string;
  teamName: string;
  avatarEmoji: string;
  avatarUrl: string;
  vpeaceAvatarUrl?: string;
  customAvatarUrl?: string;
  memberLevel: string;
  registrationSource?: RegistrationSource;
  largeTextMode: boolean;
}

export interface RankInfo {
  tierKey: RankTierKey;
  minPoints: number;
  title: string;
  titleEn: string;
  emoji: string;
  nextAt: number | null;
  accentHex: string;
  frameBg: string;
  points: number;
  progressPct: number;
}

export interface DailyMissionNode {
  id: number;
  stopId: number;
  sortOrder: number;
  title: string;
  description: string;
  guidanceTip: string;
  meritPoints: number;
  isBoss: boolean;
  status: 'locked' | 'unlocked' | 'completed';
  completion: {
    reflectionNote: string;
    buddyName: string;
    completedAt: string;
  } | null;
}

export interface RouteStop {
  id: number;
  dayNumber: number;
  title: string;
  landmarkName: string;
  description: string;
  meritPoints: number;
  xOffset: number;
  unlockDate: string;
  dayType: 'prep' | 'event';
  /** ป้ายวันพิเศษบนหมุดเส้นทาง: วันต้อนรับพระ หรือวันจุดประทีป ('' = ไม่มี) */
  dayBadge: 'monk-welcome' | 'lantern' | '';
  isDateLocked: boolean;
  /** จุดที่หมุด น้องหมี และปุ่ม "ไปจุดวันนี้" ชี้: วันตามปฏิทินไทย (นอกช่วงงาน = วันแรกที่ยังไม่ได้ทำ) */
  isToday: boolean;
  story: {
    title: string;
    subtitle: string;
    body: string;
    imageUrl: string;
  };
  coverImageUrl: string;
  status: 'completed' | 'current' | 'upcoming' | 'locked';
  checkin: {
    note: string;
    method: string;
    bonusPhotoUrl: string;
    bonusPoints: number;
    checkedInAt: string;
  } | null;
  dailyMissions: DailyMissionNode[];
  dailyMissionsCompletedCount: number;
  dailyMissionsTotalCount: number;
  dailyEarnedPoints: number;
}

export interface MissionNode {
  id: number;
  trackId: number;
  levelOrder: number;
  title: string;
  description: string;
  guidanceTip: string;
  meritPoints: number;
  isBoss: boolean;
  status: 'locked' | 'unlocked' | 'completed';
  completion: {
    reflectionNote: string;
    buddyName: string;
    completedAt: string;
  } | null;
}

export interface MissionTrack {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  colorToken: string;
  icon: string;
  completedCount: number;
  totalCount: number;
  missions: MissionNode[];
}

export interface CoopSummary {
  totalMerit: number;
  targetMerit: number;
  progressPct: number;
  totalVolunteers: number;
  totalCheckins: number;
  totalMissionsCompleted: number;
}

export interface BlessingItem {
  displayName: string;
  avatarEmoji: string;
  avatarUrl?: string;
  teamName: string;
  activityTitle: string;
  note: string;
  createdAt: string;
}

export interface BuddyMemberPreview {
  volunteerId: string;
  displayName: string;
  avatarEmoji: string;
  avatarUrl: string;
  checkedInToday?: boolean;
}

export interface BuddyDuoSummary {
  teamName: string;
  checkedInTodayCount: number;
  totalTeamMembers: number;
  featuredBuddy: BuddyMemberPreview | null;
  teammatesPreview: BuddyMemberPreview[];
}

export interface ReferralSummary {
  rewardedCount: number;
  pendingCount: number;
  maxRewarded: number;
  referrerBonus: number;
  friendBonus: number;
}

export interface PlayerAnnouncement {
  id: number;
  text: string;
  tone: 'info' | 'important';
}

/** สวิตช์จากหน้าผู้จัดงาน: ปิดแล้วแสดง line แทน ของที่ได้แล้วอยู่ครบ */
export interface FeatureSwitch {
  on: boolean;
  line: string;
}

export interface GameStateResponse {
  features?: { court: FeatureSwitch; courtShare: FeatureSwitch };
  /** แถบประกาศจากผู้จัดงาน (ไม่มี = ไม่แสดง) */
  announcement?: PlayerAnnouncement | null;
  todayDate: string;
  currentDay: number;
  totalDays: number;
  volunteer: VolunteerProfile;
  rank: RankInfo;
  stats: {
    daysCheckedIn: number;
    totalStops: number;
    missionsCompleted: number;
    totalMissions: number;
    dailyMissionsCompleted: number;
    totalDailyMissions: number;
    todayPoints: number;
  };
  routeStops: RouteStop[];
  tracks: MissionTrack[];
  coop: CoopSummary;
  buddyDuo?: BuddyDuoSummary;
  referral?: ReferralSummary;
  recentBlessings: BlessingItem[];
}

export interface LeaderboardEntry {
  position: number;
  id: string;
  displayName: string;
  teamName: string;
  avatarEmoji: string;
  avatarUrl: string;
  meritPoints: number;
  rank: RankInfo;
}

export interface LeaderboardResponse {
  todayDate: string;
  currentDay: number;
  totalDays: number;
  dailyTopDepartment: {
    teamName: string;
    todayPoints: number;
  } | null;
  topIndividuals: LeaderboardEntry[];
  topDepartments: Array<{
    position: number;
    teamName: string;
    totalMerit: number;
    memberCount: number;
  }>;
  currentUser: LeaderboardEntry | null;
  /** อันดับจากดวงบุญที่ได้วันนี้ (เวลาไทย) เท่านั้น; meritPoints = แต้มของวันนี้ */
  dailyIndividuals: LeaderboardEntry[];
  dailyDepartments: Array<{
    position: number;
    teamName: string;
    totalMerit: number;
    memberCount: number;
  }>;
  currentUserDaily: LeaderboardEntry | null;
}

export type JoyReactionKey = 'sadhu' | 'joy' | 'heart';

export interface JoyReplyItem {
  id: number;
  postId: number;
  volunteerId: string;
  displayName: string;
  avatarEmoji: string;
  avatarUrl: string;
  teamName: string;
  content: string;
  createdAt: string;
}

export interface JoyPostItem {
  id: number;
  volunteerId: string;
  displayName: string;
  avatarEmoji: string;
  avatarUrl: string;
  teamName: string;
  activityTitle: string;
  content: string;
  imageUrl?: string;
  createdAt: string;
  isMyTeam: boolean;
  tagsMe: boolean;
  reactions: Record<JoyReactionKey, { count: number; active: boolean }>;
  totalReactions: number;
  replies: JoyReplyItem[];
}

export interface JoyNotificationItem {
  id: number;
  postId: number;
  actorName: string;
  kind: 'tag' | 'reply';
  previewText: string;
  isRead: boolean;
  createdAt: string;
}

export interface JoyTagSuggestion {
  id: string;
  displayName: string;
  teamName: string;
  avatarEmoji: string;
}

export interface JoyBoardResponse {
  posts: JoyPostItem[];
  spotlight: JoyPostItem | null;
  dailyRewardCount: number;
  dailyRewardCap: number;
  tagSuggestions: JoyTagSuggestion[];
  unreadNotifications: number;
}
