// Supabase Edge Function "paypal": creates and captures PayPal orders on the server, so the price
// always comes from the database and a booking is only confirmed after PayPal says the money arrived.
//
// Deploy:  supabase functions deploy paypal
// Secrets: supabase secrets set PAYPAL_CLIENT_ID=... PAYPAL_SECRET=... PAYPAL_ENV=live
//          (use PAYPAL_ENV=sandbox with sandbox keys while testing)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const PAYPAL_API = Deno.env.get('PAYPAL_ENV') === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
const ALLOWED_ORIGINS = ['https://eslamericanstylee.net', 'https://www.eslamericanstylee.net'];

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

async function paypalToken(): Promise<string> {
  const id = Deno.env.get('PAYPAL_CLIENT_ID')!, secret = Deno.env.get('PAYPAL_SECRET')!;
  const r = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(`${id}:${secret}`), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('PayPal sign in failed');
  return (await r.json()).access_token;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: 'Please log in first.' }, 401, origin);

  let body: Record<string, string>;
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400, origin); }

  try {
    if (body.action === 'create') {
      let productCode: string, teacherId: string, bookingId: string | null = null, enrollmentId: string | null = null, amount: number;
      if (body.enrollmentId) {
        const { data: e } = await admin.from('enrollments').select('*, group_classes(teacher_id)').eq('id', body.enrollmentId).single();
        if (!e || e.student_id !== user.id) return json({ error: 'Booking not found.' }, 404, origin);
        if (e.status !== 'held' || new Date(e.hold_until).getTime() < Date.now()) return json({ error: 'This hold expired. Please book the class again.' }, 409, origin);
        productCode = 'group'; teacherId = e.group_classes.teacher_id; enrollmentId = e.id; amount = e.price_cents;
      } else if (body.bookingId) {
        const { data: b } = await admin.from('bookings').select('*').eq('id', body.bookingId).single();
        if (!b || b.student_id !== user.id) return json({ error: 'Booking not found.' }, 404, origin);
        if (b.status !== 'held' || new Date(b.hold_until).getTime() < Date.now()) return json({ error: 'This hold expired. Please pick the time again.' }, 409, origin);
        productCode = b.product_code; teacherId = b.teacher_id; bookingId = b.id; amount = b.price_cents;
      } else {
        const { data: p } = await admin.from('products').select('*').eq('code', body.productCode).eq('active', true).single();
        const { data: t } = await admin.from('teachers').select('id,tier,status').eq('id', body.teacherId).single();
        if (!p || p.kind !== 'package' || !t || t.status !== 'published' || t.tier !== p.tier) return json({ error: 'That package is not available.' }, 400, origin);
        productCode = p.code; teacherId = t.id; amount = p.price_cents;
      }
      const { data: order, error } = await admin.from('orders')
        .insert({ buyer_id: user.id, product_code: productCode, teacher_id: teacherId, booking_id: bookingId, enrollment_id: enrollmentId, amount_cents: amount })
        .select().single();
      if (error) throw error;
      const token = await paypalToken();
      const r = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': order.id },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{ reference_id: order.id, custom_id: order.id, description: `ESL American Stylee: ${productCode}`,
            amount: { currency_code: 'USD', value: dollars(amount) } }],
        }),
      });
      const pp = await r.json();
      if (!r.ok) throw new Error('PayPal order failed');
      await admin.from('orders').update({ paypal_order_id: pp.id }).eq('id', order.id);
      return json({ paypalOrderId: pp.id }, 200, origin);
    }

    if (body.action === 'capture') {
      const { data: order } = await admin.from('orders').select('*').eq('paypal_order_id', body.paypalOrderId).single();
      if (!order || order.buyer_id !== user.id) return json({ error: 'Order not found.' }, 404, origin);
      if (order.status === 'paid') return json({ result: 'already' }, 200, origin);
      const token = await paypalToken();
      const r = await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(body.paypalOrderId)}/capture`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': 'cap-' + order.id },
      });
      const pp = await r.json();
      const cap = pp?.purchase_units?.[0]?.payments?.captures?.[0];
      const paidCents = cap ? Math.round(parseFloat(cap.amount.value) * 100) : 0;
      if (!r.ok || pp.status !== 'COMPLETED' || !cap || cap.amount.currency_code !== 'USD' || paidCents !== order.amount_cents) {
        await admin.from('orders').update({ status: 'failed' }).eq('id', order.id);
        return json({ error: 'The payment did not complete. You have not been charged twice; please try again.' }, 402, origin);
      }
      const { data: result, error } = await admin.rpc('confirm_paid_order', { p_order: order.id, p_capture: cap.id });
      if (error) throw error;
      return json({ result }, 200, origin);
    }

    return json({ error: 'Unknown action' }, 400, origin);
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong with the payment. Please contact us.' }, 500, origin);
  }
});
