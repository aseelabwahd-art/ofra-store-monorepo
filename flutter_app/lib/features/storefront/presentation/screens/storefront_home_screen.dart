import 'package:cached_network_image/cached_network_image.dart';
import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';

import '../../data/storefront_repository.dart';

class StorefrontHomeScreen extends StatefulWidget {
  final VoidCallback onOpenFullCatalog;
  final VoidCallback onOpenCart;

  const StorefrontHomeScreen({
    super.key,
    required this.onOpenFullCatalog,
    required this.onOpenCart,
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
    return Scaffold(
      backgroundColor: const Color(0xFFF9F9F9),
      appBar: AppBar(
        backgroundColor: const Color(0xFF0D0D0D),
        foregroundColor: const Color(0xFFD4AF37),
        title: const Text(
          'OFRA STORE | ط£ظˆظپط±ط§ ط³طھظˆط±',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        actions: [
          TextButton(
            onPressed: widget.onOpenFullCatalog,
            child: const Text(
              'ظƒظ„ ط§ظ„ظ…ظ†طھط¬ط§طھ',
              style: TextStyle(color: Colors.white),
            ),
          ),
          IconButton(
            onPressed: widget.onOpenCart,
            icon: const Icon(
              Icons.shopping_bag_outlined,
              color: Color(0xFFD4AF37),
            ),
            tooltip: 'ط§ظ„ط³ظ„ط©',
          ),
        ],
      ),
      body: FutureBuilder<StorefrontBundle>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(
              child: CircularProgressIndicator(color: Color(0xFFD4AF37)),
            );
          }

          final bundle = snapshot.data ?? const StorefrontBundle();
          final banners = bundle.banners;
          final brands = bundle.brands;
          final categories = bundle.categories;
          final sections = bundle.sections;

          return RefreshIndicator(
            onRefresh: () async {
              setState(() {
                _future = _repo.loadBundle();
              });
              await _future;
            },
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (banners.isNotEmpty) ...[
                  SizedBox(
                    height: 210,
                    child: PageView.builder(
                      itemCount: banners.length,
                      itemBuilder: (context, index) {
                        final b = banners[index];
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
                          margin: const EdgeInsets.only(bottom: 8),
                          decoration: BoxDecoration(
                            color: Colors.black,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (img.isNotEmpty)
                                CachedNetworkImage(
                                  imageUrl: img,
                                  fit: BoxFit.cover,
                                  errorWidget: (context, url, error) =>
                                      const SizedBox.shrink(),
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
                                        fontWeight: FontWeight.bold,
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
                  const SizedBox(height: 16),
                ],
                if (brands.isNotEmpty) ...[
                  const Text(
                    'ط§ظ„ط¨ط±ط§ظ†ط¯ط§طھ',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 92,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: brands.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                      itemBuilder: (context, index) {
                        final br = brands[index];
                        final name = _text(br, ['name_ar', 'name_en', 'name']);
                        final logo = _text(br, [
                          'logo_url',
                          'image_url',
                          'banner_url',
                        ]);
                        return InkWell(
                          onTap: widget.onOpenFullCatalog,
                          child: Container(
                            width: 100,
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: Colors.black12),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                if (logo.isNotEmpty)
                                  Expanded(
                                    child: CachedNetworkImage(
                                      imageUrl: logo,
                                      fit: BoxFit.contain,
                                      errorWidget: (context, url, error) =>
                                          const Icon(Icons.storefront_outlined),
                                    ),
                                  )
                                else
                                  const Expanded(
                                    child: Icon(Icons.storefront_outlined),
                                  ),
                                const SizedBox(height: 4),
                                Text(
                                  name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 12),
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
                if (categories.isNotEmpty) ...[
                  const Text(
                    'طھط³ظˆظ‚ ط­ط³ط¨ ط§ظ„ظپط¦ط©',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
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
                    itemCount: categories.length,
                    itemBuilder: (context, index) {
                      final cat = categories[index];
                      final name = _text(cat, ['name_ar', 'name_en', 'name']);
                      final img = _text(cat, [
                        'image_url',
                        'icon_url',
                        'banner_url',
                      ]);
                      return InkWell(
                        onTap: widget.onOpenFullCatalog,
                        child: Container(
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: Colors.black12),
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
                                        errorWidget: (context, url, error) =>
                                            const Icon(Icons.category_outlined),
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
                if (sections.isNotEmpty) ...[
                  const Text(
                    'ط£ظ‚ط³ط§ظ… ط§ظ„ظ…طھط¬ط±',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 10),
                  ...sections.map((sec) {
                    final title = _text(sec, [
                      'title_ar',
                      'title_en',
                      'name_ar',
                    ], 'ظ‚ط³ظ…');
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        title: Text(
                          title,
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        trailing: const Icon(Icons.arrow_forward_ios, size: 16),
                        onTap: widget.onOpenFullCatalog,
                      ),
                    );
                  }),
                ],
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  onPressed: widget.onOpenFullCatalog,
                  icon: const Icon(Icons.grid_view),
                  label: const Text('ط§ط³طھط¹ط±ط§ط¶ ط§ظ„ظƒطھط§ظ„ظˆط¬ ط§ظ„ظƒط§ظ…ظ„ ظ„ظ„ظ…ظ†طھط¬ط§طھ'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF0D0D0D),
                    foregroundColor: const Color(0xFFD4AF37),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
