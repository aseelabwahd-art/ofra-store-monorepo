import 'dart:convert';

import 'storefront_repository.dart';

typedef StoreRow = Map<String, dynamic>;

String rowId(StoreRow row) =>
    (row['id'] ?? row['slug'] ?? '').toString().trim();
String parentOf(StoreRow row) {
  for (final key in ['parent_id', 'parent_category_id', 'parent_section_id']) {
    final id = row[key]?.toString().trim() ?? '';
    if (id.isNotEmpty) return id;
  }
  return '';
}

Set<String> valuesOf(dynamic value) {
  final List<dynamic> parts = value is List
      ? value
      : (value ?? '').toString().split(RegExp('[,،]'));
  return parts
      .map<String>(
        (v) => v is Map
            ? (v['slug'] ?? v['name_ar'] ?? v['id'] ?? '').toString()
            : v.toString(),
      )
      .map((s) => s.trim())
      .where((s) => s.isNotEmpty)
      .toSet();
}

String _key(Object? value) => (value ?? '')
    .toString()
    .trim()
    .toLowerCase()
    .replaceAll(RegExp(r'[\u0640\u064B-\u065F\u0670\u200B-\u200F]'), '')
    .replaceAll(RegExp(r'[\s_-]+'), '-');

const _categoryFields = [
  'category_id',
  'category_ids',
  'category_slug',
  'category_slugs',
  'category',
  'categories',
  'category_name',
  'category_names',
  'subcategory_id',
  'subcategory_ids',
  'subcategory_slug',
  'subcategory_slugs',
  'subcategory',
  'subcategories',
  'sub_category_id',
  'sub_category_ids',
  'sub_category',
  'sub_categories',
  'sub_category_slug',
  'product_categories',
];
const _tagFields = [
  'badge_text',
  'tags',
  'tag',
  'tag_ids',
  'tag_slug',
  'tag_slugs',
  'product_tags',
  'category_tags',
  'filter_tag',
];
const _identityFields = [
  'id',
  'slug',
  'name',
  'name_ar',
  'name_en',
  'title',
  'title_ar',
  'title_en',
];

Iterable<String> _tokens(dynamic value) sync* {
  if (value == null) return;
  if (value is Iterable) {
    for (final entry in value) {
      yield* _tokens(entry);
    }
  } else if (value is Map) {
    for (final field in [
      ..._identityFields,
      ..._categoryFields,
      ..._tagFields,
      'tag_id',
      'value',
    ]) {
      if (value.containsKey(field)) yield* _tokens(value[field]);
    }
  } else {
    final text = value.toString().trim();
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        yield* _tokens(jsonDecode(text));
        return;
      } on FormatException {
        // Postgres array literals can also arrive as {one,two}.
      }
    }
    for (final part in text.split(RegExp('[,،;|]'))) {
      final token = _key(part.replaceAll(RegExp(r'["{}\[\]]'), ''));
      if (token.isNotEmpty) yield token;
    }
  }
}

Set<String> _fields(StoreRow row, Iterable<String> fields) => {
  for (final field in fields) ..._tokens(row[field]),
};

Set<String> _aliases(StoreRow row) =>
    _fields(row, [..._identityFields, ..._categoryFields, ..._tagFields]);

Set<String> _productLinks(StoreRow product) => _fields(product, [
  ..._categoryFields,
  ..._tagFields,
  'parent_id',
  'parent_category_id',
]);

const _sectionFields = [
  'home_section_ids',
  'home_section_id',
  'section_id',
  'section_ids',
];

bool linked(StoreRow row, String id) =>
    id.isNotEmpty && _fields(row, _sectionFields).contains(_key(id));

// Reuse normalized fields across sections and child filters for one snapshot.
class ProductIndex {
  final _links = <StoreRow, Set<String>>{};
  final _sections = <StoreRow, Set<String>>{};
  final _identities = <StoreRow, Set<String>>{};

