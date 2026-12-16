import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'core/theme/app_theme.dart';
import 'features/auth/presentation/screens/phone_otp_screen.dart';
import 'features/auth/presentation/viewmodels/auth_viewmodel.dart';
import 'features/checkout/presentation/screens/checkout_screen.dart';
import 'features/products/presentation/screens/catalog_screen.dart';
import 'features/products/presentation/screens/product_details_screen.dart';
import 'features/storefront/presentation/screens/storefront_home_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: OfraStoreApp()));
}

class OfraStoreApp extends ConsumerWidget {
  const OfraStoreApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authViewModelProvider);
    final isAllowedInStore =
        authState.step == AuthStep.authenticated ||
        authState.step == AuthStep.guest;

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
      home: isAllowedInStore ? const _HomeEntry() : const PhoneOtpScreen(),
    );
  }
}

class _HomeEntry extends StatelessWidget {
  const _HomeEntry();

  void _openCart(BuildContext context) {
    Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const CheckoutScreen()));
  }

  void _openProduct(BuildContext context, dynamic product) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ProductDetailsScreen(
          initialProduct: product,
          onOpenCart: () => _openCart(context),
        ),
      ),
    );
  }

  void _openCatalog(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => CatalogScreen(
          onOpenProduct: (product) => _openProduct(context, product),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return StorefrontHomeScreen(
      onOpenFullCatalog: () => _openCatalog(context),
      onOpenCart: () => _openCart(context),
    );
  }
}
