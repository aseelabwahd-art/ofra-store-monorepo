// For hosts without CORS middleware, wrap the full router (including products).
export async function withStoreCors(request, origins, dispatch) {
  const origin = request.headers.get('origin');
  if (origin && (!origins.includes(origin) || origin === 'null')) {
    return new Response(null, {status:403, headers:{Vary:'Origin'}});
  }
  const preflight = request.method === 'OPTIONS';
  let response;
  try {
    response = preflight ? new Response(null, {status:204}) : await dispatch();
  } catch {
    response = Response.json({ok:false,error:'unavailable'}, {status:503});
  }
  const headers = new Headers(response.headers);
  headers.append('Vary','Origin');
  if (origin) headers.set('Access-Control-Allow-Origin',origin);
  if (preflight) {
    headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, apikey');
    headers.set('Access-Control-Max-Age','600');
  }
  return new Response(response.body, {status:response.status,headers});
}

// Mount before the existing Worker router, inside its CORS/error middleware.
// authenticate verifies the session and returns a Supabase client (sessionDb)
// scoped to that user's JWT. Never call the account RPC with a service key.
// Legacy adapters may supply a verifiedEmail, or a trusted customerId and
// verified phone. Never derive these fields from a request or user_metadata.
export async function storefrontRoute(request, {db, authenticate, supabaseUrl}) {
  // The hosting Worker must answer preflight before dispatching routes.
  if (request.method === 'OPTIONS') return null;
  const {pathname} = new URL(request.url);
  const json = (body, status = 200) => Response.json(body, {
    status, headers: {'Cache-Control': 'private, no-store'}
  });
  const rows = async query => {
    const {data, error} = await query;
    if (error) throw error;
    return data;
  };
  if (pathname === '/api/orders' || pathname === '/api/orders/') {
    if (request.method !== 'POST') return json({ok:false,error:'method'},405);
    return submitOrder(request, db, supabaseUrl, json);
  }
  if (pathname === '/api/newsletter' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return json({ok:false, error:'بريد غير صالح'}, 400);
    }
    await rows(db.from('ofra_newsletter').upsert({email}, {onConflict:'email', ignoreDuplicates:true}));
    return json({ok:true});
  }
  if (pathname !== '/api/account' || request.method !== 'GET') return null;
  const identity = await authenticate(request);
  if (identity?.sessionDb) return json(await rows(identity.sessionDb.rpc('ofra_my_account')));
  const email = identity?.verifiedEmail?.trim().toLowerCase();
  let customer;
  if (!email) {
    if (!identity?.customerId || !identity.phone) return json({ok:false,error:'يلزم تسجيل الدخول'},401);
    customer = await rows(db.from('customers').select('id,email,phone')
      .eq('id', identity.customerId).eq('phone', identity.phone).maybeSingle());
    if (!customer) return json({ok:false,error:'تعذر تحديد الحساب'},403);
  }
  async function allPages(query) {
    const result = [];
    const seen = new Set();
    for (let offset = 0; ; offset += 500) {
      const page = await rows(query().order('id').range(offset, offset + 499));
      const previous = seen.size;
      for (const row of page) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        result.push(row);
      }
      if (page.length < 500 || seen.size === previous) return result;
    }
  }
  const [orders,addresses] = await Promise.all([
    allPages(() => db.from('orders').select('id,order_number,order_status,created_at')
      .is('buyer_id',null)
      .eq(email ? 'customer_email' : 'customer_phone', email || customer.phone).order('created_at',{ascending:false})),
    customer ? allPages(() => db.from('customer_addresses').select('id,governorate,city,street,full_address')
      .eq('customer_id', customer.id)) : []
  ]);
  return json({ok:true,email:email || customer.email,orders,addresses});
}

// Include these columns in the existing GET /api/products query and response mapper.
export const sectionProductFields = 'tags,home_section_ids,sales_count,views_count,created_at,brand_id,category_id,variants,gallery_images,description_images,manage_stock,tag_slug';

const orderGovernorates = new Set([
  'أمانة العاصمة','صنعاء','عدن','تعز','إب','الحديدة','حضرموت','ذمار','مأرب',
  'عمران','صعدة','الضالع','لحج','أبين','شبوة','المهرة','الجوف','ريمة','المحويت','حجة',
]);

function receiptKey(reference, supabaseUrl) {
  if (typeof reference !== 'string') return null;

  let encodedPath;
  if (reference.startsWith('receipts/')) {
    encodedPath = reference;
  } else {
    let project;
    let receipt;
    try {
      project = new URL(supabaseUrl);
      receipt = new URL(reference);
    } catch {
      return null;
    }
    const prefix = '/storage/v1/object/authenticated/payment-receipts/';
    if (receipt.origin !== project.origin || receipt.username || receipt.password ||
        receipt.search || receipt.hash || !receipt.pathname.startsWith(prefix)) return null;
    encodedPath = receipt.pathname.slice(prefix.length);
  }

  let path;
  try {
    path = decodeURIComponent(encodedPath);
  } catch {
    return null;
  }
  const match = /^receipts\/([\p{L}\p{M}\p{N}_.-]{1,128})\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$/iu.exec(path);
  if (!match || match[1] === '.' || match[1] === '..') return null;
  return path;
}