  Set<String> links(StoreRow row) => _links[row] ??= _productLinks(row);
  Set<String> sections(StoreRow row) =>
      _sections[row] ??= _fields(row, _sectionFields);
  Set<String> identities(StoreRow row) =>
      _identities[row] ??= _fields(row, ['id', 'slug']);
}

extension StoreCatalog on StorefrontBundle {
  List<StoreRow> children(String id) {
    if (id.isEmpty) {
      return categories.where((c) => parentOf(c).isEmpty).toList();
    }
    final parent = categories
        .where((c) => _key(rowId(c)) == _key(id))
        .firstOrNull;
    final keys = {_key(id), if (parent != null) ..._tokens(parent['slug'])};
    return categories.where((c) => keys.contains(_key(parentOf(c)))).toList();
  }

  List<StoreRow> sectionChildren(StoreRow section) {
    final keys = _fields(section, ['id', 'slug']);
    return sections.where((s) => keys.contains(_key(parentOf(s)))).toList();
  }

  Set<String> _treeAliases(StoreRow row, {bool includeSelf = true}) {
    final ids = descendants(rowId(row));
    ids.remove(rowId(row));
    return {
      if (includeSelf) ..._aliases(row),
      for (final child in categories)
        if (ids.contains(rowId(child))) ..._aliases(child),
    };
  }

  Set<String> descendants(String id) {
    final seen = <String>{};
    final pending = [id];
    while (pending.isNotEmpty) {
      final next = pending.removeLast();
      if (next.isNotEmpty && seen.add(next)) {
        pending.addAll(children(next).map(rowId));
      }
    }
    return seen;
  }

  List<StoreRow> related(StoreRow section, String type) {
    final ids = {
      ...valuesOf(section['${type}_ids']),
      ...valuesOf(section['${type}_id']),
    };
    if (section['filter_rule'] == 'by_$type') {
      ids.addAll(valuesOf(section['filter_value']));
    }
    if (type == 'category') {
      final targets = {
        ..._fields(section, _categoryFields),
        if (section['filter_rule'] == 'by_category')
          ..._tokens(section['filter_value']),
      };
      return categories
          .where(
            (c) =>
                linked(c, rowId(section)) || _aliases(c).any(targets.contains),
          )
          .toList();
    }
    return brands
        .where((r) => ids.contains(rowId(r)) || linked(r, rowId(section)))
        .toList();
  }

