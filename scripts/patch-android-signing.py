#!/usr/bin/env python3
"""CI 用：给 tauri android init 生成的 build.gradle.kts 接上正式签名配置。

Tauri 官方文档要求手动编辑该文件才会使用 keystore.properties；
gen/ 不提交进仓库，所以每次 CI 初始化后运行本脚本。接不上就报错退出，
避免产出未签名/签名不明的 APK 还被当成正式包发布。
"""
import pathlib
import sys

f = pathlib.Path("src-tauri/gen/android/app/build.gradle.kts")
if not f.exists():
    sys.exit(f"找不到 {f}，android init 可能失败")
t = f.read_text()
if "signingConfigs" in t:
    print("signingConfigs 已存在，跳过")
    raise SystemExit(0)
if "    buildTypes {" not in t:
    sys.exit("build.gradle.kts 里没有 buildTypes，模板结构已变化，需人工检查")

block = """    signingConfigs {
        create("release") {
            val props = java.util.Properties()
            val pf = rootProject.file("keystore.properties")
            if (pf.exists()) props.load(java.io.FileInputStream(pf))
            keyAlias = props["keyAlias"] as String
            keyPassword = props["keyPassword"] as String
            storeFile = file(props["storeFile"] as String)
            storePassword = props["storePassword"] as String
        }
    }
"""
t = t.replace("    buildTypes {", block + "    buildTypes {", 1)
if 'getByName("release") {' in t:
    t = t.replace(
        'getByName("release") {',
        'getByName("release") {\n            signingConfig = signingConfigs.getByName("release")',
        1,
    )
elif "release {" in t:
    t = t.replace(
        "release {",
        'release {\n            signingConfig = signingConfigs.getByName("release")',
        1,
    )
else:
    sys.exit("build.gradle.kts 里找不到 release buildType，需人工检查")
assert "signingConfigs.getByName" in t
f.write_text(t)
print("gradle 正式签名配置已接上")
