@echo off
chcp 65001 >nul
echo ========================================================
echo   OFRA STORE - Folder Structure & Extraction Helper
echo ========================================================

set "TARGET=%~dp0"
if not "%~1"=="" set "TARGET=%~1"

mkdir "%TARGET%supabase" 2>nul
mkdir "%TARGET%admin" 2>nul
mkdir "%TARGET%storefront" 2>nul
mkdir "%TARGET%flutter_app\lib\features\products\data" 2>nul
mkdir "%TARGET%flutter_app\lib\features\checkout\presentation\viewmodels" 2>nul

copy /Y "%~dp0supabase\01_schema_and_storage.sql" "%TARGET%supabase\01_schema_and_storage.sql" >nul
copy /Y "%~dp0supabase\02_rls_admin_hardening.sql" "%TARGET%supabase\02_rls_admin_hardening.sql" >nul
copy /Y "%~dp0admin_and_storefront_patch\ofra-customization-patch.css" "%TARGET%admin\ofra-customization-patch.css" >nul
copy /Y "%~dp0admin_and_storefront_patch\ofra-customization-patch.js" "%TARGET%admin\ofra-customization-patch.js" >nul
copy /Y "%~dp0admin_and_storefront_patch\ofra-customization-patch.css" "%TARGET%storefront\ofra-customization-patch.css" >nul
copy /Y "%~dp0admin_and_storefront_patch\ofra-customization-patch.js" "%TARGET%storefront\ofra-customization-patch.js" >nul
copy /Y "%~dp0flutter_app\lib\features\products\data\product_model.dart" "%TARGET%flutter_app\lib\features\products\data\product_model.dart" >nul
copy /Y "%~dp0flutter_app\lib\features\checkout\presentation\viewmodels\checkout_viewmodel.dart" "%TARGET%flutter_app\lib\features\checkout\presentation\viewmodels\checkout_viewmodel.dart" >nul

echo Done! Folder structure prepared and files placed at: "%TARGET%"
pause
