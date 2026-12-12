export interface ChatGuardResult {
  allowed: boolean;
  violationType?: 'url' | 'handle' | 'phone';
  reasonFa?: string;
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

const URL_REGEX =
  /(https?:\/\/|www\.|t\.me\/|telegram\.me\/|instagram\.com\/|wa\.me\/|[a-z0-9-]+\.(ir|com|net|org|me|app|io|xyz)(\/|\b))/i;

const HANDLE_REGEX = /(^|[\s(])@[a-zA-Z0-9_.]{3,}/;

// Detects Iranian mobile/landline patterns (09xx..., +989..., 989...) even with spaces/hyphens/dots
const PHONE_REGEX = /(?:\+?98[\s.\-]*9\d{2}|0[\s.\-]*9\d{2})[\s.\-]*\d{3}[\s.\-]*\d{4}/;
const LONG_DIGIT_RUN_REGEX = /\d{10,13}/;

export function checkAnonymousRelayMessage(text: string): ChatGuardResult {
  const normalized = normalizeDigits(text).trim();

  if (URL_REGEX.test(normalized)) {
    return {
      allowed: false,
      violationType: 'url',
      reasonFa:
        'ارسال لینک در چت ناشناس مجاز نیست. برای حفظ امنیت، بعد از ۱۰ پیام دوطرفه می‌توانید دکمه «اشتراک‌گذاری آیدی تلگرام» را بزنید.',
    };
  }

  if (HANDLE_REGEX.test(normalized)) {
    return {
      allowed: false,
      violationType: 'handle',
      reasonFa:
        'ارسال آیدی (@username) در چت ناشناس غیرفعال است. پس از ۱۰ پیام دوطرفه، اگر هر دو موافق باشید آیدی تلگرام به صورت امن نمایش داده می‌شود.',
    };
  }

  const compactDigits = normalized.replace(/[\s.\-()]/g, '');
  if (PHONE_REGEX.test(normalized) || LONG_DIGIT_RUN_REGEX.test(compactDigits)) {
    return {
      allowed: false,
      violationType: 'phone',
      reasonFa:
        'ارسال شماره تماس در چت ناشناس برای امنیت شما مسدود شده است. پس از ۱۰ پیام دوطرفه می‌توانید آیدی تلگرام خود را به اشتراک بگذارید.',
    };
  }

  return { allowed: true };
}
