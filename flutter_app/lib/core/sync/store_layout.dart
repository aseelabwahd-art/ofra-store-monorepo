import 'dart:convert';

typedef LayoutRow = Map<String, dynamic>;

String? layoutMode(dynamic raw) {
  final mode = raw?.toString().trim().toLowerCase().replaceAll(
    RegExp(r'[ -]+'),
    '_',
  );
  return switch (mode) {
    'grid' || 'شبكة' || 'شبكية' || 'أعمدة' || 'شبكة_(grid)' => 'grid',
    'scroll' ||
    'swipe' ||
    'horizontal' ||
    'horizontal_scroll' ||
    'slider' ||
    'سحب' ||
    'سحب_أفقي' ||
    'صف_بالسحب' ||
    'تمرير_يدوي' ||
    'سحب_أفقي_(horizontal_scroll)' => 'horizontal',
    'auto' ||
    'auto_scroll' ||
    'marquee' ||
    'marquee_ltr' ||
    'marquee_rtl' ||
    'تمرير_تلقائي' ||
    'صف_بتمرير_تلقائي' ||
    'تمرير_تلقائي_(auto_marquee)' ||
    'متحرك' => 'marquee',
    _ => null,
  };
}

({String mode, String direction}) resolveLayout(Iterable<dynamic> sources) {
  String? mode, direction;
  for (final row in sources.whereType<Map>()) {
    for (final key in ['display_mode', 'slide_mode', 'mode']) {
      final raw = row[key]?.toString().trim().toLowerCase();
      mode ??= layoutMode(raw);
      if (layoutMode(raw) != null) break;
    }
    for (final value in [
      row['slide_direction'],
      row['direction'],
      row['display_mode'],
      row['slide_mode'],
      row['mode'],
    ]) {
      direction ??= switch (value?.toString().trim().toLowerCase()) {
        'ltr' ||
        'marquee_ltr' ||
        'left_to_right' ||
        'من اليسار إلى اليمين' => 'ltr',
        'rtl' ||
        'marquee_rtl' ||
        'right_to_left' ||
        'من اليمين إلى اليسار' => 'rtl',
        _ => null,
      };
    }
  }
  return (mode: mode ?? 'grid', direction: direction ?? 'rtl');
}

List<dynamic> _list(dynamic input) {
  if (input is String && input.trimLeft().startsWith('[')) {
    input = jsonDecode(input);
  }
  return input is List ? input : [];
}

List<LayoutRow> mergeSections(LayoutRow payload, LayoutRow settings) {
  final merged = <String, LayoutRow>{};
  final links = <String, List<dynamic>>{};
  final social = settings['social_links'];
  final prefs = social is Map ? social['__storefront'] : null;
  final containers = prefs is Map ? prefs['sections'] : null;
  final sources = [settings, if (prefs is Map) prefs, payload];
  for (final source in sources) {
    for (final key in ['home_sections', 'sections']) {
      for (final raw in _list(source[key]).whereType<Map>()) {
        final id = (raw['id'] ?? raw['section_id'] ?? '').toString();
        if (id.isEmpty) continue;
        final row = merged.putIfAbsent(id, () => {'id': id});
        for (final entry in raw.entries) {
          if (entry.value == null || entry.value == '') continue;
          if ([
            'category_ids',
            'product_ids',
            'brand_ids',
          ].contains(entry.key)) {
            row[entry.key] = {
              ..._list(row[entry.key]),
              ..._list(entry.value),
            }.toList();
          } else {
            row[entry.key.toString()] = entry.value;
          }
        }
        (links[id] ??= []).addAll([
          ..._list(raw['items']),
          ..._list(raw['section_items']),
        ]);
      }
    }
    for (final item in [
      ..._list(source['items']),
      ..._list(source['section_items']),
    ].whereType<Map>()) {
      final id = item['section_id'] ?? item['home_section_id'];
      if (id != null) (links[id.toString()] ??= []).add(item);
    }
  }
  for (final entry in merged.entries) {
    final row = entry.value;
    final layout = resolveLayout([
      row,
      if (containers is Map) containers[entry.key],
      containers,
      settings['sections_container'],
      settings,
    ]);
    row['display_mode'] = layout.mode;
    row['direction'] = layout.direction;
    final items = links[entry.key] ?? [];
    row['section_items'] = items;
    for (final raw in items) {
      final item = raw is Map ? raw : {'product_id': raw};
      if (item['is_active'] == false ||
          item['visible'] == false ||
          item['is_visible'] == false) {
        continue;
      }
      final kind =
          (item['item_type'] ??
                  item['type'] ??
                  (item['brand_id'] != null
                      ? 'brand'
                      : item['category_id'] != null
                      ? 'category'
                      : 'product'))
              .toString();
      if (!['brand', 'product', 'category'].contains(kind)) continue;
      final id = item['item_id'] ?? item['${kind}_id'] ?? item['id'];
      final key = '${kind}_ids';
      if (id != null) row[key] = {..._list(row[key]), id}.toList();
    }
  }
  return merged.values.toList();
}
