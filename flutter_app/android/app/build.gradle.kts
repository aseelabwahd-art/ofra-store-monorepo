import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val signingPropertiesPath = System.getenv("OFRA_KEY_PROPERTIES")
    ?.trim()
    ?.takeIf { it.isNotEmpty() }
val signingPropertiesFile = signingPropertiesPath?.let { file(it) }
val signingProperties = Properties()
if (signingPropertiesFile?.isFile == true) {
    signingPropertiesFile.inputStream().use { signingProperties.load(it) }
}

val storeFilePath = signingProperties.getProperty("storeFile")
    ?.trim()
    ?.takeIf { it.isNotEmpty() }
val releaseStoreFile = storeFilePath?.let { file(it) }
val requiredSigningProperties = listOf("storePassword", "keyAlias", "keyPassword")
val releaseSigningReady =
    signingPropertiesFile?.isFile == true &&
        requiredSigningProperties.all {
            !signingProperties.getProperty(it).isNullOrBlank()
        } &&
        releaseStoreFile?.isFile == true
val releaseTaskRequested = gradle.startParameter.taskNames.any {
    it.contains("release", ignoreCase = true)
}

if (releaseTaskRequested && !releaseSigningReady) {
    throw GradleException(
        "Release signing requires OFRA_KEY_PROPERTIES with valid signing properties and keystore."
    )
}

android {
    namespace = "com.ofrastore.ofra_store_app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.ofrastore.ofra_store_app"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("release") {
            if (releaseSigningReady) {
                keyAlias = checkNotNull(signingProperties.getProperty("keyAlias"))
                keyPassword = checkNotNull(signingProperties.getProperty("keyPassword"))
                storeFile = releaseStoreFile
                storePassword = checkNotNull(signingProperties.getProperty("storePassword"))
            }
        }
    }

    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt")
            )
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
