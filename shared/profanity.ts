const BLOCKED_TERMS = [
  // Common Korean profanity / slurs (compact, practical launch baseline)
  '시발',
  '씨발',
  'ㅅㅂ',
  'ㅆㅂ',
  '병신',
  'ㅂㅅ',
  '지랄',
  'ㅈㄹ',
  '개새끼',
  '새끼',
  '미친놈',
  '미친년',
  '존나',
  'ㅈㄴ',
  '꺼져',
  '닥쳐',
  '창녀',
  '창남',
  '보지',
  '자지',
  '섹스',
  '느금',
  '니엄마',
  '애미',
  '애비',
  '장애인',
  '한남',
  '한녀',
  '일베',
  '메갈',
  // Common English profanity
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'nigger',
  'faggot',
  'slut',
  'whore',
  'dick',
  'pussy',
];

/**
 * Checks whether a nickname contains disallowed profanity/slurs (whitespace/punctuation normalized).
 */
export function containsProfanity(nickname: string): boolean {
  const normalized = nickname
    .toLowerCase()
    .replace(/[\s_.-]+/g, '');
  return BLOCKED_TERMS.some((term) => normalized.includes(term));
}
