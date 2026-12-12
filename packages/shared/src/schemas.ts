import { z } from 'zod';
import { LIMITS } from './pricing.js';

const CURRENT_YEAR = new Date().getFullYear();

export const GenderSchema = z.enum(['male', 'female']);
export const SeekingGenderSchema = z.enum(['male', 'female', 'both']);
export const PhotoVisibilitySchema = z.enum(['clear', 'blurred_until_match']);
export const QuizModeSchema = z.enum(['preset_template', 'custom_two_truths']);
export const RevealDeckSchema = z.enum(['playful', 'flirty_spicy', 'deep']);
export const ReportReasonSchema = z.enum([
  'fake_profile',
  'inappropriate_media',
  'spam_or_scam',
  'harassment',
]);

export const QuizInputSchema = z.object({
  mode: QuizModeSchema,
  templateId: z.string().max(64).nullable().optional(),
  questionText: z.string().trim().min(5).max(160),
  options: z.tuple([
    z.string().trim().min(2).max(100),
    z.string().trim().min(2).max(100),
    z.string().trim().min(2).max(100),
  ]),
  correctIndex: z.number().int().min(0).max(2),
});

export const PromptAnswerSchema = z.object({
  promptId: z.string().min(1).max(64),
  answerText: z.string().trim().min(3).max(200),
});

export const OnboardingSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  birthYear: z
    .number()
    .int()
    .min(CURRENT_YEAR - LIMITS.MAX_AGE)
    .max(CURRENT_YEAR - LIMITS.MIN_AGE),
  confirmedAdult: z.literal(true),
  gender: GenderSchema,
  seekingGender: SeekingGenderSchema,
  city: z.string().trim().min(2).max(60),
  bioShort: z.string().trim().max(220).default(''),
  interestTags: z.array(z.string().trim().min(1).max(40)).min(2).max(8),
  promptAnswers: z.array(PromptAnswerSchema).max(3).default([]),
  photoVisibility: PhotoVisibilitySchema,
  quiz: QuizInputSchema,
});

export const InteractionInputSchema = z.object({
  targetUserId: z.string().uuid(),
  action: z.enum(['pass', 'quiz_guess', 'gold_intro']),
  guessedIndex: z.number().int().min(0).max(2).optional(),
  introText: z.string().trim().max(220).optional(),
});

export const StartRevealGameSchema = z.object({
  matchId: z.string().uuid(),
  deckCategory: RevealDeckSchema,
});

export const SubmitRevealAnswerSchema = z.object({
  sessionId: z.string().uuid(),
  answerText: z.string().trim().min(2).max(400),
});

export const ReportUserSchema = z.object({
  targetUserId: z.string().uuid(),
  reason: ReportReasonSchema,
  details: z.string().trim().max(300).optional(),
});

export const CreateInvoiceSchema = z.object({
  sku: z.enum([
    'single_reveal_75',
    'vip_1w_150',
    'vip_1m_380',
    'vip_3m_890',
    'gold_1x_50',
    'gold_5x_180',
    'boost_1x_90',
    'boost_3x_220',
  ]),
  targetInteractionId: z.string().uuid().optional(),
});

export type OnboardingInput = z.infer<typeof OnboardingSchema>;
export type InteractionInput = z.infer<typeof InteractionInputSchema>;
export type StartRevealGameInput = z.infer<typeof StartRevealGameSchema>;
export type SubmitRevealAnswerInput = z.infer<typeof SubmitRevealAnswerSchema>;
export type ReportUserInput = z.infer<typeof ReportUserSchema>;
export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;
