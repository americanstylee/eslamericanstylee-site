// ESL American Stylee booking platform: every setting that might change lives here.
// Change a value, save, redeploy. Nothing else needs touching for routine changes.

export const CONFIG = {
  // 'auto' = live backend on the real domain once the keys below are filled in, sample data everywhere else.
  // 'demo' = always sample data (stored only in this browser). 'live' = always the real backend.
  mode: 'auto',
  liveHosts: ['eslamericanstylee.net', 'www.eslamericanstylee.net'],

  brand: 'ESL American Stylee',
  motto: 'Say what you mean, mean what you say, and do what you say.',
  comUrl: 'https://eslamericanstylee.com/',
  netUrl: 'https://eslamericanstylee.net/',
  supportEmail: 'americanstylee@eslamericanstylee.com',
  whatsapp: 'https://wa.me/12088905758',

  // Backend keys (all three are public by design; secrets never go in this file).
  supabaseUrl: '',          // e.g. https://abcdxyz.supabase.co
  supabaseAnonKey: '',      // Project settings > API > anon public key
  turnstileSiteKey: '',     // Cloudflare Turnstile site key (bot check on sign up, log in, password reset)
  paypalClientId: '',       // PayPal Live app Client ID for the ESL American Stylee PayPal account
  supabaseJs: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',

  // Booking rules. Keep these in step with the matching values in supabase/schema.sql (table settings).
  minNoticeHours: 12,       // no bookings closer than this
  cancelNoticeHours: 12,    // cancel or move before this point; later is charged
  rebookDays: null,         // null = a canceled lesson must move within the same week, Monday to Sunday. 7 = within 7 days of the lesson
  movesPerLesson: 1,        // how many times a student may move one lesson
  lateMinutes: 15,          // later than this counts as missed, for both sides
  feeBps: 1610,             // Schedule Disruption Fee: 16.1% of the teacher's pay for the lesson. 0 switches it off
  sickDays: 2,              // per teacher, every calendar quarter
  sickRebookDays: 14,
  issueHours: 48,           // reports close this long after the lesson
  inviteDays: 7,            // a teacher access code lasts this long
  agreementVersion: '2026-12-20',
  slotStepMinutes: 30,      // start times offered every 30 minutes
  bookingWindowDays: 28,    // how far ahead students can book
  holdMinutes: 15,          // an unpaid slot is held this long while the student pays

  // What students can buy. Prices in US cents. teacherPay is what the teacher earns per lesson taught.
  // The database table products is the real price list once live; this copy is for display and sample mode.
  products: [
    { code: 'founder_demo',   tier: 'founder', kind: 'demo',    minutes: 60, lessons: 1,  price: 500,   teacherPay: 0,   label: 'Demo lesson',        note: 'One per student' },
    { code: 'founder_single', tier: 'founder', kind: 'lesson',  minutes: 50, lessons: 1,  price: 3800,  teacherPay: 0,   label: 'Single lesson' },
    { code: 'founder_pack6',  tier: 'founder', kind: 'package', minutes: 50, lessons: 6,  price: 18000, teacherPay: 0,   label: '6-lesson package',  note: '$30 a lesson' },
    { code: 'founder_pack12', tier: 'founder', kind: 'package', minutes: 50, lessons: 12, price: 30000, teacherPay: 0,   label: '12-lesson package', note: '$25 a lesson, best value' },
    { code: 'team_demo',      tier: 'team',    kind: 'demo',    minutes: 60, lessons: 1,  price: 500,   teacherPay: 250, label: 'Demo lesson',        note: 'One per student' },
    { code: 'team_25',        tier: 'team',    kind: 'lesson',  minutes: 25, lessons: 1,  price: 800,   teacherPay: 400, label: '25-minute lesson' },
    { code: 'founder_free25', tier: 'founder', kind: 'makeup',  minutes: 25, lessons: 1,  price: 0,     teacherPay: 0,   label: 'Free 25-minute lesson' },
    { code: 'team_free25',    tier: 'team',    kind: 'makeup',  minutes: 25, lessons: 1,  price: 0,     teacherPay: 0,   label: 'Free 25-minute lesson' },
    { code: 'team_50',        tier: 'team',    kind: 'lesson',  minutes: 50, lessons: 1,  price: 1600,  teacherPay: 800, label: '50-minute lesson' },
  ],

  // Group classes. PROPOSED numbers for Alex to confirm; the database table settings holds the live copy.
  groups: {
    proposed: true,            // shows a "Proposed price" tag until Alex confirms; set to false at launch
    maxStudents: 12,
    minutes: 50,
    dropinPrice: 600,          // per student, one class
    coursePricePerClass: 500,  // per student per class in a course (8 weeks = $40)
    courseWeeks: 8,
    teacherPayPerClass: 800,   // per class taught
    teacherPayPerStudent: 100, // plus this per enrolled student
    audiences: ['Kids 6 to 9', 'Kids 10 to 12', 'Teens 13 to 17', 'Adults: conversation', 'Adults: business'],
  },

  // Filters on the Find a teacher page and checkboxes in the teacher profile editor.
  specialties: ['Young learners', 'Conversation', 'Business English', 'Presentations', 'Pronunciation', 'Test prep', 'KET and PET', 'IELTS'],
  ageGroups: ['4 to 6', '7 to 9', '10 to 12', '13 to 15', '16 to 17', 'Adult'],
  levels: ['Beginner', 'Elementary', 'Pre-intermediate', 'Intermediate', 'Upper intermediate', 'Advanced', 'Not sure'],
};

export function isLive() {
  if (CONFIG.mode === 'demo') return false;
  const keys = CONFIG.supabaseUrl && CONFIG.supabaseAnonKey;
  if (CONFIG.mode === 'live') return !!keys;
  return !!keys && CONFIG.liveHosts.includes(location.hostname);
}

export function money(cents) {
  const d = cents / 100;
  return '$' + (Number.isInteger(d) ? d.toString() : d.toFixed(2));
}

export function productsFor(tier) {
  return CONFIG.products.filter(p => p.tier === tier);
}

export function product(code) {
  return CONFIG.products.find(p => p.code === code);
}
