param([string]$srcPath); Copy-Item -Path $srcPath -Destination 'lib\features\storefront\presentation\screens\storefront_home_screen.dart' -Force; flutter analyze
