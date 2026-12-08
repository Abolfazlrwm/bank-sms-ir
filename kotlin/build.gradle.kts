import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("jvm") version "2.1.0"
    `java-library`
    `maven-publish`
}

group = "com.github.Abolfazlrwm"
version = System.getenv("VERSION")?.removePrefix("v") ?: "0.3.0"

repositories {
    mavenCentral()
}

java {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
    withSourcesJar()
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_11)
    }
}

dependencies {
    testImplementation(kotlin("test"))
    testImplementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
}

tasks.test {
    useJUnitPlatform()
    testLogging {
        events("failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

publishing {
    publications {
        create<MavenPublication>("maven") {
            artifactId = "bank-sms-ir"
            from(components["java"])
            pom {
                name.set("bank-sms-ir")
                description.set("Parse Iranian bank SMS into structured transactions. Zero dependencies.")
                url.set("https://github.com/Abolfazlrwm/bank-sms-ir")
                licenses {
                    license {
                        name.set("MIT")
                        url.set("https://opensource.org/licenses/MIT")
                    }
                }
            }
        }
    }
}

// Used by tools/parity.py:  ./gradlew -q parityDump -Pinput=in.json -Poutput=out.json
tasks.register<JavaExec>("parityDump") {
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("io.github.abolfazlrwm.banksms.ParityDumpKt")
    args(
        providers.gradleProperty("input").getOrElse(""),
        providers.gradleProperty("output").getOrElse(""),
    )
}
