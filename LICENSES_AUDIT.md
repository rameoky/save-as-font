# Save as Font — Аудит лицензий шрифтов и материалов

Проверка проведена напрямую по встроенным таблицам `name` (Windows / Mac) всех файлов `.otf` / `.ttf` в `public/fonts/`, сопроводительным `readme.txt` / `.txt` и происхождению визуальных материалов.

---

## 1. Интерфейсные шрифты

| Файл | Лицензия | Статус | Комментарий |
| --- | --- | --- | --- |
| `Nunito-Variable.ttf`, `Nunito-VariableItalic.ttf` | **SIL Open Font License 1.1 (OFL)** | ✅ Свободно | Полностью открытый шрифт, можно хостить и распространять |
| `HelveticaRounded-Bold.otf` | **© 1990 Adobe Systems Inc. (Commercial)** | ⚠️ Коммерческий | Проприетарный шрифт Adobe. Для публичного веб-релиза требуется веб-лицензия или замена на открытый округлый гротеск (например, `Nunito` / `Varela Round` / `Rubik`) |

---

## 2. Шрифты кейсов (`public/fonts/title/`)

### ✅ Свободные / Открытые / Public Domain / Собственные
| Файл | Кейс | Лицензия / Источник | Статус |
| --- | --- | --- | --- |
| `ChampFleury-Regular.otf` | Champ Fleury | Оцифровка по гравюрам 1529 г. (Public Domain) | ✅ Безопасно |
| `LettresFantastiques-Regular.otf` | Lettres Fantastiques | Оцифровка по гравюрам 1529 г. (Public Domain) | ✅ Безопасно |
| `ArchitectonischesAlphabet.otf` | Architectonisches | Оцифровка по гравюрам 1773 г. (Public Domain) | ✅ Безопасно |
| `AlphabetDiabolique.otf` | Alphabet Diabolique | Оцифровка по гравюрам 1834 г. (Public Domain) | ✅ Безопасно |
| `Cmc7.ttf` | CMC-7 | **Public Domain** (Harold Lohner, 1998 — подтверждено `CMC7.txt`) | ✅ Безопасно |
| `Pinewood.ttf` | Rustic | **Shareware 1993** (R. W. Mueller — свободная редистрибуция разрешена при сохранении файла без изменений, `readme.txt`) | ✅ С атрибуцией |
| `FungalVF.ttf` | Fungal | **Velvetyne / Open Source** (Studio Triple, 2022) | ✅ Свободно |
| `OuvrieresGX.ttf` | Les Ouvrières | **Velvetyne / Open Source** (Laure Azizi, 2023–2024) | ✅ Свободно |
| `OcclusionGrotesque-Year0..4.ttf` | Occlusion Grotesque | Учебный/авторский проект Bjørn Karmann (свободный доступ) | ✅ С атрибуцией |
| `Venice.otf`, `KaikBerlin-Regular.otf` | Venezia / Berlin | Партнёрский проект с **käik / Vanök Regular** (2026) | ✅ По соглашению с авторами |

### ⚠️ Коммерческие и Trial-шрифты (требуют внимания перед публичным релизом)
| Файл | Кейс | Лицензия из `name`-таблицы | Риск и рекомендация |
| --- | --- | --- | --- |
| `Menschenalphabet.otf` | Menschenalphabet | `© 1997 ingoFont Augsburg / Ingo Zimmermann` (`ingofonts.com`) | ⚠️ Проприетарный. Убрать прямую кнопку скачивания при публичном релизе |
| `Metropolitaines-Regular.otf` | Metropolitaines | `© 1993 PhotoLettering, Inc.` | ⚠️ Проприетарный. Убрать прямую кнопку скачивания при публичном релизе |
| `BD-Geminis.otf` | Gemini Computer | `Buro Destruct Font Software License` (`typedifferent.com`) | ⚠️ Коммерческий. Запрещена редистрибуция — отключить скачивание для публичного деплоя |
| `PingPong-Regular.otf` | Ping Pong | `Ping-Pong Nowy © 2022 Capitalics` | ⚠️ Коммерческий. Запрещена редистрибуция — отключить скачивание, оставить только ссылку на `Capitalics / Typoteka.pl` |
| `Data70.ttf` | *(не используется в DOM)* | `© 2005–2006 Linotype / ITC` | ⚠️ Неиспользуемый коммерческий файл — рекомендуется удалить из `public/fonts/title/` |
| `ExposureTrialVAR*.ttf` | Exposure | `205TF — "This is not a free font"` (Trial) | ⚠️ Trial-лицензия: разрешён только тест, **нельзя** давать кнопку скачивания или использовать в коммерческом продакшене без лицензии |
| `HistoryxsTRIAL-01..21.woff2` | History | Typotheque **Trial** | ⚠️ Trial-версия для ознакомления; только интерактивное превью без редистрибуции |
| `TRIAL-PlainText-Segmentor-01..05VF.ttf` | Segmentor | Эксклюзивный **Trial** от Мэлина Нямцу | ✅ Предоставлен автором для проекта (без прямой раздачи файлов третьим лицам) |

---

## 3. Визуальные и архивные материалы

- **Глава 1 (1390–1845 — Taccuino, Champ Fleury, Menschenalphabet, Nova Alphati, Alfabeto figurato, Architectonisches, Alphabet Diabolique, Gothique Composée, Alfabeto pittorico, Rustic specimen)**: все оригинальные произведения находятся в **Public Domain** (XIV–XIX вв.); под каждым материалом проставлена кликабельная подпись и ссылка на архив (Biblioteca Civica Angelo Mai, Gallica BnF, Public Domain Review, The Met, Internet Archive, Letterform Archive, Hoefler&Co, Fonts In Use).
- **Глава 2 (1900–1974 — Metropolitaines, Abeceda, Super-Veloz, Gemini Computer, Body Type, Ping Pong)**:
  - `Fontes Artistiques` (1907) — **Public Domain**.
  - `Abeceda` (1926), `Super-Veloz` (книга Letterform Archive), обложки `Burning Spear` (1976), `Traffic` (1970), `Modern Graphics` (1969), `Mort Garson`, `Pubblicità in Italia` (1964–1965), `Body Type` (1970), `Ping Pong` (1974) — охраняются авторским правом; используются в **учебно-исследовательских и критических целях** (цитирование в образовательном проекте НИУ ВШЭ) с указанием авторов и прямыми ссылками на **Fonts In Use**, **Letterform Archive**, **Typoteka.pl**, **Dutch Graphic Roots** и **People's GD Archive**.
  - **Модули `Super-Veloz` (`modules.json`)**: векторные формы исторических литер Жоана Трошута (1942), взятые из образовательного проекта `superveloz.net` (Letterform Archive Books) — рекомендуется явная ссылка на `superveloz.net` и `Letterform Archive` (добавлена под книгой и в Источниках).
- **Главы 3–4 (2008–2026)**: современная документация проектов (Typotheque, Jelte van Abbema, Bjørn Karmann, Kontrapunkt, Elias Hanzer, Pentagram, Velvetyne, 205TF, Jake Richardson, Paul Eslage, ErrorErrorStudio, Nightjar Type, Mălin Neamțu, Jane Berezhna, käik / Vanök Regular) — используется в образовательно-обзорных целях с прямыми подписями и ссылками на авторов под каждым блоком и в футере `CreditsSection`.
