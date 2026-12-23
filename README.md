# Місто-герой

Охтирка у браузері: їздити й гуляти, літати, перебудовувати місто в редакторі.

```bash
bun run dev          # http://localhost:41060/ — перший запуск завантажить карту (~0,9 ГБ)
bun run map:build    # повністю перезібрати карту з даних, що лежать у репозиторії
```

Для гри потрібні лише [Bun](https://bun.sh) і Git. Для перезбірки карти — ще `uv` (Python 3.12) і
Blender 5.3; усі вхідні дані для неї вже в `map/inputs/` і `map/region-inputs/`. Як долучитися до
моделей будівель — у [CONTRIBUTING.md](CONTRIBUTING.md), загальні правила розробки — в
[AGENTS.md](AGENTS.md).

Оригінали згенерованих текстур і моделей (1,9 ГБ) потрібні лише тим, хто їх змінює:
`bun run sources:pull`, далі за [map/art-sources.md](map/art-sources.md).

Дані карти: © учасники OpenStreetMap (ODbL), Microsoft Building Footprints, Meta/WRI Canopy Height.
Текстура околиць: Contains modified Copernicus Sentinel data 2025, processed by ESA.

## License

Noncommercial: code under PolyForm Noncommercial 1.0.0, our art and map sources under CC BY-NC 4.0.
Third-party material keeps its own licences. See [NOTICE](NOTICE) and [THIRD_PARTY.md](THIRD_PARTY.md).
