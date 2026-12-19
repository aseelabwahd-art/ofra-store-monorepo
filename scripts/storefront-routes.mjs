// Mount before the existing Worker router, inside its CORS/error middleware.
// db is a server-side Supabase client. authenticate verifies the OTP session,
// returning a trusted customer ID and the verified order phone in canonical format.
export async function storefrontRoute(request, {db, authenticate}) {
  const {pathname} = new URL(request.url);
  const json = (body, status = 200) => Response.json(body, {
    status, headers: {'Cache-Control': 'private, no-store'}
  });
  const rows = async query => {
    const {data, error} = await query;
    if (error) throw error;
    return data;
  };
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
  if (!identity?.customerId || !identity?.phone) return json({ok:false,error:'يلزم تسجيل الدخول'},401);
  const customer = await rows(db.from('customers').select('id,email,phone')
    .eq('id', identity.customerId).eq('phone', identity.phone).maybeSingle());
  if (!customer) return json({ok:false,error:'تعذر تحديد الحساب'},403);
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
      .eq('customer_phone', customer.phone).order('created_at',{ascending:false})),
    allPages(() => db.from('customer_addresses').select('id,governorate,city,street,full_address')
      .eq('customer_id', customer.id))
  ]);
  return json({ok:true,email:customer.email,orders,addresses});
}

// Include these columns in the existing GET /api/products query and response mapper.
export const sectionProductFields = 'tags,home_section_ids,sales_count,views_count,created_at,brand_id,category_id,variants,gallery_images,description_images,manage_stock,tag_slug';
