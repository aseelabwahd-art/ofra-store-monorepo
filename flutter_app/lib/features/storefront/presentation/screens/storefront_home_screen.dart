import 'package:cached_network_image/cached_network_image.dart';
import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';

import '../../data/storefront_repository.dart';

class StorefrontHomeScreen extends StatefulWidget {
  final VoidCallback? onOpenFullCatalog;
  final VoidCallback? onOpenCart;

  const StorefrontHomeScreen({
    super.key,
    this.onOpenFullCatalog,
    this.onOpenCart,
  });

  @override
  State<StorefrontHomeScreen> createState() => _StorefrontHomeScreenState();
}

class _StorefrontHomeScreenState extends State<StorefrontHomeScreen> {
  final StorefrontRepository _repo = StorefrontRepository(Dio());
  late Future<StorefrontBundle> _future;

  @override
  void initState() {
    super.initState();
    _future = _repo.loadBundle();
  }

  String _text(
    Map<String, dynamic> row,
    List<String> keys, [
    String fallback = '',
  ]) {
    for (final k in keys) {
      final v = row[k];
      if (v != null && v.toString().trim().isNotEmpty) {
        return v.toString().trim();
      }
    }
    return fallback;
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: const Color(0xFFF8F7F4),
        appBar: AppBar(
          backgroundColor: const Color(0xFF0D0D0F),
          foregroundColor: const Color(0xFFC6A15B),
          title: const Text(
            'OFRA STORE',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          actions: [
            TextButton(
              onPressed: widget.onOpenFullCatalog,
              child: const Text(
                'Catalog',
                style: TextStyle(color: Colors.white),
              ),
            ),
            IconButton(
              onPressed: widget.onOpenCart,
              icon: const Icon(
                Icons.shopping_bag_outlined,
                color: Color(0xFFC6A15B),
              ),
            ),
          ],
        ),
        body: FutureBuilder<StorefrontBundle>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(
                child: CircularProgressIndicator(color: Color(0xFFC6A15B)),
              );
            }
            final bundle = snapshot.data ?? const StorefrontBundle();
            return RefreshIndicator(
              onRefresh: () async {
                setState(() => _future = _repo.loadBundle());
                await _future;
              },
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (bundle.banners.isNotEmpty) ...[
                    SizedBox(
                      height: 210,
                      child: PageView.builder(
                        itemCount: bundle.banners.length,
                        itemBuilder: (context, index) {
                          final b = bundle.banners[index];
                          final img = _text(b, [
                            'image_url',
                            'banner_url',
                            'url',
                          ]);
                          final title = _text(b, [
                            'title_ar',
                            'title',
                            'name_ar',
                          ]);
                          return Container(
                            margin: const EdgeInsets.only(left: 8),
                            decoration: BoxDecoration(
                              color: const Color(0xFF0D0D0F),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: const Color(0xFFC6A15B),
                                width: 0.6,
                              ),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Stack(
                              fit: StackFit.expand,
                              children: [
                                if (img.isNotEmpty)
                                  CachedNetworkImage(
                                    imageUrl: img,
                                    fit: BoxFit.cover,
                                    placeholder: (_, _) => const Center(
                                      child: CircularProgressIndicator(
                                        color: Color(0xFFC6A15B),
                                      ),
                                    ),
                                    errorWidget: (_, _, _) => const Center(
                                      child: Icon(
                                        Icons.image_not_supported_outlined,
                                        color: Color(0xFFC6A15B),
                                        size: 36,
                                      ),
                                    ),
                                  ),
                                if (title.isNotEmpty)
                                  Align(
                                    alignment: Alignment.bottomRight,
                                    child: Container(
                                      width: double.infinity,
                                      padding: const EdgeInsets.all(12),
                                      color: Colors.black54,
                                      child: Text(
                                        title,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 18),
                  ],
                  if (bundle.brands.isNotEmpty) ...[
                    const Text(
                      'Brands',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 100,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: bundle.brands.length,
                        separatorBuilder: (_, _) => const SizedBox(width: 10),
                        itemBuilder: (context, index) {
                          final br = bundle.brands[index];
                          final name = _text(br, [
                            'name_ar',
                            'name_en',
                            'name',
                          ], 'Brand');
                          final logo = _text(br, [
                            'logo_url',
                            'image_url',
                            'banner_url',
                          ]);
                          return InkWell(
                            onTap: widget.onOpenFullCatalog,
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              width: 104,
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: const Color(0xFFE6E4DD),
                                ),
                              ),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Expanded(
                                    child: logo.isNotEmpty
                                        ? CachedNetworkImage(
                                            imageUrl: logo,
                                            fit: BoxFit.contain,
                                            errorWidget: (_, _, _) =>
                                                const Icon(
                                                  Icons.storefront_outlined,
                                                ),
                                          )
                                        : const Icon(Icons.storefront_outlined),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 18),
                  ],
                  if (bundle.categories.isNotEmpty) ...[
                    const Text(
                      'Categories',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 10),
                    GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate:
                          const SliverGridDelegateWithMaxCrossAxisExtent(
                            maxCrossAxisExtent: 220,
                            mainAxisSpacing: 12,
                            crossAxisSpacing: 12,
                            childAspectRatio: 1.25,
                          ),
                      itemCount: bundle.categories.length,
                      itemBuilder: (context, index) {
                        final cat = bundle.categories[index];
                        final name = _text(cat, [
                          'name_ar',
                          'name_en',
                          'name',
                        ], 'Category');
                        final img = _text(cat, [
                          'image_url',
                          'icon_url',
                          'banner_url',
                        ]);
                        return InkWell(
                          onTap: widget.onOpenFullCatalog,
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: const Color(0xFFE6E4DD),
                              ),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Column(
                              children: [
                                Expanded(
                                  child: img.isNotEmpty
                                      ? CachedNetworkImage(
                                          imageUrl: img,
                                          width: double.infinity,
                                          fit: BoxFit.cover,
                                          errorWidget: (_, _, _) => const Icon(
                                            Icons.category_outlined,
                                          ),
                                        )
                                      : const Icon(Icons.category_outlined),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(8),
                                  child: Text(
                                    name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                    const SizedBox(height: 18),
                  ],
                  if (bundle.sections.isNotEmpty) ...[
                    const Text(
                      'Sections',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 10),
                    ...bundle.sections.map((sec) {
                      final title = _text(sec, [
                        'title_ar',
                        'title_en',
                        'name_ar',
                      ], 'Section');
                      return Card(
                        color: Colors.white,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                          side: const BorderSide(color: Color(0xFFE6E4DD)),
                        ),
                        margin: const EdgeInsets.only(bottom: 10),
                        child: ListTile(
                          title: Text(
                            title,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          trailing: const Icon(
                            Icons.arrow_forward_ios,
                            size: 16,
                          ),
                          onTap: widget.onOpenFullCatalog,
                        ),
                      );
                    }),
                  ],
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    onPressed: widget.onOpenFullCatalog,
                    icon: const Icon(Icons.grid_view),
                    label: const Text('All Products'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF0D0D0F),
                      foregroundColor: const Color(0xFFC6A15B),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
