# 庭を1年かけて横切る亀の絵

`public/meguru/assets/garden-turtle/` の16枚（右向き・左向き × 4つの足の出し方 × 日かげ・日なた）と、`src/lib/garden-light.json`（芝生の日当たりの表）を作るもの。しくみは `docs/echo-evolution.md` の「庭を1年かけて横切る亀」。

    BPY=<bpy（Blender）の入った python3> bash tools/garden-turtle/build.sh all

- いるもの：numpy・opencv-python・Pillow（ふつうの python3）、bpy（描くときだけ）。`build.sh finish` なら Blender はいらない（描いたものが `tools/work/final/` に残っているとき）。
- 途中のものは `tools/work/`、できあがりは `tools/out/` に出る（どちらもリポジトリには入れない）。`tools/out/webp/*.webp` を `public/meguru/assets/garden-turtle/` へ、`light-lawn.json` を `src/lib/garden-light.json` へ写す。絵を差し替えたら、`src/components/GardenTurtle.tsx` の `?v=` を1つ上げる。
- 流れ：`form.py`・`turtle.py`（体の形と模様）→ `render.py`（Blender で描く）→ `finish.py`（庭の絵の筆のタッチをつける）→ `export.py`（WebP）→ `lightmap.py`（日当たり）→ `measure.py`（置くための数字）→ `show.py`・`check.py`・`match.py`（見くらべる・確かめる）。
- 置くための数字：絵は 720×312、足もとのまん中が (462, 196)、頭からしっぽまで 480 画素＝24 cm。`GardenTurtle.tsx` の `ART` と同じ。
