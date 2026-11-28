// Paths are relative to the built game document, on disk or on a web server.
(() => {
  "use strict";
  const asset = (filename) => "assets/draw/" + filename;
  const entry = (id) => ({
    wide: asset(id + "-entry-wide.mp4"),
    portrait: asset(id + "-entry-portrait.mp4"),
    frames: asset(id + "-entry-wide.webp"),
    verticalFrames: asset(id + "-entry-portrait.webp"),
  });
  const heroes = {};
  for (const id of ["ship-28", "ship-55", "ship-170", "ship-175", "ship-149", "ship-63", "ship-27"]) {
    heroes[id] = {
      entry: entry(id),
      poster: asset(id + "-poster.webp"),
      verticalPoster: asset(id + "-vertical-poster.webp"),
      wide: asset(id + "-wide.mp4"),
      wideFirst: asset(id + "-wide.webp"),
      wideVertical: asset(id + "-wide-portrait.mp4"),
      wideVerticalFirst: asset(id + "-wide-portrait.webp"),
      hold: asset(id + "-hold.mp4"),
      holdVertical: asset(id + "-hold-portrait.mp4"),
    };
  }
  for (const ship of WishAssets.orbitIds) {
    const id = "ship-" + ship;
    const orbit = (orientation, ext) => asset(id + "-orbit-" + orientation + "." + ext);
    heroes[id] = {
      entry: entry(id),
      poster: orbit("wide", "webp"),
      verticalPoster: orbit("portrait", "webp"),
      wide: orbit("wide", "mp4"),
      wideFirst: orbit("wide", "webp"),
      wideVertical: orbit("portrait", "mp4"),
      wideVerticalFirst: orbit("portrait", "webp"),
      hold: orbit("wide", "mp4"),
      holdVertical: orbit("portrait", "mp4"),
      orbit: true,
    };
  }
  for (const [ship, berth] of Object.entries(WishAssets.commercials)) {
    const id = "ship-" + ship;
    const path = (shot, layout, extension) => asset(id + "-" + shot + "-" + layout + "." + extension);
    heroes[id] = {
      entry: entry(id),
      poster: path(berth, "wide", "webp"),
      verticalPoster: path(berth, "portrait", "webp"),
      wide: path("commercial", "wide", "mp4"),
      wideFirst: path("commercial", "wide", "webp"),
      wideVertical: path("commercial", "portrait", "mp4"),
      wideVerticalFirst: path("commercial", "portrait", "webp"),
      hold: path(berth, "wide", "mp4"),
      holdVertical: path(berth, "portrait", "mp4"),
    };
  }
  window.DRAW_MEDIA = {
    heroes,
    gear: { helmet: asset("helmet.webp"), pistol: asset("pistol.webp"), rifle: asset("rifle.webp") },
    reader: { src: asset("reader.mp4"), first: asset("reader-first.webp"), durationMs: 1500 },
    catalogueEntry: entry("catalogue"),
    port: {
      still: asset("port-closed-wide.webp"),
      verticalStill: asset("port-closed-portrait.webp"),
    },
    contact: {
      scanMs: 1800,
      pinsMs: [720, 860, 1000, 1140],
      missMs: 1280,
      fifthMs: 375,
      entryMs: 708.333,
      detailMs: 2250,
      wideMs: 3916.667,
      nameMs: 4875,
      variantMs: 541.667,
      roomReturnMs: 9290,
    },
  };
})();
