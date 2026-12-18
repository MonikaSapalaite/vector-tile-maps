import * as maplibregl from "https://unpkg.com/maplibre-gl@^6.18.0/dist/maplibre-gl.mjs";

// PMTiles formato registravimas
const protocol = new pmtiles.Protocol();

maplibregl.addProtocol("pmtiles", protocol.tile);

// Pradinis žemėlapis
const map = new maplibregl.Map({
    container: "map",
    style: "../apzvalginis.json",
    hash: true,
    center: [23.822, 55.297],
    zoom: 7
});

map.addControl(new maplibregl.NavigationControl(), "top-right");

map.addControl(new maplibregl.ScaleControl({
    unit: "metric"
}), "bottom-left");

// Foninių žemėlapių perjungimas
function changeBaseMap(event) {
    map.setStyle(`../${event.target.value}.json`, { diff: false });
}

const basemapOverview = document.getElementById("basemapOverview");
const basemapNatural = document.getElementById("basemapNatural");
const basemapTopo = document.getElementById("basemapTopo");

basemapOverview.onchange = changeBaseMap;
basemapNatural.onchange = changeBaseMap;
basemapTopo.onchange = changeBaseMap;

// Teminių sluoksnių valdymas
const wmsMiskai = document.getElementById("wmsMiskai");
const wmsTakai = document.getElementById("wmsTakai");
const wmsRekreacija = document.getElementById("wmsRekreacija");
const pmtilesVanduo = document.getElementById("pmtilesVanduo");

// WMS sluoksnio įjungimas arba išjungimas
function toggleWmsLayer(event) {

    const id = event.target.id;
    const url = event.target.value;

    if (!event.target.checked) {
        if (map.getLayer(id)) {
            map.removeLayer(id);
            map.removeSource(id);
        }

        return;
    }

    if (!map.getSource(id)) {

        map.addSource(id, {
            type: "raster",
            tiles: [url],
            tileSize: 256,
            attribution: id === "wmsMiskai"
                ? "GRPK"
                : "© OpenStreetMap contributors, Geofabrik"
        });

        map.addLayer({
            id: id,
            type: "raster",
            source: id,
            minzoom: id === "wmsTakai" ? 10 : 0
        });
    }

    orderLayers();
}

wmsMiskai.onchange = toggleWmsLayer;
wmsTakai.onchange = toggleWmsLayer;
wmsRekreacija.onchange = toggleWmsLayer;

// PMTiles vandens telkinių įjungimas ir išjungimas
function updateWaterLayer() {

    const checked = pmtilesVanduo.checked;

    if (checked && !map.getSource("vanduo")) {

        const url = new URL(
            "../2 praktinis darbas/vandens_telkiniai.pmtiles",
            window.location.href
        ).href;

        map.addSource("vanduo", {
            type: "vector",
            url: `pmtiles://${url}`,
            attribution: "GRPK"
        });

        map.addLayer({
            id: "vanduo",
            type: "fill",
            source: "vanduo",
            "source-layer": "vandens_telkiniai",

            paint: {
                "fill-color": "#73AEC8",
                "fill-opacity": 0.85
            }
        });
    }

    if (!checked && map.getLayer("vanduo")) {
        map.removeLayer("vanduo");
        map.removeSource("vanduo");
    }

    orderLayers();
}

pmtilesVanduo.onchange = updateWaterLayer;

// Teminių sluoksnių tvarka
function orderLayers() {

    const layers = [
        "vanduo",
        "wmsMiskai",
        "wmsTakai",
        "wmsRekreacija"
    ];

    layers.forEach(id => {
        if (map.getLayer(id)) {
            map.moveLayer(id);
        }
    });
}

