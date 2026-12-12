export const IRAN_CITIES: string[] = [
  'تهران',
  'کرج',
  'اصفهان',
  'شیراز',
  'مشهد',
  'تبریز',
  'رشت',
  'ساری',
  'اهواز',
  'یزد',
  'کرمان',
  'قزوین',
  'قم',
  'کیش',
];

export const INTEREST_TAGS: string[] = [
  'سینمای مستقل',
  'کافه‌گردی',
  'موسیقی آلترناتیو',
  'کوهنوردی توچال',
  'کتاب و فلسفه',
  'استارتاپ و تک',
  'عکاسی آنالوگ',
  'پیاده‌روی شبانه',
  'تئاتر و گالری',
  'پادکست',
  'بدنسازی و دویدن',
  'آشپزی و غذای خیابانی',
  'بازی رومیزی (بردگیم)',
  'سفر جاده‌ای',
  'گیم و پی‌سی',
  'قهوه تخصصی',
  'حیوانات خانگی',
  'طراحی و گرافیک',
  'موسیقی سنتی / تلفیقی',
  'روانشناسی',
];

export interface ProfilePromptDefinition {
  id: string;
  labelFa: string;
  placeholderFa: string;
}

export const PROFILE_PROMPTS: ProfilePromptDefinition[] = [
  {
    id: 'weekend_vibe',
    labelFa: 'بهترین جمعه تهران برای من...',
    placeholderFa: 'مثلاً صبحانه دیر، گالری‌گردی انقلاب و پیاده‌روی شبانه...',
  },
  {
    id: 'green_flag',
    labelFa: 'بزرگ‌ترین گرین‌فلگ (نکته مثبت) من...',
    placeholderFa: 'مثلاً همیشه سر وقت میام و شنونده فوق‌العاده‌ای‌ام...',
  },
  {
    id: 'hot_take',
    labelFa: 'یه نظر جنجالی که روش تعصب دارم...',
    placeholderFa: 'مثلاً پیتزا بدون سس سیر اصلاً حساب نیست...',
  },
  {
    id: 'first_date',
    labelFa: 'دیت اول ایده‌آلم این شکلیه...',
    placeholderFa: 'مثلاً یه قهوه دمی و ۲ ساعت قدم زدن بدون موبایل...',
  },
];

export interface QuizTemplate {
  id: string;
  titleFa: string;
  questionFa: string;
  options: [string, string, string];
}

export const QUIZ_TEMPLATES: QuizTemplate[] = [
  {
    id: 'friday_tehran',
    titleFa: 'جمعه ایده‌آل تهران',
    questionFa: 'حدس بزن جمعه ایده‌آل من تو تهران چیه؟',
    options: [
      'کافه‌گردی دنج تو انقلاب و گپ طولانی ☕',
      'صعود صبح زود توچال یا دربند ⛰️',
      'فیلم، پیتزا و خواب عمیق تا ظهر 🎬',
    ],
  },
  {
    id: 'chat_style',
    titleFa: 'مدل چت کردنم',
    questionFa: 'حدس بزن سبک چت کردن من چطوریه؟',
    options: [
      'ویس‌های ۳ دقیقه‌ای شبیه پادکست 🎙️',
      'پیام‌های تند و رگباری با میم و استیکر ⚡',
      'کوتاه می‌نویسم ولی سریع قرار حضوری می‌ذارم 📍',
    ],
  },
  {
    id: 'coffee_order',
    titleFa: 'سفارش همیشگی کافه',
    questionFa: 'تو کافه تقریباً همیشه چی سفارش می‌دم؟',
    options: [
      'اسپرسو یا امریکانو تلخِ تلخ 🖤',
      'لاته / آیس‌کارامل شیرین و خنک 🧊',
      'چای ماسالا یا دمنوش خاص 🍵',
    ],
  },
  {
    id: 'red_flag_humor',
    titleFa: 'نقطه ضعف بامزه‌ام',
    questionFa: 'کدوم یکی درباره من کاملاً واقعیه؟',
    options: [
      'یه ربع دیر رسیدن جزئی از شخصیتمه 😅',
      'وسط فیلم دیدن کلی تحلیل و سوال می‌پرسم 🎞️',
      'اگه گرسنه بشم اخلاقم ۱۸۰ درجه عوض می‌شه 🍔',
    ],
  },
  {
    id: 'music_night',
    titleFa: 'پلی‌لیست شبانه',
    questionFa: 'ساعت ۱۱ شب تو ماشین چه موزیکی می‌ذارم؟',
    options: [
      'راک و ایندی خارجی / آلترناتیو 🎸',
      'رپ و هیپ‌هاپ فارسی با بیس بالا 🎧',
      'موسیقی بی‌کلام، جاز یا کلاسیک آرام 🎷',
    ],
  },
  {
    id: 'travel_style',
    titleFa: 'سبک سفرم',
    questionFa: 'اگه همین فردا بریم سفر، من کدوم آدمم؟',
    options: [
      'همه چیز رو با اکسل و برنامه دقیق چیدم 📋',
      'بدون برنامه کوله‌پشتی می‌بندم و هرچی پیش بیاد 🎒',
      'فقط دنبال کافه‌ها و غذاهای محلی اون شهرم 🍜',
    ],
  },
];

export type RevealDeckCategory = 'playful' | 'flirty_spicy' | 'deep';

