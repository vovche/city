"""Fixed baking table for the 28 MakeHuman body variants (offline build input).

Each entry is one baked body/skeleton mesh in public/people/bodies/body-<id>.glb.
Hair style indices: 0 short04 (flat-top), 1 short01 (spiky), 2 long01 (long),
3 fedora (cap), 4 none (bald), 5 bob02 (bob), 6 ponytail01, 7 braid01.
Outfits and shoes are MakeHuman system assets (CC0). Race values blend
african/asian/caucasian targets; they sum to 1.
"""

# Style list in runtime order; matches the hair meshes baked into every body.
HAIR_ASSETS = [
    ("short04", "hair", "hair/short04/short04.mhclo"),
    ("short01", "hair", "hair/short01/short01.mhclo"),
    ("long01", "hair", "hair/long01/long01.mhclo"),
    ("fedora", "clothes", "clothes/fedora01/fedora01.mhclo"),
    (None, None, None),
    ("bob02", "hair", "hair/bob02/bob02.mhclo"),
    ("ponytail01", "hair", "hair/ponytail01/ponytail01.mhclo"),
    ("braid01", "hair", "hair/braid01/braid01.mhclo"),
]

# Hair colour palette (sRGB hex): natural, child-friendly tones.
HAIR_COLORS = {
    "black": "#1c1714",
    "dark": "#2e2118",
    "brown": "#4a2f1e",
    "chestnut": "#5c3a22",
    "blond": "#9a7a45",
    "light": "#b89355",
    "auburn": "#6b3320",
    "grey": "#8a8884",
    "silver": "#c0bdb6",
}
ALT_HAIR = {
    "black": "dark",
    "dark": "brown",
    "brown": "chestnut",
    "chestnut": "blond",
    "blond": "light",
    "light": "chestnut",
    "auburn": "dark",
    "grey": "silver",
    "silver": "grey",
}


def _v(
    category, gender, age, muscle, weight, height, proportions, cupsize, firmness,
    race, outfit, shoes, hair_style, hair_color, shirt, pants, skin,
):
    return {
        "category": category,
        "gender": gender,
        "age": age,
        "muscle": muscle,
        "weight": weight,
        "height": height,
        "proportions": proportions,
        "cupsize": cupsize,
        "firmness": firmness,
        "race": {"african": race[0], "asian": race[1], "caucasian": race[2]},
        "outfit": outfit,
        "shoes": shoes,
        "hairStyle": hair_style,
        "hairColor": hair_color,
        "npc": {"shirt": shirt, "pants": pants, "skin": skin},
        "alt": {
            "shirt": (shirt + 3) % 10,
            "pants": (pants + 3) % 8,
            "skin": skin,
            "hair": ALT_HAIR[hair_color],
        },
    }


