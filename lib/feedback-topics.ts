export const FEEDBACK_TOPICS = [
  'feedback',
  'content_correction',
  'bug',
  'dua_request',
  'other',
] as const;

export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export const FEEDBACK_TOPIC_LABELS: Record<FeedbackTopic, string> = {
  feedback: 'General Feedback',
  content_correction: 'Content Correction',
  bug: 'Bug Report',
  dua_request: "Du'a Request",
  other: 'Other',
};
