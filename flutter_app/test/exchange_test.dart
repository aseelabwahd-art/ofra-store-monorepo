import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ofra_store_app/core/constants/api_constants.dart';
import 'package:ofra_store_app/features/products/presentation/viewmodels/products_viewmodel.dart';

void main() {
  test('YER rates update the selected currency without switching it', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    addTearDown(ApiConstants.resetExchangeRates);
    final notifier = container.read(currencyProvider.notifier);
    notifier.setCurrency(AppCurrency.sar);
    var amount = 0.0;
    container.listen(currencyProvider, (_, currency) {
      amount = ApiConstants.convertFromYer(5300, currency);
    });
    notifier.applySettings({'sar_to_yer': '100', 'usd_to_yer': 530});
    expect(amount, 53);
    expect(ApiConstants.convertFromYer(5300, AppCurrency.usd), 10);
    expect(ApiConstants.convertFromYer(5300, AppCurrency.yer), 5300);
    notifier.applySettings({'sar_to_yer': 0, 'usd_to_yer': -1});
    expect(ApiConstants.effectiveSarRate, 100);
    notifier.applySettings({'sar_to_yer': 200, 'usd_to_yer': 500});
    expect(amount, 26.5);
    expect(ApiConstants.convertFromYer(5300, AppCurrency.usd), 10.6);
  });
}
