#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-$SCRIPT_DIR}"

mkdir -p "$TARGET/supabase"
mkdir -p "$TARGET/admin"
mkdir -p "$TARGET/storefront"
mkdir -p "$TARGET/flutter_app/lib/features/products/data"
mkdir -p "$TARGET/flutter_app/lib/features/checkout/presentation/viewmodels"

cp -f "$SCRIPT_DIR/supabase/01_schema_and_storage.sql" "$TARGET/supabase/01_schema_and_storage.sql"
cp -f "$SCRIPT_DIR/supabase/02_rls_admin_hardening.sql" "$TARGET/supabase/02_rls_admin_hardening.sql"
cp -f "$SCRIPT_DIR/admin_and_storefront_patch/ofra-customization-patch.css" "$TARGET/admin/ofra-customization-patch.css"
cp -f "$SCRIPT_DIR/admin_and_storefront_patch/ofra-customization-patch.js" "$TARGET/admin/ofra-customization-patch.js"
cp -f "$SCRIPT_DIR/admin_and_storefront_patch/ofra-customization-patch.css" "$TARGET/storefront/ofra-customization-patch.css"
cp -f "$SCRIPT_DIR/admin_and_storefront_patch/ofra-customization-patch.js" "$TARGET/storefront/ofra-customization-patch.js"
cp -f "$SCRIPT_DIR/flutter_app/lib/features/products/data/product_model.dart" "$TARGET/flutter_app/lib/features/products/data/product_model.dart"
cp -f "$SCRIPT_DIR/flutter_app/lib/features/checkout/presentation/viewmodels/checkout_viewmodel.dart" "$TARGET/flutter_app/lib/features/checkout/presentation/viewmodels/checkout_viewmodel.dart"

echo "Done! Folder structure prepared and files placed at: $TARGET"
