// The two agreements, in one place. The signed Word versions say the same thing.
// If the rules change: edit here, edit the Word files, and raise agreementVersion in config.js and in the settings table.
import { CONFIG, money, product } from './config.js';
const C = CONFIG, H = `${C.cancelNoticeHours} hours`, pct = (C.feeBps / 100).toFixed(1) + '%';
export const feeFor = (pay) => Math.round(pay * C.feeBps / 10000);
export const weekText = C.rebookDays ? `within ${C.rebookDays} days of the lesson` : 'in the same week, Monday to Sunday';
const row = (a, b) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`;
const tbl = (h, rows) => `<div class="scroll"><table class="tbl"><thead><tr><th>${h[0]}</th><th>${h[1]}</th></tr></thead><tbody>${rows.map(r => row(...r)).join('')}</tbody></table></div>`;
export const AGREEMENTS = {
  student: {
    title: 'Student and Parent Agreement',
    html: () => `<p>When you book a lesson, your teacher holds that time for you and turns other students away. Our teachers sign a matching agreement.</p>
      <h4>If you need to cancel</h4>${tbl(['What happens', 'What it means for you'], [
        [`${H} or more before the lesson`, `Choose a new time ${weekText}, and there is no charge. If you do not, you are charged for the lesson.`],
        [`Less than ${H} before`, 'You are charged for the lesson.'],
        [`You do not attend, or arrive more than ${C.lateMinutes} minutes late`, 'You are charged for the lesson.']])}
      <ul><li>Charged means the lesson counts as used. It is not refunded or returned to your package.</li><li>Each lesson can be rescheduled once.</li>
      <li>If your teacher has no suitable time, choose another teacher at the same price. If no teacher at that price is open, you may use the following week.</li></ul>
      <h4>If your teacher cancels or misses a lesson</h4>${tbl(['What happens', 'What you receive'], [
        ['Your teacher cancels', 'A new time, another teacher, or the lesson back in your account.'],
        [`Your teacher misses the lesson, or arrives more than ${C.lateMinutes} minutes late`, 'The lesson back, plus one free 25-minute lesson.'],
        ['Your teacher is sick or has an emergency', `A new time within ${C.sickRebookDays} days, another teacher, or the lesson back.`]])}
      <h4>Group classes</h4><p>Classes are held no matter how many students attend. With ${H} notice you may move to another drop-in class in the same week at the same price. Otherwise that class is charged.</p>
      <h4>If you disagree</h4><p>Send a report from your account within ${C.issueHours} hours of the lesson. The school reviews it and replies.</p>`,
  },
  teacher: {
    title: 'Teacher Commitment Agreement',
    html: () => `<p>Students plan their week around you. These rules apply to demos, one-to-one lessons and group classes. Students sign a matching agreement.</p>
      <h4>If you need to cancel</h4>${tbl(['What happens', 'What it means for you'], [
        [`${H} or more before the lesson`, `If the lesson is rescheduled ${weekText}, there is no fee. If it is not, the Schedule Disruption Fee applies.`],
        [`Less than ${H} before`, 'You are not paid for that lesson and the fee applies, even if the lesson is rescheduled.'],
        [`You miss the lesson, or arrive more than ${C.lateMinutes} minutes late`, 'You are not paid for that lesson, and you teach the student one free 25-minute lesson. No fee is added.']])}
      <h4>The Schedule Disruption Fee</h4><p>The fee is ${pct} of your pay for the lesson: ${['team_50', 'team_25', 'team_demo'].map(c => { const p = product(c); return `${money(feeFor(p.teacherPay))} for ${p.kind === 'demo' ? 'a demo' : p.minutes + ' minutes'}`; }).join(', ')}. It matches what the school pays to process one $16 lesson. Fees are listed on your pay page and taken from your next payment.</p>
      <h4>Sick days and emergencies</h4><p>You have ${C.sickDays} sick days every 3 months. A sick day covers all of your lessons that day: no pay, no fee, and no free lesson to teach. Tell the school before the lesson begins. The school may also excuse a serious emergency, such as a typhoon or a power failure.</p>
      <h4>When a student cancels late or does not attend</h4><p>You are paid in full. If a student does not attend, wait in the lesson room for ${C.lateMinutes} minutes.</p>
      <h4>Group classes and your profile</h4><p>Classes are held no matter how many students attend. If you miss one, you teach one free 25-minute session for the group. The school approves your name, photo, video and biography, and every later change, before it is public.</p>
      <h4>If you disagree</h4><p>Send a report from your account within ${C.issueHours} hours of the lesson. The school replies before any fee is taken.</p>`,
  },
};
