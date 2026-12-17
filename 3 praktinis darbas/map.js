import * as maplibregl from "https://unpkg.com/maplibre-gl@^6.18.0/dist/maplibre-gl.mjs";

const protocol = new pmtiles.Protocol();

maplibregl.addProtocol("pmtiles", protocol.tile);

const map = new maplibregl.Map({
    container: "map",
    style: "../topografinis.json",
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
    map.setStyle(`../${event.target.value}.json`);
}

const basemapTopo = document.getElementById("basemapTopo");
const basemapNatural = document.getElementById("basemapNatural");
const basemapOverview = document.getElementById("basemapOverview");

basemapTopo.onchange = changeBaseMap;
basemapNatural.onchange = changeBaseMap;
basemapOverview.onchange = changeBaseMap;
// WMS paslaugos
const wmsLayers = [
    {
        id: "miskai",
        checkbox: "wmsMiskai",
        project: "misku_teritorijos",
        layer: "misku_teritorijos"
    },
    {
        id: "takai",
        checkbox: "wmsTakai",
        project: "misku_takai",
        layer: "misku_takai"
    },
    {
        id: "rekreacija",
        checkbox: "wmsRekreacija",
        project: "rekreaciniai_objektai",
        layer: "rekreaciniai_objektai"
    }
];

function updateWmsLayers() {
    wmsLayers.forEach(item => {
        const checked = document.getElementById(item.checkbox).checked;

        if (checked && !map.getSource(item.id)) {
            map.addSource(item.id, {
                type: "raster",
                tiles: [
                    `http://localhost/qgisserver/${item.project}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${item.layer}&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true`
                ],
                tileSize: 256
            });

            map.addLayer({
                id: item.id,
                type: "raster",
                source: item.id
            });
        }

        if (!checked && map.getLayer(item.id)) {
            map.removeLayer(item.id);
            map.removeSource(item.id);
        }
    });

    // Sluoksnių išdėstymo tvarka
    wmsLayers.forEach(item => {
        if (map.getLayer(item.id)) {
            map.moveLayer(item.id);
        }
    });
}

wmsLayers.forEach(item => {
    document.getElementById(item.checkbox).onchange = updateWmsLayers;
});

// Atkurti teminius sluoksnius pakeitus foną
map.on("style.load", updateWmsLayers);
// PMTiles vandens telkiniai
function updateWaterLayer() {
    const checked = document.getElementById("pmtilesVanduo").checked;

    if (checked && !map.getSource("vanduo")) {
        const url = new URL(
            "../2 praktinis darbas/vandens_telkiniai.pmtiles",
            window.location.href
        ).href;

        map.addSource("vanduo", {
            type: "vector",
            url: `pmtiles://${url}`
        });

        const beforeId = wmsLayers.find(
            item => map.getLayer(item.id)
        )?.id;

        map.addLayer({
            id: "vanduo",
            type: "fill",
            source: "vanduo",
            "source-layer": "vandens_telkiniai",
            paint: {
                "fill-color": "#73AEC8",
                "fill-opacity": 0.85
            }
        }, beforeId);
    }

    if (!checked && map.getLayer("vanduo")) {
        map.removeLayer("vanduo");
        map.removeSource("vanduo");
    }
}

document.getElementById("pmtilesVanduo").onchange = updateWaterLayer;

map.on("style.load", updateWaterLayer);
// Atstumo ir ploto matavimo įskiepis
import("https://cdn.jsdelivr.net/npm/maplibre-gl-measures@0.0.20/+esm")
    .then(({ default: MeasuresExport }) => {
        const MeasuresControl = MeasuresExport.default ?? MeasuresExport;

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
    forwardGeocode: async (config) => {
        const query = config.query.toLowerCase();

        const features = miestai
            .filter(miestas => miestai.length &&
                miestas.name.toLowerCase().includes(query))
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
        maplibregl: maplibregl,
        placeholder: "Ieškoti miesto",
        zoom: 11,
        showResultsWhileTyping: true
    }),
    "top-left"
);