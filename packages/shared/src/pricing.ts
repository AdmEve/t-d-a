export const LIMITS = {
  FREE_DAILY_CARDS: 15,
  VIP_DAILY_CARDS: 45,
  FREE_ACTIVE_CHATS: 3,
  VIP_ACTIVE_CHATS: 7,
  MESSAGES_BEFORE_ID_REVEAL: 10,
  AUTO_HIDE_REPORT_THRESHOLD: 3,
  TRIAL_VIP_HOURS: 48,
  REFERRALS_FOR_TRIAL: 2,
  SPOTLIGHT_BOOST_MINUTES: 60,
  SUBSCRIPTION_PERIOD_SECONDS: 2592000, // 30 days for Telegram Stars recurring subscription
  MIN_AGE: 18,
  MAX_AGE: 60,
} as const;

export type StarSkuId =
  | 'single_reveal_75'
  | 'vip_1w_150'
  | 'vip_1m_380'
  | 'vip_3m_890'
  | 'gold_1x_50'
  | 'gold_5x_180'
  | 'boost_1x_90'
  | 'boost_3x_220';

export interface StarSkuDefinition {
  id: StarSkuId;
  category: 'decoy' | 'vip' | 'gold_intro' | 'boost';
  stars: number;
  titleFa: string;
  subtitleFa: string;
  badgeFa?: string;
  vipDays?: number;
  vipPlan?: 'weekly' | 'monthly_sub' | 'quarterly';
  goldIntros?: number;
  boosts?: number;
  recurring?: boolean;
  highlight?: boolean;
}

export const STAR_SKUS: Record<StarSkuId, StarSkuDefinition> = {
  single_reveal_75: {
    id: 'single_reveal_75',
    category: 'decoy',
    stars: 75,
    titleFa: 'مشاهده ۱ نفر از لایک‌ها',
    subtitleFa: 'فقط عکس و پروفایل همین یک نفر باز می‌شود',
    badgeFa: 'تکی',
  },
  vip_1w_150: {
    id: 'vip_1w_150',
    category: 'vip',
    stars: 150,
    titleFa: 'اشتراک ۱ هفته‌ای VIP',
    subtitleFa: 'باز شدن همه لایک‌ها، حالت نامرئی، ۴۵ کارت روزانه، ۷ چت همزمان همراه با ۱ معرفی طلایی',
    badgeFa: 'شروع عالی 🔥',
    vipDays: 7,
    vipPlan: 'weekly',
    goldIntros: 1,
    boosts: 0,
  },
  vip_1m_380: {
    id: 'vip_1m_380',
    category: 'vip',
    stars: 380,
    titleFa: 'اشتراک ۱ ماهه VIP طلایی',
    subtitleFa: 'تمام امکانات VIP همراه با ۴ معرفی طلایی و ۲ بوست ۱ ساعته (تمدید خودکار ماهانه)',
    badgeFa: 'محبوب‌ترین 💎',
    vipDays: 30,
    vipPlan: 'monthly_sub',
    goldIntros: 4,
    boosts: 2,
    recurring: true,
    highlight: true,
  },
  vip_3m_890: {
    id: 'vip_3m_890',
    category: 'vip',
    stars: 890,
    titleFa: 'اشتراک ۳ ماهه VIP پلاتینیوم',
    subtitleFa: '۳ ماه کامل VIP همراه با ۱۵ معرفی طلایی و ۸ بوست ۱ ساعته',
    badgeFa: '۲۲٪ تخفیف 👑',
    vipDays: 90,
    vipPlan: 'quarterly',
    goldIntros: 15,
    boosts: 8,
  },
  gold_1x_50: {
    id: 'gold_1x_50',
    category: 'gold_intro',
    stars: 50,
    titleFa: '۱ معرفی طلایی',
    subtitleFa: 'پروفایلت با قاب طلایی و پیام اختصاصی می‌رود نفر اول صفش + شانس دوم در کوئیز',
    goldIntros: 1,
  },
  gold_5x_180: {
    id: 'gold_5x_180',
    category: 'gold_intro',
    stars: 180,
    titleFa: 'بسته ۵تایی معرفی طلایی',
    subtitleFa: '۲۸٪ ارزان‌تر برای ایستادن در صدر صف محبوب‌ترین پروفایل‌ها',
    badgeFa: 'به‌صرفه ✨',
    goldIntros: 5,
  },
  boost_1x_90: {
    id: 'boost_1x_90',
    category: 'boost',
    stars: 90,
    titleFa: 'بوست ۱ ساعته پروفایل',
    subtitleFa: 'به مدت ۶۰ دقیقه جزو اولین کارت‌های تهران (عالی برای ساعت ۹ تا ۱۱ شب)',
    boosts: 1,
  },
  boost_3x_220: {
    id: 'boost_3x_220',
    category: 'boost',
    stars: 220,
    titleFa: 'بسته ۳تایی بوست پروفایل',
    subtitleFa: '۳ بار دیده شدن در صدر لیست تهران هر وقت آنلاین هستی',
    badgeFa: 'پرفروش ⚡',
    boosts: 3,
  },
};

export const VIP_PERKS_FA: string[] = [
  'باز شدن نامحدود لیست «کی لایکت کرده» بدون تار شدن عکس',
  'حالت نامرئی (Incognito): فقط کسانی که تو لایک کنی پروفایلت را می‌بینند',
  '۴۵ پروفایل روزانه به‌جای ۱۵ کارت + بازگشت به کارت قبلی (Rewind)',
  '۷ گفتگوی همزمان در ربات به‌جای ۳ گفتگو',
  'دسترسی کامل به کارت‌های «جذاب و صمیمی» و «عمیق» در بازی همزمان',
];
