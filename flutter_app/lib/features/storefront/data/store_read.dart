import 'package:dio/dio.dart';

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

// Bound public reads without shortening upload or checkout timeouts.
Options storeReadOptions({Map<String, dynamic>? headers}) => Options(
  headers: headers,
  extra: const {'storeRead': true},
  receiveTimeout: const Duration(seconds: 12),
  connectTimeout: const Duration(seconds: 8),
);
