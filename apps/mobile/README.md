# DiarySPO Mobile

Android-приложение электронного дневника на React и Capacitor. Показывает расписание и оценки, напрямую получает данные с `https://poo.tomedu.ru` и умеет уведомлять об изменениях оценок в фоне.

## Требования

- Bun;
- JDK 21 или новее;
- Android SDK 36;
- настроенные `JAVA_HOME` и `ANDROID_HOME`.

Установите зависимости из корня репозитория:

```bash
bun install
```

Скопируйте `apps/mobile/.env.example` в `apps/mobile/.env`. Для публикации
укажите в нём итоговые ссылки на юридические документы. При необходимости адрес
дневника можно изменить через `VITE_DIARY_URL`.

Для отправки статистики запусков и сессий в AppMetrica передайте Android API key
при сборке одним из способов:

```bash
export APPMETRICA_API_KEY=ваш_api_key
```

или добавьте параметр `-PAPPMETRICA_API_KEY=ваш_api_key` к вызову Gradle. Без
ключа приложение собирается, но AppMetrica не инициализируется.

## Debug APK

Из корня репозитория выполните:

```bash
bun run --cwd apps/mobile build:android
```

Если с метрикой:
```bash
APPMETRICA_API_KEY='ваш_api_key' bun run --cwd apps/mobile build:android
```

Готовый APK: `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

## Release APK и AAB

Перед сборкой:

1. Увеличьте `versionCode` и обновите `versionName` в
   `apps/mobile/android/app/build.gradle`.
2. Проверьте наличие файлов подписи:
   - `apps/mobile/android/signing/diaryspo-release.jks`;
   - `apps/mobile/android/keystore.properties`.

Из корня репозитория выполните:

```bash
bun run --cwd apps/mobile sync
cd apps/mobile/android
./gradlew clean assembleRelease bundleRelease
```

Если с метрикой:
```bash
bun run --cwd apps/mobile sync
cd apps/mobile/android
APPMETRICA_API_KEY='ваш_api_key' ./gradlew clean assembleRelease bundleRelease
```

Готовые файлы:

- `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`;
- `apps/mobile/android/app/build/outputs/bundle/release/app-release.aab`.

Файлы `diaryspo-release.jks` и `keystore.properties` не коммитятся. Храните их
в защищённой резервной копии: без прежнего ключа нельзя выпустить обновление
приложения с той же подписью.

## Реклама

Реклама включается только если приложение было открыто уже авторизованным.
Если пользователь вошёл только в текущей сессии, реклама появится со следующего
запуска; выход из аккаунта отключает её до перезапуска.

По умолчанию при открытии приложения раз в 12 часов показывается App Open Ad
(`R-M-20461125-4`). В «Настройках → Реклама» можно переключиться на верхний
баннер: он плавно скрывается, если 15 секунд нет объявления, и плавно
раскрывается после загрузки. Нативный контейнер баннера занимает место только
когда реально показан.

ID блоков: App Open Ad `R-M-20461125-4`, верхний баннер `R-M-20461125-2`.
Они заданы в `android/app/build.gradle` и переопределяются через
`-PYANDEX_BANNER_AD_UNIT_ID=...` и `-PYANDEX_APP_OPEN_AD_UNIT_ID=...`.

Промокод `yulia06` полностью отключает рекламу. Коды и их действия заданы в
`apps/web/src/shared/utils/promoCodes.ts`; введённые коды хранятся массивом в
`localStorage`. Удаление кода из реестра автоматически отключает его действие.

## OTA: обновление фронта без нового APK

Интерфейс можно выкатывать на `https://diary-spo.github.io/mobile/{stable|beta}/`
(zip + `manifest.json`). Приложение скачивает бандл через
`@capgo/capacitor-updater`. В манифесте поле `minNative` — минимальный
`versionCode` APK; если натив старше, пользователю предлагают RuStore.

**Версия фронта (OTA):** `"version"` в `apps/mobile/package.json`.
**Версия APK:** `versionName` в `android/app/build.gradle`.

Workflow публикует OTA только если:
1. фронт > APK по semver (иначе фронт уже внутри стора/APK);
2. на канале ещё нет `manifest.json` с этой version фронта.

Ручной `workflow_dispatch` с `force=true` обходит гейт.

Перед OTA без нового APK: подними только `apps/mobile/package.json`
(например `4.4.0` → `4.4.1`), `versionName` APK не трогай.

Каналы:

| Канал | URL | Откуда |
| --- | --- | --- |
| `stable` | `/mobile/stable/` | `main` (если фронт > APK) или manual |
| `beta` | `/mobile/beta/` | `pre-main` (если фронт > APK) или manual |

Локально:

```bash
bun run --cwd apps/mobile build
OTA_VERSION=4.4.1 OTA_CHANNEL=beta bun run --cwd apps/mobile pack:ota
```

Workflow: `.github/workflows/mobile-ota.yml`.

В приложении: «О приложении» → канал / проверка обновлений; в режиме
разработчика — принудительные сценарии OTA. Для сборки `INSTALL_SOURCE=rustore`
приложение также проверяет наличие новой версии APK через RuStore In-App Updates
SDK (10.5.2) и показывает штатное необязательное окно обновления. Сборки из
GitHub и с лендинга не используют этот SDK; обновления интерфейса через OTA
продолжают работать отдельно. Проверять сценарий RuStore нужно на устройстве
с установленным RuStore и опубликованной более новой версией приложения.

## CI: сборка APK/AAB и публикация лендинга

Workflow `.github/workflows/release-mobile.yml` запускается на push в `main` /
`pre-main` (и вручную). Он трижды собирает релиз с ключом AppMetrica и разным
`INSTALL_SOURCE`, поэтому в метрике видны 3 источника установок:

| Сборка | Канал | Куда летит |
| --- | --- | --- |
| `app-rustore.aab` | `rustore` | остаётся артефактом сборки (задел под автопубликацию в RuStore) |
| `app-github.apk` | `github` | в релиз (единственный файл релиза) |
| `app-landing.apk` | `landing` | артефактом в job лендинга, в `dist/` рядом с сайтом |

Канал запекается в `BuildConfig.INSTALL_SOURCE` и отправляется в AppMetrica
событием `install_source` при первом запуске (`DiaryApplication`).

Проверяемость сборок: для всех трёх файлов генерируется SLSA-аттестация
(`actions/attest-build-provenance`, проверка: `gh attestation verify
<файл> --owner Diary-SPO`) и SPDX SBOM (`release-files/sbom.spdx.json`
в артефактах сборки).

`main` публикует релиз `vX.Y.Z` (версия из `build.gradle`) и лендинг в корень
`gh-pages`; `pre-main` — canary-пререлиз `vX.Y.Z-canary.N` (тот же суффикс
зашит в `versionName` внутри APK) и лендинг в `gh-pages/pre/`.

Секреты репозитория: `APPMETRICA_API_KEY`, `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEY_ALIAS`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_PASSWORD`.
Keystore для CI можно получить из боевого: `base64 -w0 diaryspo-release.jks`.
Локальная сборка канала вручную: `./gradlew assembleRelease
-PAPPMETRICA_API_KEY=... -PINSTALL_SOURCE=landing`. Суффикс версии (для
canary): `-PVERSION_SUFFIX=-canary.1`. Без суффикса собирается чистый
релизный `versionName`.
