import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Check, ChevronLeft, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react';
import {
  INTEREST_TAGS,
  IRAN_CITIES,
  PROFILE_PROMPTS,
  QUIZ_TEMPLATES,
} from '@tda/shared';
import { api } from '../lib/api';
import { hapticImpact, hapticNotify, toFaNum } from '../lib/tma';

interface OnboardingScreenProps {
  defaultFirstName: string;
  onCompleted: () => Promise<void>;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  defaultFirstName,
  onCompleted,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [displayName, setDisplayName] = useState(defaultFirstName || '');
  const [birthYear, setBirthYear] = useState(2000);
  const [confirmedAdult, setConfirmedAdult] = useState(true);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [seekingGender, setSeekingGender] = useState<'male' | 'female' | 'both'>('female');
  const [city, setCity] = useState(IRAN_CITIES[0]);

  const [photoVisibility, setPhotoVisibility] = useState<'clear' | 'blurred_until_match'>('clear');
  const [uploadedPhoto, setUploadedPhoto] = useState<{
    id: string;
    sharpKey: string;
    blurredKey: string;
    sharpUrl: string;
    blurredUrl: string;
  } | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    'کافه‌گردی',
    'سینمای مستقل',
    'موسیقی آلترناتیو',
  ]);
  const [bioShort, setBioShort] = useState('');
  const [promptAnswer, setPromptAnswer] = useState('');

  const [quizMode, setQuizMode] = useState<'preset_template' | 'custom_two_truths'>('preset_template');
  const [selectedTemplateId, setSelectedTemplateId] = useState(QUIZ_TEMPLATES[0].id);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [customOptions, setCustomOptions] = useState<[string, string, string]>([
    '',
    '',
    '',
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorFa, setErrorFa] = useState<string | null>(null);

  const activeTemplate =
    QUIZ_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? QUIZ_TEMPLATES[0];

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorFa(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.uploadPhoto(dataUrl);
      setUploadedPhoto(res.photo);
      hapticNotify('success');
    } catch {
      setErrorFa('آپلود عکس با خطا مواجه شد. لطفاً یک عکس زیر ۸ مگابایت انتخاب کن.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const toggleInterest = (tag: string) => {
    hapticImpact('light');
    setSelectedInterests((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 8
          ? [...prev, tag]
          : prev,
    );
  };

  const handleFinish = async () => {
    setErrorFa(null);
    if (quizMode === 'custom_two_truths' && customOptions.some((o) => o.trim().length < 2)) {
      setErrorFa('لطفاً هر ۳ گزینه «۲ حقیقت و ۱ دروغ» را بنویس.');
      return;
    }

    setSubmitting(true);
    try {
      await api.submitOnboarding({
        displayName: displayName.trim(),
        birthYear,
        confirmedAdult: true,
        gender,
        seekingGender,
        city,
        bioShort: bioShort.trim(),
        interestTags: selectedInterests,
        promptAnswers: promptAnswer.trim()
          ? [{ promptId: PROFILE_PROMPTS[0].id, answerText: promptAnswer.trim() }]
          : [],
        photoVisibility,
        photos: uploadedPhoto
          ? [
              {
                id: uploadedPhoto.id,
                sharpKey: uploadedPhoto.sharpKey,
                blurredKey: uploadedPhoto.blurredKey,
              },
            ]
          : undefined,
        quiz:
          quizMode === 'preset_template'
            ? {
                mode: 'preset_template',
                templateId: activeTemplate.id,
                questionText: activeTemplate.questionFa,
                options: activeTemplate.options,
                correctIndex,
              }
            : {
                mode: 'custom_two_truths',
                templateId: null,
                questionText: '۲ حقیقت و ۱ دروغ درباره من — حدس بزن کدومش دروغه! 🤥',
                options: [
                  customOptions[0].trim(),
                  customOptions[1].trim(),
                  customOptions[2].trim(),
                ],
                correctIndex,
              },
      });
      hapticNotify('success');
      await onCompleted();
    } catch (err) {
      hapticNotify('error');
      setErrorFa(err instanceof Error ? err.message : 'خطا در ذخیره پروفایل');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen px-4 pt-6 pb-12">
      {/* Progress Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="rose-gradient h-9 w-9 rounded-2xl flex items-center justify-center shadow-rose">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-black text-white">ساخت پروفایل ۶۰ ثانیه‌ای</h1>
              <p className="text-[11px] text-white/55">قدم {toFaNum(step)} از ۴ • محفل تهران</p>
            </div>
          </div>
          {step > 1 && (
            <button
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
              className="rounded-xl bg-white/10 px-3 py-1.5 text-xs text-white/80"
            >
              قبلی
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx <= step ? 'rose-gradient' : 'bg-white/10'
              }`}
            />
          ))}
        </div>
      </div>

      {errorFa && (
        <div className="mb-4 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {errorFa}
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            className="space-y-4"
          >
            <div className="glass-panel rounded-3xl p-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-white/80 mb-1.5">نام نمایشی تو</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="مثلاً سارا یا امیر"
                  className="w-full rounded-2xl bg-obsidian/70 border border-white/15 px-4 py-3 text-sm text-white focus:border-rosepulse focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-white/80 mb-1.5">
                    سال تولد میلادی ({toFaNum(new Date().getFullYear() - birthYear)} ساله)
                  </label>
                  <select
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value))}
                    className="w-full rounded-2xl bg-obsidian/70 border border-white/15 px-3 py-3 text-sm text-white focus:border-rosepulse focus:outline-none"
                  >
                    {Array.from({ length: 38 }, (_, i) => new Date().getFullYear() - 18 - i).map(
                      (yr) => (
                        <option key={yr} value={yr} className="bg-obsidian">
                          {toFaNum(yr)} ({toFaNum(new Date().getFullYear() - yr)} ساله)
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-white/80 mb-1.5">جنسیت تو</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'female' as const, label: 'خانم' },
                      { id: 'male' as const, label: 'آقا' },
                    ].map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGender(g.id);
                          setSeekingGender(g.id === 'male' ? 'female' : 'male');
                        }}
                        className={`rounded-2xl py-3 text-xs font-bold transition ${
                          gender === g.id
                            ? 'rose-gradient text-white shadow-rose'
                            : 'bg-white/5 text-white/70 border border-white/10'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white/80 mb-1">
                  شهر محل سکونت
                </label>
                <p className="text-[11px] text-white/50 mb-2">
                  فقط نام شهر نمایش داده می‌شود؛ محله و موقعیت دقیق شما هرگز نشان داده نمی‌شود 🔒
                </p>
                <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto no-scrollbar">
                  {IRAN_CITIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCity(c)}
                      className={`rounded-full px-3 py-1.5 text-xs transition ${
                        city === c
                          ? 'bg-champagne text-obsidian font-bold'
                          : 'bg-white/5 text-white/75 border border-white/10'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-2xl bg-white/[0.04] p-3 text-xs text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedAdult}
                  onChange={(e) => setConfirmedAdult(e.target.checked)}
                  className="h-4 w-4 accent-rosepulse"
                />
                <span>تایید می‌کنم بالای ۱۸ سال سن دارم و قوانین احترام و امنیت محفل را می‌پذیرم.</span>
              </label>
            </div>

            <button
              disabled={displayName.trim().length < 2 || !confirmedAdult}
              onClick={() => {
                hapticImpact('light');
                setStep(2);
              }}
              className="rose-gradient w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-rose disabled:opacity-40"
            >
              <span>ادامه به عکس و حریم خصوصی</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            className="space-y-4"
          >
            <div className="glass-panel rounded-3xl p-4 space-y-4">
              <div>
                <h2 className="text-sm font-extrabold text-white mb-1">حریم خصوصی عکس پروفایل 🔒</h2>
                <p className="text-xs text-white/60 leading-5">
                  خیالت راحت باشه! اگر «تار تا زمان مچ» رو انتخاب کنی، عکس تو در سرور واقعی تار می‌شه و تا مچ نشی هیچ‌کس تصویر واضحت رو نمی‌بینه.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhotoVisibility('clear')}
                  className={`rounded-2xl p-3 text-right border transition ${
                    photoVisibility === 'clear'
                      ? 'border-rosepulse bg-rosepulse/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <Eye className="h-5 w-5 text-rosepulse mb-1.5" />
                  <div className="text-xs font-extrabold text-white">نمایش واضح عکس</div>
                  <div className="text-[11px] text-white/60 mt-0.5">شانس مچ بیشتر در لیست کشف</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoVisibility('blurred_until_match')}
                  className={`rounded-2xl p-3 text-right border transition ${
                    photoVisibility === 'blurred_until_match'
                      ? 'border-champagne bg-champagne/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <EyeOff className="h-5 w-5 text-champagne mb-1.5" />
                  <div className="text-xs font-extrabold text-white">تار تا زمان مچ شدن</div>
                  <div className="text-[11px] text-white/60 mt-0.5">محافظت کامل از اسکرین‌شات</div>
                </button>
              </div>

              <label className="block cursor-pointer">
                <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                {uploadedPhoto ? (
                  <div className="relative overflow-hidden rounded-3xl border border-white/15 aspect-[4/4]">
                    <img
                      src={
                        photoVisibility === 'clear'
                          ? uploadedPhoto.sharpUrl
                          : uploadedPhoto.blurredUrl
                      }
                      alt="پیش‌نمایش"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute bottom-3 inset-x-3 rounded-2xl bg-obsidian/80 backdrop-blur px-3 py-2 flex items-center justify-between text-xs">
                      <span className="text-white/90 font-bold">
                        {photoVisibility === 'clear'
                          ? 'پیش‌نمایش واضح عکس تو'
                          : 'پیش‌نمایش نسخه تار سرور (امن 🔒)'}
                      </span>
                      <span className="text-champagne font-bold">تغییر عکس</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-white/20 bg-white/[0.02] py-10 px-4 text-center hover:border-rosepulse/60 transition">
                    <div className="h-14 w-14 rounded-2xl bg-white/10 flex items-center justify-center mb-3">
                      <Camera className="h-7 w-7 text-rosepulse" />
                    </div>
                    <div className="text-sm font-bold text-white">
                      {uploadingPhoto ? 'در حال پردازش و حذف اطلاعات GPS...' : 'انتخاب عکس از گالری'}
                    </div>
                    <p className="text-[11px] text-white/50 mt-1">
                      اطلاعات لوکیشن EXIF به صورت خودکار پاک می‌شود
                    </p>
                  </div>
                )}
              </label>

              <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2.5 text-[11px] text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>بعد از ثبت‌نام می‌تونی با ۱ ویدیو دایره‌ای زنده در ربات، تیک تایید ✅ + ۴۸ ساعت VIP رایگان بگیری!</span>
              </div>
            </div>

            <button
              onClick={() => {
                hapticImpact('light');
                setStep(3);
              }}
              className="rose-gradient w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-rose"
            >
              <span>{uploadedPhoto ? 'عالیه! مرحله علاقه‌مندی‌ها' : 'فعلاً بدون عکس ادامه بده'}</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            className="space-y-4"
          >
            <div className="glass-panel rounded-3xl p-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-extrabold text-white">علاقه‌مندی‌های تو (وجه اشتراک‌ها)</h2>
                  <span className="text-xs text-champagne font-bold">
                    {toFaNum(selectedInterests.length)} از ۸
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_TAGS.map((tag) => {
                    const active = selectedInterests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleInterest(tag)}
                        className={`rounded-full px-3 py-1.5 text-xs transition ${
                          active
                            ? 'rose-gradient text-white font-bold shadow-rose'
                            : 'bg-white/5 text-white/75 border border-white/10'
                        }`}
                      >
                        {active ? `✓ ${tag}` : tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white/80 mb-1.5">
                  معرفی کوتاه (اختیاری)
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={bioShort}
                  onChange={(e) => setBioShort(e.target.value)}
                  placeholder="تو دو خط کوتاه از وایب و شخصیتت بگو..."
                  className="w-full resize-none rounded-2xl bg-obsidian/70 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-rosepulse focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-champagne mb-1.5">
                  {PROFILE_PROMPTS[0].labelFa}
                </label>
                <input
                  value={promptAnswer}
                  onChange={(e) => setPromptAnswer(e.target.value)}
                  placeholder={PROFILE_PROMPTS[0].placeholderFa}
                  className="w-full rounded-2xl bg-obsidian/70 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-champagne focus:outline-none"
                />
              </div>
            </div>

            <button
              disabled={selectedInterests.length < 2}
              onClick={() => {
                hapticImpact('light');
                setStep(4);
              }}
              className="rose-gradient w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-rose disabled:opacity-40"
            >
              <span>قدم آخر: ساخت کوئیز پروفایل 🎯</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {step === 4 && (
          <motion.div
            key="step4"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            className="space-y-4"
          >
            <div className="glass-panel rounded-3xl p-4 space-y-4">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  بازی «حدس بزن تا مچ بشی» 🎯
                </h2>
                <p className="text-xs text-white/60 mt-1 leading-5">
                  بقیه‌ به‌جای یک لایک خشک و خالی، روی این سوال حدس می‌زنند تا یخ مکالمه همون ثانیه اول آب بشه!
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => setQuizMode('preset_template')}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    quizMode === 'preset_template' ? 'gold-shimmer text-obsidian' : 'text-white/70'
                  }`}
                >
                  ⚡ قالب آماده (۵ ثانیه‌ای)
                </button>
                <button
                  type="button"
                  onClick={() => setQuizMode('custom_two_truths')}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    quizMode === 'custom_two_truths' ? 'rose-gradient text-white' : 'text-white/70'
                  }`}
                >
                  ✍️ ۲ حقیقت و ۱ دروغ
                </button>
              </div>

              {quizMode === 'preset_template' ? (
                <>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {QUIZ_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTemplateId(tpl.id);
                          setCorrectIndex(0);
                        }}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                          selectedTemplateId === tpl.id
                            ? 'bg-white text-obsidian'
                            : 'bg-white/10 text-white/75'
                        }`}
                      >
                        {tpl.titleFa}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl bg-obsidian/60 p-3.5 border border-white/10 space-y-2">
                    <div className="text-xs font-bold text-champagne mb-2">
                      {activeTemplate.questionFa} (جواب درست خودت را بزن 👇)
                    </div>
                    {activeTemplate.options.map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setCorrectIndex(idx)}
                        className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs text-right transition ${
                          correctIndex === idx
                            ? 'bg-emerald-500/20 border border-emerald-400 text-white font-bold'
                            : 'bg-white/5 border border-white/10 text-white/75'
                        }`}
                      >
                        <span>{opt}</span>
                        {correctIndex === idx && <Check className="h-4 w-4 text-emerald-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] text-champagne">
                    ۳ جمله درباره خودت بنویس (۲ تاش راست باشه و ۱ دونه‌اش دروغ) و تیکِ «دروغ» رو بزن:
                  </p>
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCorrectIndex(idx)}
                        className={`shrink-0 rounded-xl px-2.5 py-2.5 text-[11px] font-bold border ${
                          correctIndex === idx
                            ? 'bg-rosepulse/25 border-rosepulse text-rosepulse'
                            : 'bg-white/5 border-white/10 text-white/50'
                        }`}
                      >
                        {correctIndex === idx ? 'دروغ 🤥' : 'راست'}
                      </button>
                      <input
                        value={customOptions[idx]}
                        onChange={(e) => {
                          const next: [string, string, string] = [...customOptions] as [
                            string,
                            string,
                            string,
                          ];
                          next[idx] = e.target.value;
                          setCustomOptions(next);
                        }}
                        placeholder={`گزینه ${toFaNum(idx + 1)}...`}
                        className="flex-1 rounded-xl bg-obsidian/70 border border-white/15 px-3 py-2.5 text-xs text-white focus:border-rosepulse focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              disabled={submitting}
              onClick={handleFinish}
              className="gold-shimmer w-full rounded-2xl py-3.5 text-sm font-black text-obsidian shadow-gold active:scale-[0.98] transition disabled:opacity-50"
            >
              {submitting ? 'در حال ساخت پروفایل...' : 'ورود به محفل تهران ✨'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
