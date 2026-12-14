import java.net.URI

plugins {
    id("com.android.application")
}

val debugWebUrl = providers.gradleProperty("pomodoroWebUrl")
    .orElse("https://wannabe-ketchup.com/")
    .get()
val debugWebUri = URI(debugWebUrl)
require(
    debugWebUri.userInfo == null &&
        !debugWebUri.host.isNullOrEmpty() &&
        (
            debugWebUri.scheme == "https" ||
                (debugWebUri.scheme == "http" && debugWebUri.host in setOf("127.0.0.1", "localhost"))
        )
) {
    "pomodoroWebUrl은 HTTPS 주소 또는 로컬 개발용 HTTP 주소여야 합니다."
}

android {
    namespace = "com.wannabeketchup.pomodoro"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.wannabeketchup.pomodoro"
        minSdk = 30
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "WEB_URL", "\"https://wannabe-ketchup.com/\"")
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "WEB_URL", "\"$debugWebUrl\"")
        }
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