// db is a server-only service client. Never set its session from request headers.
async function submitOrder(request, db, supabaseUrl, json) {
  const fail = (error, status = 422, message) => json({
    ok:false,
    error,
    ...(message ? {message} : {}),
  }, status);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content_type',415);
  const body = await request.json().catch(() => null);
  const address = body?.shipping_address;
  if (!address || typeof address !== 'object' || Array.isArray(address) ||
      !Array.isArray(body.items) || !body.items.length || body.items.length > 100) return fail('invalid_order');
  if (typeof body.customer_name !== 'string' || typeof body.customer_phone !== 'string' ||
      typeof address.full_address !== 'string' || typeof address.governorate !== 'string' ||
      Object.keys(address).some(k => !['governorate','city','full_address','account_ticket',
        'shipping_zone_id','shipping_zone_name'].includes(k)) ||
      body.items.some(item => !item || typeof item !== 'object' ||
        Object.keys(item).some(k => !['product_id','variant_id','variant_name','quantity',
          'name_ar','unit_price_yer','total_price_yer'].includes(k)))) return fail('invalid_order');
  const allowed = new Set(['customer_name','customer_email','customer_phone','customer_note','phone','email',
    'shipping_address','governorate','address_details','currency','currency_code','payment_method',
    'receipt_url','payment_receipt_url','coupon_code','items','subtotal_yer','discount_yer','shipping_yer','total_yer']);
  if (Object.keys(body).some(key => !allowed.has(key))) return fail('invalid_order');
  for (const [key,value] of Object.entries({phone:body.customer_phone, email:body.customer_email,
      receipt_url:body.payment_receipt_url, currency:body.currency_code,
      governorate:address.governorate,address_details:address.full_address})) {
    if (key in body && body[key] !== value) return fail('invalid_order');
  }
  if (!orderGovernorates.has(address.governorate.trim())) return fail('invalid_order');
  const authorization = request.headers.get('authorization');
  const hasTicket = Object.hasOwn(address, 'account_ticket');
  let buyer = null;
  if (authorization !== null || hasTicket) {
    const token = /^Bearer (\S+)$/i.exec(authorization || '')?.[1];
    if (!token || !hasTicket || typeof address.account_ticket !== 'string' || !address.account_ticket) {
      return fail('invalid_ticket',401);
    }
    let authResult;
    try {
      authResult = await db.auth.getUser(token);
    } catch {
      return fail('invalid_session',401);
    }
    if (!authResult || typeof authResult !== 'object') return fail('invalid_session',401);
    const {data,error} = authResult;
    if (error || !data?.user?.id) return fail('invalid_session',401);
    buyer = data.user.id;
  }
  if (body.payment_method === 'cod' &&
      !['صنعاء','أمانة العاصمة'].includes(address.governorate.trim())) {
    return fail('cod_unavailable');
  }
  if (body.payment_method !== 'cod') {
    if (!supabaseUrl) return fail('configuration',503);
    const path = receiptKey(body.payment_receipt_url, supabaseUrl);
    if (!path) return fail('invalid_receipt');
    body.payment_receipt_url = path;
  }
  let result;
  try {
    result = await db.rpc('ofra_submit_order', {payload:body, verified_buyer:buyer});
  } catch {
    return fail('checkout_unavailable',503);
  }
  if (!result || typeof result !== 'object') return fail('checkout_unavailable',503);
  const {data,error} = result;
  if (error) {
    const known = ['invalid_ticket','invalid_order','invalid_receipt','cod_unavailable','invalid_quantity','invalid_coupon',
      'invalid_variant','invalid_product','insufficient_stock','price_changed','total_changed'];
    if (known.includes(error.message)) {
      const message = error.message === 'invalid_variant'
        ? 'تغيّر أحد خيارات منتج في السلة. أزل هذا العنصر وحده، ثم أعد اختيار الخيار المتاح من صفحة المنتج وأضفه مجدداً؛ اترك بقية السلة كما هي.'
        : undefined;
      return fail(error.message, error.message === 'invalid_ticket' ? 401 : 422, message);
    }
    return fail('checkout_unavailable',503);
  }
  if (typeof data?.order_number !== 'string' || !data.order_number) {
    return fail('checkout_unavailable',503);
  }
  return json({ok:true,persisted:true,order_number:data.order_number,order:data},201);
}
