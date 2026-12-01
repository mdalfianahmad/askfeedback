// Fixed test data shared by every test layer (TESTING.md section 4).
// Home items copy board B1; the event's questions copy board B5.
// Tests never invent different fixture names for the same thing.

/** Default test instant: 1 Dec 2026, 7:30 pm SGT. */
export const TEST_NOW_ISO = '2026-12-01T11:30:00Z';
export const TEST_NOW = Date.parse(TEST_NOW_ISO);

/** Workspace key fixture from the PRD (test data, not a secret). */
export const KEY_DISPLAY = 'K7QM-4TX9-WR2D-8HNB';
export const KEY_NORMALISED = 'K7QM4TX9WR2D8HNB';

export type FixtureQuestionType = 'short' | 'paragraph' | 'multiple_choice' | 'checkboxes';

export interface FixtureQuestion {
  id: string;
  text: string;
  type: FixtureQuestionType;
  required: boolean;
  options: string[];
}

export interface FixtureHomeItem {
  id: string;
  kind: 'class' | 'event';
  name: string;
  code: string;
  status: 'open' | 'not_open';
  archived: boolean;
  sittingsCount: number;
  submissionsCount: number;
  questionCount: number;
  lastRunAt: number | null;
  /** The meta line exactly as board B1 prints it. */
  boardMeta: string;
  /** The status text exactly as board B1 prints it. */
  boardStatus: 'Open now' | 'Not open';
}

export const CLASS_CODE = 'MN4K7Q';
export const EVENT_CODE = 'RT8W3H';

/** The six Home items from board B1, in board order. */
export const homeItems: readonly FixtureHomeItem[] = [
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa1',
    kind: 'class',
    name: 'Contracts 101, Tuesday evening',
    code: CLASS_CODE,
    status: 'open',
    archived: false,
    sittingsCount: 6,
    submissionsCount: 84,
    questionCount: 0,
    lastRunAt: Date.parse('2026-11-25T11:00:00Z'),
    boardMeta: '6 sittings held. 84 questions logged. Last run 25 Nov 2026.',
    boardStatus: 'Open now',
  },
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa2',
    kind: 'class',
    name: 'Business Law, Thursday',
    code: 'HB3X9P',
    status: 'not_open',
    archived: false,
    sittingsCount: 4,
    submissionsCount: 51,
    questionCount: 0,
    // 25 Nov 18:30 UTC is 26 Nov 2:30 am SGT: the date must come out as 26 Nov.
    lastRunAt: Date.parse('2026-11-25T18:30:00Z'),
    boardMeta: '4 sittings held. 51 questions logged. Last run 26 Nov 2026.',
    boardStatus: 'Not open',
  },
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa3',
    kind: 'class',
    name: 'Introduction to Economics',
    code: 'Z2CV7D',
    status: 'not_open',
    archived: false,
    sittingsCount: 0,
    submissionsCount: 0,
    questionCount: 0,
    lastRunAt: null,
    boardMeta: 'New. No questions yet.',
    boardStatus: 'Not open',
  },
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa4',
    kind: 'event',
    name: 'Annual Community Dinner',
    code: EVENT_CODE,
    status: 'open',
    archived: false,
    sittingsCount: 2,
    submissionsCount: 38,
    // Board B1 says 6; board B5 shows five questions. Both boards are copied as drawn.
    questionCount: 6,
    lastRunAt: Date.parse('2026-11-20T12:00:00Z'),
    boardMeta: '6 feedback questions. 38 responses logged. Last run 20 Nov 2026.',
    boardStatus: 'Open now',
  },
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa5',
    kind: 'event',
    name: 'Open House 2026',
    code: 'QW5E8N',
    status: 'not_open',
    archived: false,
    sittingsCount: 1,
    submissionsCount: 112,
    questionCount: 5,
    lastRunAt: Date.parse('2026-11-08T02:00:00Z'),
    boardMeta: '5 feedback questions. 112 responses logged. Last run 8 Nov 2026.',
    boardStatus: 'Not open',
  },
  {
    id: 'it_aaaaaaaaaaaaaaaaaaa6',
    kind: 'event',
    name: 'Volunteer Training Day',
    code: 'KJ6T4M',
    status: 'not_open',
    archived: false,
    sittingsCount: 0,
    submissionsCount: 0,
    questionCount: 0,
    lastRunAt: null,
    boardMeta: 'New. Add your first question.',
    boardStatus: 'Not open',
  },
];

function itemByCode(code: string): FixtureHomeItem {
  const found = homeItems.find((i) => i.code === code);
  if (!found) throw new Error(`fixture ${code} missing`);
  return found;
}

/** Class fixture `MN4K7Q`. */
export const classFixture = itemByCode(CLASS_CODE);

/** The five builder questions from board B5, in board order. */
export const eventQuestions: readonly FixtureQuestion[] = [
  { id: 'fq_aaaaaaaaaaaaaaaaaaa1', text: 'What did you enjoy most about the evening?', type: 'paragraph', required: false, options: [] },
  {
    id: 'fq_aaaaaaaaaaaaaaaaaaa2',
    text: 'How did you hear about this event?',
    type: 'multiple_choice',
    required: true,
    options: ['Friend or family', 'Social media', 'Poster or flyer', 'Other'],
  },
  {
    id: 'fq_aaaaaaaaaaaaaaaaaaa3',
    text: 'Which parts did you attend?',
    type: 'checkboxes',
    required: false,
    options: ['Dinner', 'Performance', 'Silent auction'],
  },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa4', text: 'Anything we should change next time?', type: 'paragraph', required: false, options: [] },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa5', text: 'Your name (optional)', type: 'short', required: false, options: [] },
];

/** Event fixture `RT8W3H` with its form. */
export const eventFixture = {
  ...itemByCode(EVENT_CODE),
  form: {
    title: 'Annual Community Dinner',
    description: '',
    version: 1,
    questions: eventQuestions,
  },
} as const;
