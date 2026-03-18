plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
}

android {
  namespace = "co.vidrieria.cotizador"
  compileSdk = 34

  defaultConfig {
    applicationId = "co.vidrieria.cotizador"
    minSdk = 24
    targetSdk = 34
    versionCode = 1
    versionName = "1.0.0"
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = "17"
  }
}

val webSrcDir = rootProject.projectDir.parentFile.resolve("www")
val webDstDir = project.projectDir.resolve("src/main/assets/www")

tasks.register<Copy>("syncWebAssets") {
  from(webSrcDir)
  into(webDstDir)
  include("**/*")
}

tasks.named("preBuild") {
  dependsOn("syncWebAssets")
}

dependencies {
  implementation("androidx.core:core-ktx:1.13.1")
  implementation("androidx.appcompat:appcompat:1.7.0")
}

