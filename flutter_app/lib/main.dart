import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:supabase_flutter/supabase_flutter.dart';

import 'features/auth/data/datasources/auth_remote_datasource.dart';
import 'features/auth/data/repositories/auth_repository_impl.dart';
import 'features/auth/presentation/viewmodels/auth_viewmodel.dart'
    show authRecoveryCallbackProvider, authRepositoryProvider;
import 'features/storefront/data/store_read.dart';
import 'core/network/dio_client.dart';
import 'features/auth/data/auth_return.dart'
    if (dart.library.js_interop) 'features/auth/data/auth_return_web.dart';

import 'core/theme/app_theme.dart';
import 'features/storefront/presentation/screens/storefront_home_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final entry = Uri.base;
  final callback =
      kIsWeb &&
      const {
        'google',
        'apple',
        'signup',
        'recovery',
      }.contains(entry.queryParameters['ofra_auth']);
  final recoveryCallback =
      callback && entry.queryParameters['ofra_auth'] == 'recovery';
  final sdk = await Supabase.initialize(
    url: storeReadUrl,
    publishableKey: storeReadKey,
    authOptions: const FlutterAuthClientOptions(
      authFlowType: AuthFlowType.pkce,
      detectSessionInUri: !kIsWeb,
    ),
  );
  final remoteDataSource = AuthRemoteDataSource(
    DioClient.create(),
    client: sdk.client.auth,
    callback: callback ? entry : null,
  );
  if (callback) cleanAuthReturn(entry);
  final repository = AuthRepositoryImpl(remoteDataSource);
  runApp(
    ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(repository),
        authRecoveryCallbackProvider.overrideWithValue(recoveryCallback),
      ],
      child: OfraStoreApp(openAccount: callback || entry.fragment == 'account'),
    ),
  );
}

class OfraStoreApp extends StatelessWidget {
  final bool openAccount;
  const OfraStoreApp({super.key, this.openAccount = false});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'OFRA STORE',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      builder: (context, child) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox.shrink(),
        );
      },
      initialRoute: '/',
      home: StorefrontHomeScreen(openAccount: openAccount),
    );
  }
}
