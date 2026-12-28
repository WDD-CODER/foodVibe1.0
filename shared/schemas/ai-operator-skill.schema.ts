import { z } from 'zod';

import { OPERATOR_READ_TYPES } from './ai-operator.schema';

// Plan 1013: the header of a skill file (`server/operator/skills/<id>.md`) and the arguments of the skill tools.

export const OPERATOR_SKILL_BODY_MAX_LINES = 40;
export const OPERATOR_MAX_SKILLS_PER_TURN = 2;

export const OPERATOR_KEY_FAMILIES = [
  'unit', 'ingredientCategory', 'allergen', 'sectionCategory', 'prepCategory', 'label', 'eventType', 'menuType',
  'wasteReason',
] as const;

const HEBREW = /[\u0590-\u05FF]/;

const skillSlotSchema = z.strictObject({
  name: z.string().min(1).max(40),
  required: z.boolean(),
  resolver: z.string().min(1).max(40).optional(),
});

export const operatorSkillSchema = z.strictObject({
  id: z.string().regex(/^[a-z]+(-[a-z]+)*$/).max(40),
  title: z.string().min(1).max(80),
  version: z.number().int().positive(),
  useWhen: z.array(z.string().min(1).max(90)).min(2).max(8),
  actions: z.array(z.string().min(1).max(40)).min(1),
  tools: z.array(z.string().min(1).max(40)).min(1),
  slots: z.array(skillSlotSchema),
  processes: z.array(z.string().regex(/^P\d+$/)).optional(),
}).refine(({ useWhen }) => useWhen.some(p => HEBREW.test(p)) && useWhen.some(p => !HEBREW.test(p)), {
  message: 'useWhen needs a Hebrew and an English phrase',
  path: ['useWhen'],
}).refine(({ tools }) => new Set(tools).size === tools.length, {
  message: 'a tool is named once',
  path: ['tools'],
}).refine(({ slots, tools }) => slots.every(slot => slot.resolver === undefined || tools.includes(slot.resolver)), {
  message: 'the resolver of a slot is a tool of the skill',
  path: ['slots'],
});

export const loadSkillArgsSchema = z.strictObject({
  id: z.string().min(1).max(40),
});

export const resolveWeekdaysArgsSchema = z.strictObject({
  text: z.string().min(1).max(200),
});

export const resolveKeyArgsSchema = z.strictObject({
  family: z.enum(OPERATOR_KEY_FAMILIES),
  text: z.string().trim().min(1).max(80),
});

export const resolveItemArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_READ_TYPES),
  name: z.string().trim().min(1).max(120),
});

export type OperatorSkill = z.infer<typeof operatorSkillSchema>;
export type OperatorKeyFamily = (typeof OPERATOR_KEY_FAMILIES)[number];
