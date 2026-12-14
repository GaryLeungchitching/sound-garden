"""Render the local campus basemap from attributed OpenStreetMap geometry.

The optional --import-osm path extracts only geometry and map tags from an OSM
API response, dropping contributor/account metadata. Normal runs are offline.
"""
import argparse
import json
import math
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape


ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "assets" / "tsinghua-campus-geodata.json"
WIDTH, HEIGHT = 1440, 1200
NORTH, SOUTH, CENTER_LON = 40.0135, 39.9904, 116.3206
SCALE = HEIGHT / (NORTH - SOUTH)
COS = math.cos(math.radians(40))


def project(lon, lat):
    return [(lon - CENTER_LON) * COS * SCALE + WIDTH / 2, (NORTH - lat) * SCALE]


def import_osm(path):
    root = ElementTree.parse(path).getroot()
    nodes = {n.attrib["id"]: [float(n.attrib["lon"]), float(n.attrib["lat"])]
             for n in root.findall("node")}
    features = []
    kept_tags = {"name", "name:en", "highway", "building", "natural", "water",
                 "landuse", "leisure", "amenity", "waterway", "man_made",
                 "barrier", "area", "sport"}
    for way in root.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")
                if t.attrib["k"] in kept_tags}
        if not tags and way.attrib["id"] not in ("30663333", "515228725", "515228729"):
            continue
        coords = [nodes[n.attrib["ref"]] for n in way.findall("nd") if n.attrib["ref"] in nodes]
        if len(coords) > 1:
            features.append({"id": int(way.attrib["id"]), "tags": tags, "coordinates": coords})
    data = {"attribution": "© OpenStreetMap contributors", "license": "ODbL-1.0",
            "source": "https://api.openstreetmap.org/api/0.6/map?bbox=116.305,39.992,116.337,40.019",
            "coordinateSystem": "WGS84", "features": features}
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def path(coords, closed=False):
    p = [project(*c) for c in coords]
    return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in p) + ("Z" if closed else "")