  List<StoreRow> selectProducts(
    List<StoreRow> products,
    String type,
    StoreRow row, {
    StoreRow? chip,
    Set<String> visited = const {},
    ProductIndex? index,
  }) {
    final id = rowId(row);
    final active = products.where((p) => p['is_active'] != false);
    if (type == 'brand') {
      return active.where((p) => p['brand_id']?.toString() == id).toList();
    }
    final fields = index ?? ProductIndex();
    bool matches(StoreRow product, Set<String> keys) =>
        keys.isNotEmpty && fields.links(product).any(keys.contains);
    if (type == 'category') {
      final direct = _aliases(row);
      final children = _treeAliases(row, includeSelf: false);
      // A root opens a combined view. Prefer an exact match on a selected
      // child, then follow its own descendants, never a shared sibling parent.
      final root = parentOf(row).isEmpty;
      final primary = root ? children : direct;
      final result = active.where((p) => matches(p, primary)).toList();
      if (result.isNotEmpty) return result;
      return active.where((p) => matches(p, root ? direct : children)).toList();
    }
    if (visited.contains(id)) return [];
    final rule = row['filter_rule'] ?? 'none';
    final value = row['filter_value']?.toString() ?? '';
    final cats = related(row, 'category');
    final catIds = {
      ..._fields(row, _categoryFields),
      for (final c in cats) ..._treeAliases(c),
    };
    final brands = related(row, 'brand').map(rowId).toSet();
    final childrenIds = <String>{};
    final branches = rule == 'by_branch' && value.isNotEmpty
        ? sections.where(
            (s) => _fields(s, ['id', 'slug']).contains(_key(value)),
          )
        : sectionChildren(row);
    for (final sub in branches) {
      childrenIds.addAll(
        selectProducts(
          products,
          'section',
          sub,
          visited: {...visited, id},
          index: fields,
        ).map(rowId),
      );
    }
    final explicit = _fields(row, ['product_ids', 'product_slugs']);
    final sectionKey = _key(id);
    bool assigned(StoreRow p) =>
        (id.isNotEmpty && fields.sections(p).contains(sectionKey)) ||
        (explicit.isNotEmpty && fields.identities(p).any(explicit.contains));
    final tagKeys = {
      ..._tokens(row['tag_slug']),
      if (rule == 'by_tag') ..._tokens(value),
    };
    final chipIds = chip == null ? <String>{} : _treeAliases(chip);
    final selectedCategories = {
      ...catIds,
      if (rule == 'by_category') ..._tokens(value),
    };
    final branchKeys = {
      ..._aliases(row),
      ...catIds,
      if (rule == 'by_tag') ..._tokens(value),
    };
    if (parentOf(row).isNotEmpty) {
      // A copied filter can still name a sibling. Keep explicit links and
      // this branch's own identifiers without importing the sibling's tag.
      final own = _fields(row, _identityFields);
      for (final sibling in sections) {
        if (parentOf(sibling) == parentOf(row) && rowId(sibling) != id) {
          branchKeys.removeAll(
            _fields(sibling, _identityFields).difference(own),
          );
        }
      }
      for (final category in categories) {
        if (_fields(category, _identityFields).any(branchKeys.contains)) {
          branchKeys.addAll(_treeAliases(category));
        }
      }
    }
    if (parentOf(row).isNotEmpty) tagKeys.retainAll(branchKeys);
    final result = active.where((p) {
      final brand = p['brand_id']?.toString();
      final direct =
          assigned(p) ||
          matches(p, tagKeys) ||
          brands.contains(brand) ||
          matches(p, catIds);
      final match = switch (rule) {
        'by_category' =>
          direct ||
              matches(p, selectedCategories) ||
              (parentOf(row).isNotEmpty && matches(p, branchKeys)),
        'by_brand' =>
          value.isEmpty
              ? (brands.isEmpty ? direct : brands.contains(brand))
              : brand == value,
        'by_tag' => direct || matches(p, branchKeys),
        'by_branch' => direct || childrenIds.contains(rowId(p)),
        'featured' => p['is_featured'] == true,
        'best_seller' || 'most_viewed' || 'newest' => true,
        _ =>
          direct ||
              childrenIds.contains(rowId(p)) ||
              (parentOf(row).isNotEmpty && matches(p, branchKeys)),
      };
      return (direct || match) && (chip == null || matches(p, chipIds));
    }).toList();
    num metric(StoreRow p) =>
        num.tryParse(
          (rule == 'best_seller'
                  ? p['sales_count'] ?? p['sold_count']
                  : p['views_count'] ?? p['view_count'])
              .toString(),
        ) ??
        0;
    if (explicit.isNotEmpty && (rule == 'none' || rule == 'custom')) {
      final rank = explicit.toList().asMap().map((i, id) => MapEntry(id, i));
      result.sort(
        (a, b) => (rank[_key(rowId(a))] ?? rank.length).compareTo(
          rank[_key(rowId(b))] ?? rank.length,
        ),
      );
    } else if (rule == 'newest') {
      result.sort(
        (a, b) => (b['created_at'] ?? '').toString().compareTo(
          (a['created_at'] ?? '').toString(),
        ),
      );
    } else if (rule == 'best_seller' || rule == 'most_viewed') {
      result.sort((a, b) => metric(b).compareTo(metric(a)));
    }
    return result;
  }
}
