import 'package:ofra_store_app/core/sync/store_layout.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ofra_store_app/features/storefront/data/store_catalog.dart';
import 'package:ofra_store_app/features/storefront/data/storefront_repository.dart';

void main() {
  test('removing a tag drops root and child matches despite legacy fields', () {
    const catalog = StorefrontBundle(
      sections: [
        {'id': 'root', 'filter_rule': 'by_tag', 'filter_value': 'dry'},
        {'id': 'parent'},
        {'id': 'child', 'parent_id': 'parent', 'tag_slug': 'dry'},
      ],
    );
    final product = <String, dynamic>{'id': 'p', 'tags': []};
    void checkSections(bool visible) {
      final index = ProductIndex();
      for (final section in catalog.sections) {
        final items = catalog.selectProducts(
          [product],
          'section',
          section,
          index: index,
        );
        expect(items.isNotEmpty, visible, reason: rowId(section));
      }
    }

    checkSections(false);
    product['tags'] = ['dry', 'other'];
    product['badge_text'] = 'dry';
    product['tag_slug'] = 'dry';
    checkSections(true);
    product['tags'] = ['other'];
    checkSections(false);
    product['tags'] = [];
    checkSections(false);
    product['home_section_ids'] = ['root', 'child'];
    checkSections(true);
  });

  test('bulk badge, tag and direct links work together in a branch', () {
    const catalog = StorefrontBundle(
      sections: [
        {'id': 'root'},
        {
          'id': 'dry',
          'parent_id': 'root',
          'filter_rule': 'by_tag',
          'filter_value': 'جافة',
        },
      ],
    );
    final rows = <StoreRow>[
      {'id': 'a', 'badge_text': 'جَافَّة'},
      {
        'id': 'b',
        'tags': ['جافة'],
      },
      {
        'id': 'c',
        'home_section_ids': ['dry'],
      },
      {
        'id': 'd',
        'tags': ['دهنية'],
      },
    ];
    for (final section in catalog.sections) {
      expect(catalog.selectProducts(rows, 'section', section).map(rowId), [
        'a',
        'b',
        'c',
      ]);
    }
  });

  test('display priority, translated modes and explicit directions', () {
    expect(
      resolveLayout([
        {'display_mode': 'scroll', 'slide_mode': 'grid'},
      ]).mode,
      'horizontal',
    );
    expect(
      resolveLayout([
        {
          'display_mode': '',
          'slide_mode': 'تمرير تلقائي',
          'slide_direction': 'ltr',
        },
      ]),
      (mode: 'marquee', direction: 'ltr'),
    );
    expect(
      resolveLayout([
        {},
        {'display_mode': 'سحب أفقي'},
      ]).mode,
      'horizontal',
    );
    expect(
      resolveLayout([
        {'display_mode': 'marquee_ltr'},
      ]).direction,
      'ltr',
    );
    expect(resolveLayout([]).mode, 'grid');
  });
  test('merge both item forms without discarding home section links', () {
    final section = mergeSections(
      {
        'sections': [
          {
            'id': 's',
            'items': ['p1'],
          },
        ],
        'home_sections': [
          {
            'id': 's',
            'product_ids': ['p0'],
            'section_items': [
              {'product_id': 'p2'},
            ],
          },
        ],
        'section_items': [
          {'section_id': 's', 'item_type': 'brand', 'item_id': 'b'},
        ],
        'items': [
          {'section_id': 's', 'product_id': 'p1'},
        ],
      },
      {
        'sections_container': {'slide_mode': 'swipe'},
      },
    ).single;
    expect(section['display_mode'], 'horizontal');
    expect(section['product_ids'], unorderedEquals(['p0', 'p1', 'p2']));
    expect(section['brand_ids'], ['b']);
  });
  const bundle = StorefrontBundle(
    categories: [
      {'id': 'root'},
      {'id': 'sub', 'parent_id': 'root'},
      {'id': 'leaf', 'parent_category_id': 'sub'},
      {'id': 'other'},
      {'id': 'tag', 'filter_tag': 'جافة', 'home_section_id': 'care'},
    ],
    brands: [
      {
        'id': 'b',
        'home_section_ids': ['care'],
      },
      {'id': 'other'},
    ],
    sections: [
      {'id': 'care'},
      {
        'id': 'branch',
        'parent_section_id': 'care',
        'filter_rule': 'by_tag',
        'tag_slug': 'حساسة',
      },
    ],
  );
  final products = <StoreRow>[
    {
      'id': '1',
      'brand_id': 'b',
      'home_section_ids': ['care'],
      'category_id': 'leaf',
      'tags': ['جافة'],
    },
    {
      'id': '2',
      'category_id': 'other',
      'tags': ['حساسة'],
    },
    {
      'id': '3',
      'category_id': 'sub',
      'home_section_ids': ['care'],
    },
    {'id': '4', 'brand_id': 'b', 'is_active': false},
    {'id': '5', 'category_id': 'root'},
  ];
  test('Category trees isolate siblings and omit parent products on roots', () {
    expect(bundle.children('root').map(rowId), ['sub']);
    expect(
      bundle
          .selectProducts(products, 'category', bundle.categories[1])
          .map(rowId),
      ['3'],
    );
    expect(bundle.children('sub').map(rowId), ['leaf']);
    expect(
      bundle
          .selectProducts(products, 'category', bundle.categories.first)
          .map(rowId),
      ['1', '3'],
    );
    expect(
      bundle
          .selectProducts(products, 'category', bundle.categories[2])
          .map(rowId),
      ['1'],
    );
    expect(
      bundle.selectProducts(products, 'brand', bundle.brands.first).map(rowId),
      ['1'],
    );
  });
  test(
    'Section includes direct, linked and child products and tag narrows it',
    () {
      final section = bundle.sections.first;
      expect(bundle.related(section, 'brand').map(rowId), ['b']);
      expect(bundle.selectProducts(products, 'section', section).map(rowId), [
        '1',
        '2',
        '3',
      ]);
      expect(
        bundle
            .selectProducts(
              products,
              'section',
              section,
              chip: bundle.categories.last,
            )
            .map(rowId),
        ['1'],
      );
      expect(
        bundle
            .selectProducts(products, 'section', bundle.sections.last)
            .map(rowId),
        ['2'],
      );
    },
  );
  test('Cycles terminate even with invalid legacy parent links', () {
    const cyclic = StorefrontBundle(
      categories: [
        {'id': 'a', 'parent_id': 'b'},
        {'id': 'b', 'parent_id': 'a'},
      ],
    );
    expect(cyclic.descendants('a'), {'a', 'b'});
  });
}