// Sluoksnių atkūrimas pakeitus foninį žemėlapį
map.on("style.load", () => {

    updateWaterLayer();

    toggleWmsLayer({ target: wmsMiskai });
    toggleWmsLayer({ target: wmsTakai });
    toggleWmsLayer({ target: wmsRekreacija });

});
// Objektų atributinės informacijos peržiūra
map.on("click", async event => {

    if (!document.getElementById("identify").checked) return;

    const popup = new maplibregl.Popup({ maxWidth: "300px" })
        .setLngLat(event.lngLat)
        .setText("Ieškoma objekto...")
        .addTo(map);

    // Paspaudimo koordinatės ir WMS užklausos apimtis
    const point = maplibregl.MercatorCoordinate.fromLngLat(event.lngLat);
    const world = 40075016.68557849;

    const x = (point.x - 0.5) * world;
    const y = (0.5 - point.y) * world;

    const resolution = world / (512 * Math.pow(2, map.getZoom()));
    const half = 128 * resolution;

    const bbox = [
        x - half,
        y - half,
        x + half,
        y + half
    ].join(",");

    // WMS sluoksniai tikrinami nuo viršutinio iki apatinio
    const layers = [
        { checkbox: wmsRekreacija, title: "Rekreaciniai objektai" },
        { checkbox: wmsTakai, title: "Takų tinklas" },
        { checkbox: wmsMiskai, title: "Miškų teritorijos" }
    ];

    let failed = false;

    for (const layer of layers) {

        const input = layer.checkbox;

        if (!input.checked || !map.getLayer(input.id)) continue;

        if (input.id === "wmsTakai" && map.getZoom() < 12) continue;

        // GetFeatureInfo užklausos sudarymas
        const url = new URL(
            input.value.replace("{bbox-epsg-3857}", bbox)
        );

        url.searchParams.set("REQUEST", "GetFeatureInfo");
        url.searchParams.set("QUERY_LAYERS", url.searchParams.get("LAYERS"));
        url.searchParams.set("INFO_FORMAT", "application/json");
        url.searchParams.set("FEATURE_COUNT", "1");
        url.searchParams.set("I", "128");
        url.searchParams.set("J", "128");
        url.searchParams.set("FI_POINT_TOLERANCE", "10");
        url.searchParams.set("FI_LINE_TOLERANCE", "5");

        try {
            const response = await fetch(url);

            if (!response.ok) throw new Error("WMS užklausos klaida");

            const data = await response.json();

            if (data.features && data.features.length > 0) {

                popup.setDOMContent(
                    formatAttributes(
                        layer.title,
                        data.features[0].properties
                    )
                );

                return;
            }

        } catch (error) {
            failed = true;
            console.error("GetFeatureInfo klaida:", error);
        }
    }

    // PMTiles vandens telkiniai
    if (map.getLayer("vanduo")) {

        const features = map.queryRenderedFeatures(event.point, {
            layers: ["vanduo"]
        });

        if (features.length > 0) {

        popup.setDOMContent(
    formatAttributes(
        "Vandens telkiniai",
        features[0].properties
    )
);

            return;
        }
    }

    popup.setText(failed
    ? "Nepavyko gauti dalies sluoksnių informacijos."
    : "Šioje vietoje įjungtų teminių objektų nerasta.");

});

// Atributų pateikimas informaciniame lange
function formatAttributes(title, properties) {

    const labels = {
        name: "Pavadinimas",
        fclass: "Tipas",
        area_ha: "Plotas (ha)",
        plotas_ha: "Plotas (ha)"
    };

    const types = {
        camp_site: "Stovyklavietė",
        picnic_site: "Iškylavietė",
        viewpoint: "Apžvalgos aikštelė",
        cycleway: "Dviračių takas",
        footway: "Pėsčiųjų takas",
        path: "Takelis"
    };

    let text = title;

    Object.entries(properties || {}).forEach(([key, value]) => {

        if (value === null || value === "" ||
            key === "fid" || key === "osm_id") return;

        const displayed = key === "fclass"
            ? (types[value] || value)
            : value;

        text += "\n" + (labels[key] || key) + ": " + displayed;

    });

    const content = document.createElement("div");

const heading = document.createElement("strong");
heading.textContent = title;

content.appendChild(heading);
content.appendChild(
    document.createTextNode(text.slice(title.length))
);

return content;
}
// Atstumo ir ploto matavimas
import("https://cdn.jsdelivr.net/npm/maplibre-gl-measures@0.0.20/+esm")
    .then(({ default: MeasuresExport }) => {

        const MeasuresControl =
            MeasuresExport.default ?? MeasuresExport;

        map.addControl(new MeasuresControl(), "top-right");
    })

    .catch(error => {
        console.error("Matavimo įskiepio klaida:", error);
    });

// Lietuvos miestų paieška
const miestai = [
    { name: "Vilnius", coordinates: [25.2797, 54.6872] },
    { name: "Kaunas", coordinates: [23.9036, 54.8985] },
    { name: "Klaipėda", coordinates: [21.1443, 55.7033] },
    { name: "Šiauliai", coordinates: [23.3150, 55.9349] },
    { name: "Panevėžys", coordinates: [24.3634, 55.7348] },
    { name: "Alytus", coordinates: [24.0450, 54.3964] },
    { name: "Druskininkai", coordinates: [23.9870, 54.0157] },
    { name: "Palanga", coordinates: [21.0686, 55.9203] }
];

const geocoderApi = {

    forwardGeocode: async config => {

        const query = config.query.trim().toLowerCase();

        const features = miestai
            .filter(miestas =>
                miestas.name.toLowerCase().includes(query)
            )
            .map(miestas => ({

                type: "Feature",

                geometry: {
                    type: "Point",
                    coordinates: miestas.coordinates
                },

                center: miestas.coordinates,
                place_name: miestas.name,
                text: miestas.name,
                place_type: ["place"],
                properties: {}
            }));

        return { features };
    }
};

map.addControl(
    new MaplibreGeocoder(geocoderApi, {
        maplibregl,
        placeholder: "Ieškoti miesto",
        zoom: 11,
        showResultsWhileTyping: true
    }),
    "top-left"
);