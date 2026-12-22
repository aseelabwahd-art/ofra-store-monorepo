import 'dart:ui' show PointerDeviceKind;

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../products/presentation/viewmodels/products_viewmodel.dart';
import '../../../storefront/data/store_read.dart';

typedef PaymentNumber = ({String number, String label, String currency});

class PaymentCard {
  final String title, logo, holder;
  final List<PaymentNumber> numbers;
  PaymentCard(this.title, this.logo, this.holder, this.numbers);

  factory PaymentCard.fromJson(Map card) {
    String first(Map map, List<String> fields) {
      for (final field in fields) {
        final value = map[field]?.toString().trim() ?? '';
        if (value.isNotEmpty) return value;
      }
      return '';
    }

    final numbers = <PaymentNumber>[];
    for (final source in [
      card['accounts'],
      card['account_numbers'],
      [card],
    ]) {
      if (source is! List) continue;
      for (final raw in source) {
        final row = raw is Map ? raw : {'number': raw};
        final number = first(row, ['number', 'account_number', 'account']);
        if (number.isNotEmpty) {
          numbers.add((
            number: number,
            label: first(row, ['label']),
            currency: first(row, ['currency']),
          ));
        }
      }
      if (numbers.isNotEmpty) break;
    }
    return PaymentCard(
      first(card, ['name', 'bank_name', 'provider', 'title']),
      first(card, ['logo_url', 'logo']),
      first(card, ['holder_name', 'holder']),
      numbers,
    );
  }
}

final paymentCardsProvider = FutureProvider.autoDispose<List<PaymentCard>>((
  ref,
) async {
  final result = await ref
      .watch(dioProvider)
      .get<List>(
        '$storeReadUrl/rest/v1/store_settings',
        queryParameters: {
          'select': 'payment_accounts',
          'order': 'id.asc',
          'limit': 1,
        },
        options: Options(headers: {'apikey': storeReadKey}),
      );
  final raw = result.data?.firstOrNull?['payment_accounts'];
  if (raw is! List) return [];
  return raw
      .whereType<Map>()
      .where((c) => c['is_active'] != false)
      .map(PaymentCard.fromJson)
      .where((c) => c.numbers.isNotEmpty)
      .toList();
});

class PaymentCarousel extends ConsumerStatefulWidget {
  const PaymentCarousel({super.key});
  @override
  ConsumerState<PaymentCarousel> createState() => _PaymentCarouselState();
}

class _PaymentCarouselState extends ConsumerState<PaymentCarousel> {
  final scroll = ScrollController();
  int current = 0;
  @override
  void dispose() {
    scroll.dispose();
    super.dispose();
  }

  Future<void> copy(String number) async {
    var message = 'تم نسخ رقم الحساب';
    try {
      await Clipboard.setData(ClipboardData(text: number));
    } catch (_) {
      message = 'تعذر النسخ، حدّد الرقم لنسخه يدوياً';
    }
    if (mounted) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Widget card(PaymentCard item, bool compact) {
    const fallback = Icon(Icons.account_balance_wallet_outlined, size: 32);
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
      child: Padding(
        padding: EdgeInsets.all(compact ? 6 : 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                SizedBox.square(
                  dimension: compact ? 30 : 48,
                  child: item.logo.isEmpty
                      ? fallback
                      : Image.network(
                          item.logo,
                          fit: BoxFit.contain,
                          errorBuilder: (_, _, _) => fallback,
                        ),
                ),
                SizedBox(width: compact ? 4 : 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: compact ? 13 : 16,
                        ),
                      ),
                      if (item.holder.isNotEmpty) Text(item.holder),
                    ],
                  ),
                ),
              ],
            ),
            for (final row in item.numbers) ...[
              const Divider(),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (row.label.isNotEmpty || row.currency.isNotEmpty)
                          Text(
                            [
                              row.label,
                              row.currency,
                            ].where((s) => s.isNotEmpty).join(' · '),
                          ),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          child: SelectableText(
                            row.number,
                            textDirection: TextDirection.ltr,
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: compact ? 15 : 17,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    visualDensity: compact
                        ? VisualDensity.compact
                        : VisualDensity.standard,
                    tooltip: 'نسخ رقم الحساب',
                    onPressed: () => copy(row.number),
                    icon: const Icon(Icons.copy),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ref
      .watch(paymentCardsProvider)
      .when(
        loading: () => const LinearProgressIndicator(),
        error: (_, _) => TextButton(
          onPressed: () => ref.invalidate(paymentCardsProvider),
          child: const Text('تعذّر تحميل الحسابات، أعد المحاولة'),
        ),
        data: (cards) {
          if (cards.isEmpty) {
            return const Text('لا توجد حسابات تحويل متاحة حالياً');
          }
          return LayoutBuilder(
            builder: (context, constraints) {
              final visible = cards.length == 1
                  ? 1
                  : constraints.maxWidth < 760
                  ? 2
                  : 3;
              final width = (constraints.maxWidth / visible).clamp(1.0, 420.0);
              final max = (cards.length * width - constraints.maxWidth).clamp(
                0.0,
                double.infinity,
              );
              final pages = width < 420
                  ? cards.length - visible + 1
                  : (max / width).ceil() + 1;
              return Column(
                children: [
                  ScrollConfiguration(
                    behavior: ScrollConfiguration.of(context).copyWith(
                      dragDevices: {
                        ...ScrollConfiguration.of(context).dragDevices,
                        PointerDeviceKind.mouse,
                      },
                    ),
                    child: NotificationListener<ScrollUpdateNotification>(
                      onNotification: (event) {
                        if (event.depth == 0 && max > 0) {
                          final page =
                              (event.metrics.pixels / max * (pages - 1))
                                  .round()
                                  .clamp(0, pages - 1);
                          if (page != current) setState(() => current = page);
                        }
                        return false;
                      },
                      child: SingleChildScrollView(
                        controller: scroll,
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            for (final item in cards)
                              SizedBox(
                                width: width,
                                child: card(item, width < 230),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  if (pages > 1)
                    Wrap(
                      alignment: WrapAlignment.center,
                      children: [
                        for (var i = 0; i < pages; i++)
                          IconButton(
                            tooltip: 'عرض الصفحة ${i + 1}',
                            onPressed: () => scroll.animateTo(
                              max * i / (pages - 1),
                              duration: const Duration(milliseconds: 260),
                              curve: Curves.easeOut,
                            ),
                            icon: Icon(
                              Icons.circle,
                              size: 10,
                              color: i == current
                                  ? AppColors.metallicGold
                                  : Colors.grey,
                            ),
                          ),
                      ],
                    ),
                ],
              );
            },
          );
        },
      );
}
