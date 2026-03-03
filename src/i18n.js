/**
 * Bilingual strings (EN + AR).
 * Access via t('key', 'en') or t('key', 'ar').
 */

const strings = {
  findingOpponent: {
    en: 'Finding an opponent from another country…',
    ar: 'البحث عن خصم من بلد آخر…',
  },
  playAnyone: {
    en: 'Play Anyone',
    ar: 'العب مع أي شخص',
  },
  cancel: { en: 'Cancel', ar: 'إلغاء' },
  tapToRoll: {
    en: 'Tap to roll',
    ar: 'اضغط للرمي',
  },
  noMoves: {
    en: 'No moves available',
    ar: 'لا تحركات متاحة',
  },
  opponentDisconnected: {
    en: 'Opponent disconnected. Waiting…',
    ar: 'انقطع الاتصال. في الانتظار…',
  },
  youWon: { en: 'You won!', ar: 'لقد فزت!' },
  youLost: { en: 'You lost.', ar: 'لقد خسرت.' },
  opponentLeft: { en: 'Opponent left', ar: 'غادر الخصم' },
  rematch: { en: 'Rematch', ar: 'مباراة أخرى' },
  home: { en: 'Home', ar: 'الرئيسية' },
  borneOff: { en: 'Borne off', ar: 'خارج' },
};

export function t(key, lang = 'en') {
  return strings[key]?.[lang] ?? strings[key]?.en ?? key;
}
