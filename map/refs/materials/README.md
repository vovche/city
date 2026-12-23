# Матеріали Охтирки

9 аркушів Gemini від користувача, 2026-12-12, 2720 × 1530. Оригінал `Gemini_Generated_Image_ye6uagye6uagye6u.jpeg` і копії з суфіксами (1)…(8) у порядку таблиці. Це орієнтири для типових моделей. За ними не можна встановити адресу, розміри або матеріал конкретної будівлі.

| Аркуш | Поверхні в бібліотеці Blender |
| --- | --- |
| school | school-bands, green-plinth |
| white-block | brick-white, brick-frieze |
| panel-high | panel-gray |
| panel-low | panel-low |
| red-block | brick-red, balcony |
| modern | modern-2000s, paving |
| red-house | red-brick, sheet-green |
| blue-house | white-blue, blue-wood, blue-door |
| silicate | silicate-trim, roof-slate |

`build_materials.mjs` задає прямокутники зразків Base Color у пікселях. Для фрагментів з орнаментом, балконами та дверима використовуйте одну UV-ділянку 0…1. Безшовність усіх зразків не гарантована. Значення шорсткості приблизні. Карти нормалей і шорсткості з колажів не прив’язані до тих самих швів. Зображення глибини, UV і затінення мають власну проєкцію, на UV також є написи. Їх залишено для порівняння.

З кореня репозиторію, з установленими залежностями Bun та Python, у чистий каталог:

```bash
W=$(mktemp -d)
python3 map/generator/build_house_facades.py --out "$W"
python3 map/generator/build_house_facades.py --out "$W" --check
```

У грі використовує `brick-red`, `brick-white`, `panel-gray` і чотири кладки у спільному атласі приватних будинків.