VARIANTS = [
    # --- women (0-5): different builds, races, outfits -----------------------
    _v("woman", 0, 0.50, 0.42, 0.46, 0.50, 0.54, 0.46, 0.5, (0.0, 0.1, 0.9),
       "female_casualsuit01", "shoes03", 2, "brown", 2, 0, 0),
    _v("woman", 0, 0.53, 0.48, 0.58, 0.57, 0.52, 0.52, 0.5, (0.65, 0.0, 0.35),
       "female_casualsuit02", "shoes01", 5, "black", 5, 1, 4),
    _v("woman", 0, 0.56, 0.45, 0.63, 0.46, 0.50, 0.58, 0.5, (0.0, 0.35, 0.65),
       "female_elegantsuit01", "shoes05", 7, "dark", 9, 7, 3),
    _v("woman", 0, 0.51, 0.62, 0.42, 0.60, 0.57, 0.42, 0.5, (0.15, 0.0, 0.85),
       "female_sportsuit01", "shoes02", 6, "light", 4, 0, 1),
    _v("woman", 0, 0.58, 0.40, 0.55, 0.44, 0.48, 0.55, 0.5, (0.85, 0.0, 0.15),
       "female_casualsuit02", "shoes04", 5, "black", 3, 1, 5),
    _v("woman", 0, 0.50, 0.46, 0.50, 0.53, 0.56, 0.50, 0.5, (0.0, 0.2, 0.8),
       "female_casualsuit01", "shoes06", 0, "chestnut", 1, 6, 2),

    # --- men (6-11) ----------------------------------------------------------
    _v("man", 1, 0.50, 0.60, 0.52, 0.55, 0.54, 0.5, 0.5, (0.0, 0.1, 0.9),
       "male_casualsuit02", "shoes02", 0, "dark", 0, 1, 0),
    _v("man", 1, 0.55, 0.72, 0.47, 0.60, 0.52, 0.5, 0.5, (0.55, 0.0, 0.45),
       "male_casualsuit03", "shoes04", 1, "black", 2, 0, 4),
    _v("man", 1, 0.52, 0.48, 0.60, 0.48, 0.50, 0.5, 0.5, (0.0, 0.35, 0.65),
       "male_casualsuit04", "shoes01", 0, "brown", 6, 3, 2),
    _v("man", 1, 0.60, 0.55, 0.66, 0.52, 0.55, 0.5, 0.5, (0.1, 0.0, 0.9),
       "male_casualsuit05", "shoes06", 7, "grey", 4, 4, 0),
    _v("man", 1, 0.50, 0.64, 0.50, 0.63, 0.58, 0.5, 0.5, (0.0, 0.15, 0.85),
       "male_worksuit01", "shoes02", 0, "auburn", 3, 2, 1),
    _v("man", 1, 0.57, 0.44, 0.56, 0.46, 0.48, 0.5, 0.5, (0.4, 0.0, 0.6),
       "male_elegantsuit01", "shoes05", 0, "black", 9, 7, 3),

    # --- teen girls (12-15) --------------------------------------------------
    _v("teenGirl", 0, 0.40, 0.44, 0.42, 0.50, 0.55, 0.40, 0.5, (0.0, 0.1, 0.9),
       "female_casualsuit01", "shoes03", 6, "blond", 2, 1, 0),
    _v("teenGirl", 0, 0.43, 0.50, 0.46, 0.54, 0.53, 0.44, 0.5, (0.5, 0.0, 0.5),
       "female_casualsuit02", "shoes01", 5, "dark", 7, 0, 4),
    _v("teenGirl", 0, 0.38, 0.42, 0.40, 0.47, 0.57, 0.38, 0.5, (0.0, 0.25, 0.75),
       "female_sportsuit01", "shoes02", 7, "brown", 1, 2, 1),
    _v("teenGirl", 0, 0.42, 0.46, 0.44, 0.52, 0.51, 0.42, 0.5, (0.85, 0.0, 0.15),
       "female_casualsuit01", "shoes04", 6, "black", 4, 1, 5),

    # --- teen boys (16-19) ---------------------------------------------------
    _v("teenBoy", 1, 0.41, 0.52, 0.46, 0.52, 0.54, 0.5, 0.5, (0.0, 0.1, 0.9),
       "male_casualsuit02", "shoes02", 1, "brown", 1, 1, 0),
    _v("teenBoy", 1, 0.44, 0.56, 0.44, 0.56, 0.52, 0.5, 0.5, (0.45, 0.0, 0.55),
       "male_casualsuit04", "shoes04", 0, "black", 3, 0, 4),
    _v("teenBoy", 1, 0.39, 0.50, 0.48, 0.49, 0.56, 0.5, 0.5, (0.0, 0.3, 0.7),
       "male_casualsuit03", "shoes01", 1, "dark", 6, 3, 2),
    _v("teenBoy", 1, 0.43, 0.58, 0.42, 0.54, 0.50, 0.5, 0.5, (0.1, 0.0, 0.9),
       "male_casualsuit06", "shoes02", 0, "blond", 5, 1, 1),

    # --- children (20-23) ----------------------------------------------------
    _v("girl", 0, 0.14, 0.45, 0.45, 0.50, 0.55, 0.35, 0.5, (0.0, 0.1, 0.9),
       "female_casualsuit02", "shoes03", 5, "light", 3, 1, 0),
    _v("girl", 0, 0.17, 0.42, 0.42, 0.50, 0.53, 0.35, 0.5, (0.45, 0.0, 0.55),
       "female_sportsuit01", "shoes01", 7, "dark", 2, 4, 4),
    _v("boy", 1, 0.13, 0.50, 0.46, 0.50, 0.55, 0.5, 0.5, (0.0, 0.15, 0.85),
       "male_casualsuit04", "shoes02", 1, "brown", 4, 3, 0),
    _v("boy", 1, 0.16, 0.48, 0.44, 0.50, 0.52, 0.5, 0.5, (0.7, 0.0, 0.3),
       "male_casualsuit02", "shoes04", 0, "black", 3, 1, 5),

    # --- elderly (24-27) -----------------------------------------------------
    _v("oldWoman", 0, 0.86, 0.34, 0.56, 0.42, 0.48, 0.45, 0.5, (0.0, 0.1, 0.9),
       "female_elegantsuit01", "shoes05", 5, "silver", 6, 6, 1),
    _v("oldWoman", 0, 0.92, 0.32, 0.50, 0.46, 0.46, 0.42, 0.5, (0.15, 0.0, 0.85),
       "female_casualsuit02", "shoes01", 5, "grey", 9, 1, 2),
    _v("oldMan", 1, 0.87, 0.38, 0.55, 0.44, 0.48, 0.5, 0.5, (0.0, 0.1, 0.9),
       "male_elegantsuit01", "shoes05", 0, "silver", 9, 7, 1),
    _v("oldMan", 1, 0.93, 0.40, 0.47, 0.48, 0.50, 0.5, 0.5, (0.25, 0.0, 0.75),
       "male_worksuit01", "shoes02", 0, "grey", 4, 2, 2),
]

for _variant in VARIANTS:
    assert _variant["hairColor"] in HAIR_COLORS
    assert _variant["alt"]["hair"] in HAIR_COLORS
