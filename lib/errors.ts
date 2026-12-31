const MESSAGES = {
  bad_request: [400, "Something in that request wasn't right. Please try again."],
  invalid_goal: [400, "Please check your goal."],
  own_goal: [403, "You can't vote on your own goal."],
  forbidden: [403, "That request was blocked. Please reload the page."],
  goal_unavailable: [404, "This goal is no longer available."],
  no_goal: [404, "We couldn't find a goal for this browser."],
  bad_link: [404, "This link isn't valid. The goal may have been deleted."],
  already_voted: [409, "You've already voted on this goal."],
  already_posted: [409, "You've already posted your goal for this year."],
  already_done: [409, "This goal is already marked as done."],
  own_confirmation: [403, "You can't confirm your own goal. Send this link to someone you trust."],
  link_used: [410, "This link has already been used."],
  voting_closed: [410, "Voting has closed."],
  posting_closed: [410, "Posting has closed. The results are in."],
  rate_limited: [429, "That's a lot in a short time. Please wait a little and try again."],
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export class AppError extends Error {
  status: number;
  constructor(public code: ErrorCode, message?: string) {
    super(message ?? MESSAGES[code][1]);
    this.status = MESSAGES[code][0];
  }
}

export const isErrorCode = (s: string): s is ErrorCode => Object.hasOwn(MESSAGES, s);
