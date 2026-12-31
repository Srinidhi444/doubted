import { GOAL_MAX, GOAL_MIN, NAME_MAX, NOTE_MAX } from "./config";

// A first line of defence, not a complete one: the report button covers what
// slips through. Patterns run on text that has had accents, lookalike digits
// and invisible characters removed.

export const clean = (s: string) =>
  s.normalize("NFKC").replace(/[\p{Cc}\p{Cf}\s]+/gu, (m) => (/\s/.test(m) ? " " : "")).trim();

const fold = (s: string) =>
  s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’‘]/g, "'");

const LEET: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i",
};
const unleet = (s: string) =>
  // Only inside words that also contain letters, so "5 books" stays as it is.
  s.replace(/\S*[a-z]\S*/g, (w) => w.replace(/[013457@$!](?=\S)/g, (c) => LEET[c]!));
const joinSpelledOut = (s: string) =>
  s.replace(/\b(?:[a-z][\s._*-]+){3,}[a-z]\b/g, (m) => m.replace(/[^a-z]/g, ""));

// "B.Com" and "M.Com" are degrees, not sites.
const LINK =
  /https?:|www\.|\b[a-z0-9-]+\.[a-z]{2,}\/|\b[a-z0-9-]{2,}\s?(?:\(dot\)|\[dot\]|\sdot\s)\s?(?:com|net|org|io)\b|\b(?![bm]\.com\b)[a-z0-9-]+\.(?:com|net|org|io|co|app|dev|gg|ly|xyz|info|biz|ai|link|site|online|shop|club|tv|me|in|uk|us)\b(?!')/;
const CONTACT =
  /[\w.+-]+\s?@\s?[\w-]+\.\w+|(?:^|[\s(:])@[a-z0-9_.]{2,}|\b(?:dm|whatsapp|follow|message) me\b|\b(?:add|call|text|ring|email|reach) me (?:on|at)\b|\bmy (?:insta(?:gram)?|ig|snap(?:chat)?|telegram|whatsapp|phone number|number) is\b|\b(?:insta(?:gram)?|ig|snap(?:chat)?|telegram|whatsapp|tiktok|discord)\s*[:=]/;

const SLUR =
  /\b(?:n+i+g+(?:e+r+|a+|a+h+|u+h+)s*|f+a+g+(?:g+o+t+|g+y+|o+t+)?s*|k+i+k+e+s*|s+p+i+c+s*|c+h+i+n+k+(?:s+|y+)?|g+o+o+k+s*|w+e+t+b+a+c+k+s*|p+a+k+i+s*|r+a+g+h+e+a+d+s*|t+o+w+e+l+h+e+a+d+s*|(?<!maine )c+o+o+n+s*|t+r+a+n+n+(?:y+|i+e+s*)|s+h+e+m+a+l+e+s*|d+y+k+e+s*|r+e+t+a+r+d+(?:s+|e+d+)?|bhangi|chamar|kaffir|kafir|gypp?o)\b/;
const SEXUAL =
  /\b(?:sex(?:ual|ually|y|ting)?|s3x|porn\w*|nudes?|naked|onlyfans|blow\s?jobs?|hand\s?jobs?|orgasms?|masturbat\w*|fap|cum(?!\s+laude)|cumming|cock|dicks?|penis|vagina|pussy|boobs?|tits|horny|hentai|anal|milfs?|threesomes?|orgy|orgies|fuck\w*|motherfuck\w*|hookers?|prostitut\w*|get laid|hook up with|lose my virginity|rap(?:e|ed|ing|ist)|bhench?od|behench?od|madarchod|chutiya|randi)\b/;
const SELF_HARM =
  /\b(?:suicid(?:e|al)|(?:kill|hang|shoot|drown|starve|hurt|harm|harming|hurting|killing|hanging) myself|cut(?:ting)? myself(?! off| some| loose| free)|self[\s-]?harm\w*|end(?:ing)? (?:my (?:own )?life|it all)|take my own life|stop living|not be alive|unalive)\b/;
const PERSON =
  "(?:you|u|him|her|them|everyone|everybody|someone|somebody|people|(?:my|his|her|their|the|your|a|an|all|every) (?:\\w+ )?(?:ex|boss|wife|husband|girlfriend|boyfriend|neighbou?rs?|teachers?|brothers?|sisters?|mom|mum|dad|parents?|mother|father|friends?|family|roommate|president|prime minister|coworkers?|colleagues?|classmates?|jews|muslims|christians|hindus|gays|blacks|whites|immigrants|women|men|cops?|police|man|woman|girl|boy|kids?|child(?:ren)?|person))";
const THREAT = new RegExp(
  `\\b(?:kill|murder|stab|strangle|assassinate|poison|bomb|behead|lynch|beat up|hurt|harm|attack|burn down) (?:off )?${PERSON}\\b|\\bshoot (?:up )?${PERSON}\\b(?!'s| portrait| photo| wedding| video| film)|\\b(?:shoot up|bomb|blow up|burn down|burn) (?:a|the|my|some|every) (?:\\w+ )?(?:school|college|university|building|house|home|office|airport|church|mosque|temple|synagogue|train|station|hospital|city|embassy|mall)\\b|\\bmass shooting\\b|\\bi(?:'ll| will) (?:find|hunt) (?:you|him|her|them)(?: down)?\\b`,
);

function hasPhoneNumber(s: string): boolean {
  for (const m of s.matchAll(/\+?\d[\d\s().-]{5,}\d/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (/0{5,}$/.test(digits)) continue; // "save 100 000 000"
    if (digits.length >= 9 || (m[0].startsWith("+") && digits.length >= 7)) return true;
  }
  return false;
}

/** Returns why the text can't be published, or null if it can. */
export function findProblem(text: string): string | null {
  const plain = fold(text);
  if (LINK.test(plain.replace(/\basp\.net\b/g, ""))) return "Please remove the link. Goals are plain text only.";
  if (CONTACT.test(plain) || hasPhoneNumber(plain))
    return "Please remove contact details. Goals are public.";
  return findUnsafe(text);
}

function findUnsafe(text: string): string | null {
  const plain = fold(text);
  const forms = [plain, unleet(plain), joinSpelledOut(unleet(plain))];
  const hits = (re: RegExp) => forms.some((f) => re.test(f));
  if (hits(SELF_HARM))
    return "We can't put this to a public vote. If you're having a hard time, you can find someone to talk to at findahelpline.com.";
  if (hits(SLUR)) return "That includes language we don't allow. Please reword it.";
  if (hits(SEXUAL)) return "Please keep it clean. Sexual or explicit goals aren't allowed.";
  if (hits(THREAT)) return "Goals can't threaten or describe hurting anyone.";
  return null;
}

type Checked = { ok: true; value: string } | { ok: false; message: string };

export function checkGoal(input: unknown): Checked {
  if (typeof input !== "string") return { ok: false, message: "Write a goal first." };
  const value = clean(input);
  const length = [...value].length;
  if (length === 0) return { ok: false, message: "Write a goal first." };
  if (length < GOAL_MIN || !/\p{L}/u.test(value))
    return { ok: false, message: "Say a little more about your goal." };
  if (length > GOAL_MAX) return { ok: false, message: `Keep it to ${GOAL_MAX} characters.` };
  const problem = findProblem(value);
  return problem ? { ok: false, message: problem } : { ok: true, value };
}

export function checkName(input: unknown): Checked {
  const value = typeof input === "string" ? clean(input) : "";
  if (value === "") return { ok: false, message: "Add your first name or a nickname." };
  if ([...value].length > NAME_MAX)
    return { ok: false, message: `Keep your name to ${NAME_MAX} characters.` };
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}'’._ -]*$/u.test(value) || !/\p{L}/u.test(value) || findProblem(value))
    return { ok: false, message: "Use a first name or nickname, without links or symbols." };
  return { ok: true, value };
}

/** Proof is private to one person, so links and contact details are fine. */
export function checkNote(input: unknown): Checked {
  if (input == null || input === "") return { ok: true, value: "" };
  if (typeof input !== "string") return { ok: false, message: "Please check your note." };
  const value = clean(input);
  if ([...value].length > NOTE_MAX)
    return { ok: false, message: `Keep the note to ${NOTE_MAX} characters.` };
  const problem = value && findUnsafe(value);
  return problem ? { ok: false, message: problem } : { ok: true, value };
}

export function checkProofUrl(input: unknown): Checked {
  if (input == null || (typeof input === "string" && input.trim() === "")) return { ok: true, value: "" };
  const bad = { ok: false, message: "Use a full link that starts with https://" } as const;
  if (typeof input !== "string" || !URL.canParse(input.trim())) return bad;
  const url = new URL(input.trim());
  if (url.protocol !== "https:" || url.username || url.password || url.href.length > 500) return bad;
  return { ok: true, value: url.href };
}