export interface RevealCard {
  id: string;
  deck: RevealDeckCategory;
  promptFa: string;
}

export const REVEAL_DECK_META: Record<
  RevealDeckCategory,
  { titleFa: string; subtitleFa: string; emoji: string; vipOnly: boolean }
> = {
  playful: {
    titleFa: 'بامزه و یخ‌شکن',
    subtitleFa: 'سوال‌های سبک و خنده‌دار برای شروع سریع صحبت',
    emoji: '🎲',
    vipOnly: false,
  },
  flirty_spicy: {
    titleFa: 'جذاب و صمیمی',
    subtitleFa: 'سوال‌های کمی شیطنت‌آمیز برای سنجیدن حس و شیمی بینتون',
    emoji: '🔥',
    vipOnly: true,
  },
  deep: {
    titleFa: 'عمیق و واقعی',
    subtitleFa: 'فراتر از حرف‌های تکراری؛ شناختن ارزش‌ها و دنیای واقعی هم',
    emoji: '🌙',
    vipOnly: true,
  },
};

export const REVEAL_CARDS: RevealCard[] = [
  // Playful (Free)
  { id: 'pl_1', deck: 'playful', promptFa: 'عجیب‌ترین یا بامزه‌ترین چیزی که سریعاً توجهت رو تو یه آدم جلب می‌کنه چیه؟' },
  { id: 'pl_2', deck: 'playful', promptFa: 'اگه الان یه ماشین زمان داشتیم، کدوم سال تهران رو انتخاب می‌کردی و کجا می‌رفتی؟' },
  { id: 'pl_3', deck: 'playful', promptFa: 'یه عادت کوچیک و خجالت‌آور ولی بامزه که فقط نزدیک‌ترین دوستات ازش خبر دارن؟' },
  { id: 'pl_4', deck: 'playful', promptFa: 'کدوم فیلم یا سریاله که اگه طرف مقابلت دوستش نداشته باشه، یه کم تو ذوقت می‌خوره؟' },
  { id: 'pl_5', deck: 'playful', promptFa: 'بزرگ‌ترین سوتی یا اتفاق غیرمنتظره‌ای که تو یه قرار یا مهمونی برات افتاده چی بوده؟' },
  { id: 'pl_6', deck: 'playful', promptFa: 'دوستات تو یه جمله کوتاه و بی‌رحمانه چطور تورو به بقیه معرفی می‌کنن؟' },
  { id: 'pl_7', deck: 'playful', promptFa: 'اگه قرار باشه فردا بدون موبایل ۶ ساعت تو تهران بگردیم، برنامه‌ات چیه؟' },
  { id: 'pl_8', deck: 'playful', promptFa: 'سریع‌ترین راه برای اینکه تو ۵ دقیقه اولِ دیدنِ هم لبخند رو لبت بیاد چیه؟' },

  // Flirty / Spicy (VIP)
  { id: 'sp_1', deck: 'flirty_spicy', promptFa: 'تو برخورد اول، چه جزئیاتی تو صدا، نگاه یا استایل یه نفر برات بیشترین جذابیت رو داره؟' },
  { id: 'sp_2', deck: 'flirty_spicy', promptFa: 'اگه دیت اولمون خیلی خوب پیش بره، نشونه‌اش از طرف تو چیه که بفهمم خوشت اومده؟' },
  { id: 'sp_3', deck: 'flirty_spicy', promptFa: 'بین «آدم مرموز و آروم» و «آدم پرانرژی و رک»، کدوم بیشتر قلبت رو می‌بره؟ چرا؟' },
  { id: 'sp_4', deck: 'flirty_spicy', promptFa: 'تا حالا شده به خاطر یه حس لحظه‌ای و بی‌برنامه کاری کنی که هنوز یادش می‌افتی لبخند می‌زنی؟' },
  { id: 'sp_5', deck: 'flirty_spicy', promptFa: 'چه تعریفی ازت بشه که واقعاً دلت رو ببره و تکراری نباشه؟' },
  { id: 'sp_6', deck: 'flirty_spicy', promptFa: 'اگه همین امشب تو یه کافه دنج روبه‌روی هم نشسته بودیم، اولین سوالی که می‌پرسیدی چی بود؟' },

  // Deep (VIP)
  { id: 'dp_1', deck: 'deep', promptFa: 'تو این فصل از زندگیت بیشتر دنبال چه حس و آرامشی کنار یه آدم دیگه هستی؟' },
  { id: 'dp_2', deck: 'deep', promptFa: 'یه تغییری که تو ۲ سال گذشته تو خودت دادی و الان بهش افتخار می‌کنی چیه؟' },
  { id: 'dp_3', deck: 'deep', promptFa: 'کدوم خط قرمز تو رابطه‌ست که هیچ‌وقت حاضر نیستی ازش کوتاه بیای؟' },
  { id: 'dp_4', deck: 'deep', promptFa: 'وقتی خسته و بی‌حوصله‌ای، از کسی که دوستش داری چه رفتاری حالت رو خوب می‌کنه؟' },
  { id: 'dp_5', deck: 'deep', promptFa: 'به نظرت فرق یه «آشنایی معمولی» با یه «آدمِ امن و موندگار» چیه؟' },
  { id: 'dp_6', deck: 'deep', promptFa: 'یه رویایی که شاید هنوز به خیلی‌ها نگفتی و دلت می‌خواد تو ۵ سال آینده تجربه‌اش کنی چیه؟' },
];
