// Public storefront access only. Never use a service-role key in this client.
const storeReadUrl = String.fromEnvironment(
  'STORE_READ_URL',
  defaultValue: String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://tlxhzgodycwbtxgyrecz.supabase.co',
  ),
);
const storeReadKey = String.fromEnvironment(
  'STORE_READ_ANON_KEY',
  defaultValue: String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_w0UqxA4cW2z8WKOF7XNYNA_bRYTzHzn',
  ),
);
