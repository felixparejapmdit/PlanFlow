# Fonts, pictures and furniture

## Sample plans

All four come from American house catalogues printed in 1921. Wikimedia Commons lists each scan with no known copyright restrictions. They were cropped to one floor, turned grey and resized.

| File in `public/samples` | Catalogue | Scan |
|---|---|---|
| `radford-bungalow.jpg` | Home Plan Suggestions, Wm. A. Radford, 1921 | [14576584759](https://commons.wikimedia.org/wiki/File:Home_plan_suggestions_(1921)_(14576584759).jpg) |
| `radford-two-porches.jpg` | Home Plan Suggestions, Wm. A. Radford, 1921 | [14576536300](https://commons.wikimedia.org/wiki/File:Home_plan_suggestions_(1921)_(14576536300).jpg) |
| `gordon-front-hall.jpg` | Gordon-Van Tine Homes, Gordon-Van Tine Co., 1921 | [14595590728](https://commons.wikimedia.org/wiki/File:Gordon-Van_Tine_homes_(1921)_(14595590728).jpg) |
| `gordon-two-bedrooms.jpg` | Gordon-Van Tine Homes, Gordon-Van Tine Co., 1921 | [14759351136](https://commons.wikimedia.org/wiki/File:Gordon-Van_Tine_homes_(1921)_(14759351136).jpg) |

## Furniture

The 40 models in `public/furniture/kit.glb` come from [Furniture Kit 2.0](https://kenney.nl/assets/furniture-kit) by Kenney, which is in the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). `tools/pack-furniture.mjs` takes them out of the kit, gives their materials new names, and puts books on the bookcase. Sizes and colours are PlanFlow's own.

## Font

Barlow, by the Barlow Project Authors, under the [SIL Open Font License 1.1](../public/licences/barlow.txt). It is served from PlanFlow itself, not from a font service.

## Icon

Drawn for PlanFlow and covered by its MIT licence.

## Test data

The room finder was also measured on 400 plans from [ResPlan-FP](https://huggingface.co/datasets/Tristan12138/resplan-fp), under CC BY 4.0. Those plans aren't part of this repository.
