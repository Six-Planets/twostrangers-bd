const SEVERE_PATTERNS = [
  /\b(fuck|f\*ck|fuk|shit|bitch|slut|whore|cunt|dick|cock|pussy|nude|nudes|porn|sex|rape|kill\s*yourself|kys)\b/i,
  /\b(magi|khanki|bessa|chod|chuda|chudi|chud|shala|bokachoda|madarchod|bahenchod|banchod|mc|bc|bal|bara|gud|dhon|nunu|heda)\b/i,
  /(মাগি|খানকি|বেশ্যা|চুদ|বোকাচোদা|মাদারচোদ|বাল|ধোন|গুদ)/i,
];

export function checkClientMessage(text: string): { allowed: boolean; warning?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { allowed: false };
  for (const pat of SEVERE_PATTERNS) {
    if (pat.test(trimmed)) {
      return {
        allowed: false,
        warning: 'Please remove abusive or explicit words before sending.',
      };
    }
  }
  return { allowed: true };
}