def join_boundary(features):
    segments = [f["coordinates"][:] for f in features if f["id"] in (30663333, 515228725, 515228729)]
    result = segments.pop(0)
    while segments:
        for i, segment in enumerate(segments):
            if result[-1] == segment[0]:
                result.extend(segment[1:])
            elif result[-1] == segment[-1]:
                result.extend(segment[-2::-1])
            elif result[0] == segment[-1]:
                result = segment[:-1] + result
            elif result[0] == segment[0]:
                result = segment[:0:-1] + result
            else:
                continue
            segments.pop(i)
            break
        else:
            raise ValueError("Campus boundary segments do not join")
    if result[0] != result[-1]:
        raise ValueError("Campus boundary is not closed")
    return result


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--import-osm", type=Path)
    options = args.parse_args()
    if options.import_osm:
        import_osm(options.import_osm)
    data = json.loads(DATA.read_text(encoding="utf-8"))
    features = data["features"]
    campus = path(join_boundary(features), True)
    layers = {k: [] for k in ("land", "water", "road-outline", "roads", "arteries", "buildings", "labels")}
    widths = {"trunk": 14, "primary": 14, "secondary": 11, "tertiary": 9,
              "residential": 7, "unclassified": 6, "service": 4, "living_street": 5,
              "pedestrian": 4, "footway": 1.8, "path": 1.8, "cycleway": 2, "steps": 1.5}
    for f in features:
        t, coords = f["tags"], f["coordinates"]
        closed = coords[0] == coords[-1]
        d = path(coords, closed)
        if closed and (t.get("natural") in ("wood", "scrub", "grassland") or
                       t.get("landuse") in ("grass", "forest", "meadow", "recreation_ground") or
                       t.get("leisure") in ("park", "garden", "pitch", "golf_course")):
            fill = "#103d40" if t.get("leisure") != "pitch" else "#184955"
            layers["land"].append(f'<path d="{d}" fill="{fill}"/>')
        if closed and (t.get("natural") == "water" or t.get("waterway") == "riverbank"):
            layers["water"].append(f'<path d="{d}" fill="#093b57" stroke="#2189a9" stroke-width="1.5"/>')
        if t.get("waterway") in ("stream", "canal", "river"):
            layers["water"].append(f'<path d="{d}" fill="none" stroke="#2e9cb9" stroke-width="5"/>')
        kind = t.get("highway", "")
        if kind in widths and t.get("area") != "yes":
            w = widths[kind]
            if w >= 4:
                layers["road-outline"].append(f'<path d="{d}" stroke-width="{w + 1.8}"/>')
            layers["roads"].append(f'<path d="{d}" stroke-width="{w}" opacity="{.85 if w >= 4 else .4}"/>')
            if t.get("name") in ("清华路", "学堂路", "新民路", "紫荆路"):
                layers["arteries"].append(f'<path d="{d}"/>')
        if t.get("building") and closed:
            fill, stroke = ("#513979", "#d89cff") if f["id"] == 1178099039 else ("#1d4565", "#58a1c5")
            layers["buildings"].append(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="1"/>')

    # Landmark/road anchors follow OSM geometry; district labels name broad areas.
    labels = [
        (116.3247, 40.0100, "紫荆学生公寓", "district"),
        (116.3132, 40.0074, "西北社区", "district"),
        (116.3260, 40.0045, "教学科研区", "district"),
        (116.3140, 39.9953, "教工住宅区", "district"),
        (116.3070, 40.0050, "圆明园", "district"),
        (116.3183, 40.0025, "大礼堂", "landmark"),
        (116.3185, 40.0036, "图书馆", "landmark"),
        (116.3167, 40.0020, "水木清华", "water-label"),
        (116.3137, 40.0005, "近春园", "water-label"),
        (116.3266, 40.0010, "主楼", "landmark"),
        (116.3298, 40.0007, "艺术博物馆", "landmark"),
        (116.3266, 39.9952, "东南门", "landmark"),
        (116.316334, 40.009081, "北门", "landmark"),
        (116.3201, 39.9995, "清 华 路", "road-label"),
        (116.3251, 40.0078, "紫 荆 路", "road-label"),
        (116.32435, 40.0056, "新 民 路", "road-label"),
    ]
    for lon, lat, label, cls in labels:
        x, y = project(lon, lat)
        layers["labels"].append(f'<text x="{x:.1f}" y="{y:.1f}" class="{cls}">{escape(label)}</text>')
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}">
<title>清华大学校园地图</title>
<desc>依据 OpenStreetMap 道路、建筑、水系及大学边界绘制。WGS84 等距近似投影，北向上。© OpenStreetMap contributors, ODbL。</desc>
<defs><clipPath id="campus"><path d="{campus}"/></clipPath><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#3a99bc" stroke-opacity=".16" stroke-width=".8"/><circle cx="0" cy="0" r="1.4" fill="#65d3f1" opacity=".4"/></pattern><filter id="roadGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter></defs>
<style>text{{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif;text-anchor:middle;paint-order:stroke;stroke:#081d30;stroke-width:5;stroke-linejoin:round}}.district{{font-size:22px;fill:#69a2bb;letter-spacing:4px;stroke-width:7}}.landmark{{font-size:20px;fill:#c5ebff}}.water-label{{font-size:19px;fill:#73d9eb}}.road-label{{font-size:18px;fill:#a1edff;stroke:#0a243a}}</style>
<rect width="1440" height="1200" fill="#071624"/>
<path d="{campus}" fill="#10263a"/>
<g>{''.join(layers['land'])}</g>
<g>{''.join(layers['water'])}</g>
<g fill="none" stroke="#061422" stroke-linecap="round" stroke-linejoin="round">{''.join(layers['road-outline'])}</g>
<g fill="none" stroke="#3bb1cf" stroke-linecap="round" stroke-linejoin="round">{''.join(layers['roads'])}</g>
<g fill="none" stroke="#4be5ff" stroke-width="6" opacity=".38" filter="url(#roadGlow)">{''.join(layers['arteries'])}</g>
<g fill="none" stroke="#8bebff" stroke-width="2.3" opacity=".8">{''.join(layers['arteries'])}</g>
<g transform="translate(2 4)" stroke="#040e1b" stroke-width="5">{''.join(layers['buildings'])}</g>
<g>{''.join(layers['buildings'])}</g>
<path d="M0 0H1440V1200H0Z {campus}" fill="#030c18" fill-rule="evenodd" opacity=".45"/>
<path d="{campus}" fill="none" stroke="#a489ee" stroke-width="2.5" stroke-dasharray="10 6"/>
<rect width="1440" height="1200" fill="url(#grid)"/>
<g>{''.join(layers['labels'])}</g>
</svg>'''
    (ROOT / "assets" / "tsinghua-campus-map.svg").write_text(svg, encoding="utf-8")
    print(f"Rendered {len(features)} geographic features to assets/tsinghua-campus-map.svg")


if __name__ == "__main__":
    main()
