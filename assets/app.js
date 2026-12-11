/* SMR deployment map: one-page map with a QGIS-style layer panel. */
(function () {
  "use strict";
  const C = window.ATLAS_CONFIG;

  // ---------------------------------------------------------------- helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const nf0 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
  const numOrNull = (v) => (v === null || v === undefined || v === "" || v === "null" || !isFinite(Number(v)) ? null : Number(v));
  const hexA = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a ?? 1})`;
  };

  document.getElementById("site-title").textContent = C.title;
  document.title = C.title;
  const paperLink = document.getElementById("paper-link");
  if (C.paper && C.paper.url) {
    paperLink.href = C.paper.url;
    paperLink.textContent = C.paper.label || "Read the article";
    paperLink.hidden = false;
  }
  setupSources();
  const foot = document.getElementById("panel-foot");
  if (C.footer) foot.textContent = C.footer;
  if (C.logos && C.logos.length) {
    foot.append(h("span", { class: "panel-logos" }, ...C.logos.map((l) =>
      h("a", { href: l.href, target: "_blank", rel: "noopener", title: l.alt, class: l.caption ? "has-caption" : null },
        l.caption ? h("span", { class: "logo-caption" }, l.caption) : null,
        h("img", { src: l.src, alt: l.alt, style: `height:${l.height || 32}px` })))));
  }
  if (!C.footer && !(C.logos && C.logos.length)) foot.hidden = true;

  // ---------------------------------------------------------------- data and references
  // A button in the header opens a window with the data of each layer
  // and a numbered reference list (C.sources). {key} in a text cites a
  // reference; numbers follow the order of first citation.
  function setupSources() {
    const S = C.sources, dlg = document.getElementById("about");
    if (!S || !dlg || typeof dlg.showModal !== "function") return;
    const title = S.title || "Data and references";
    document.getElementById("about-title").textContent = title;
    const btn = document.getElementById("data-link");
    btn.textContent = title;
    btn.hidden = false;
    let built = false;
    btn.addEventListener("click", () => {
      if (!built) { buildSources(S, document.getElementById("about-body")); built = true; }
      dlg.showModal();
    });
    document.getElementById("about-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // click on the backdrop
  }
  function buildSources(S, body) {
    const refs = Object.assign({}, C.paper && C.paper.cite ? { paper: { text: C.paper.cite, url: C.paper.url } } : {}, S.references || {});
    const num = {}, order = [];
    const numberOf = (k) => {
      if (!refs[k]) { console.warn(`Unknown reference {${k}}`); return null; }
      if (!num[k]) { order.push(k); num[k] = order.length; }
      return num[k];
    };
    const goTo = (n) => (e) => {
      e.preventDefault();
      const li = body.querySelector(`#ref-${n}`);
      if (!li) return;
      li.scrollIntoView({ block: "center", behavior: "smooth" });
      li.classList.remove("flash"); void li.offsetWidth; li.classList.add("flash");
    };
    // Superscript numbers, runs of three or more shown as a range (2–4)
    const sup = (keys) => {
      const ns = [...new Set(keys.map(numberOf).filter(Boolean))].sort((a, b) => a - b);
      const parts = [];
      for (let i = 0; i < ns.length; ) {
        let j = i;
        while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
        const link = (n) => h("a", { href: `#ref-${n}`, onclick: goTo(n) }, String(n));
        if (parts.length) parts.push(",");
        if (j - i >= 2) parts.push(link(ns[i]), "–", link(ns[j]));
        else for (let k = i; k <= j; k++) { if (k > i) parts.push(","); parts.push(link(ns[k])); }
        i = j + 1;
      }
      return h("sup", { class: "cite" }, parts);
    };
    // Text with {key} citations, *italics* and **bold**
    const rich = (text) => {
      const out = [], re = /\{([\w,\s-]+)\}|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
      let last = 0, m;
      while ((m = re.exec(text))) {
        let before = text.slice(last, m.index);
        if (m[1]) before = before.replace(/\s+$/, "");
        if (before) out.push(before);
        if (m[1]) out.push(sup(m[1].split(",").map((s) => s.trim()).filter(Boolean)));
        else if (m[2]) out.push(h("b", {}, m[2]));
        else out.push(h("i", {}, m[3]));
        last = re.lastIndex;
      }
      if (last < text.length) out.push(text.slice(last));
      return out;
    };
    for (const n of S.notes || []) {
      const sec = h("section", { class: "about-note" }, h("h3", {}, n.title));
      if (n.text) sec.append(h("p", {}, rich(n.text)));
      const link = n.link && h("a", { class: "paper-link note-link", href: n.link.url, target: "_blank", rel: "noopener" }, n.link.label);
      if (n.items && n.items.length)
        sec.append(h("ul", { class: "about-items" }, n.items.map((it) => h("li", {}, h("b", {}, `${it.title}. `), rich(it.text)))));
      if (link) sec.append(link);
      body.append(sec);
    }
    for (const k of Object.keys(refs)) if (!num[k] && k !== "paper") numberOf(k); // listed even if not cited
    body.append(h("h3", { class: "refs-title" }, "Reference list"),
      h("ol", { class: "refs" }, order.map((k, i) => h("li", { id: `ref-${i + 1}` }, rich(refs[k].text),
        refs[k].url ? [" ", h("a", { href: refs[k].url, target: "_blank", rel: "noopener" }, refs[k].url)] : null))));
  }
  if (C.about) document.getElementById("panel-body").prepend(h("p", { class: "panel-about" }, C.about));

  // ---------------------------------------------------------------- state
  const INDUSTRY = "industry";
  const BASEMAP = "basemap";
  const rasters = C.rasters;
  const byId = Object.fromEntries(rasters.map((r) => [r.id, r]));
  // A panel layer is one tile file, or several sensitivity variants (one shown at a time).
  // A variant uses its own tile file, or a shared one (`tile`) read with another threshold
  const tileOfVariant = (v) => v.tile || v.id;
  const tilesOf = (r) => (r.variants ? [...new Set(r.variants.map(tileOfVariant))] : [r.id]);
  const allTiles = [...new Set(rasters.flatMap(tilesOf))];
  const tileOwner = Object.fromEntries(rasters.flatMap((r) => tilesOf(r).map((t) => [t, r.id])));
  const variantOwner = Object.fromEntries(rasters.filter((r) => r.variants).flatMap((r) => r.variants.map((v) => [v.id, r.id])));
  const state = {
    active: new Set(),
    available: {}, // tile id -> true | false | undefined (checking)
    variant: Object.fromEntries(rasters.filter((r) => r.variants).map((r) => [r.id, r.default || r.variants[0].id])),
    opacity: Object.fromEntries(rasters.map((r) => [r.id, r.opacity ?? 1])),
    mapReady: false,
    industry: null,
    basemapLayers: [],
  };
  const currentVariant = (r) => r.variants && (r.variants.find((v) => v.id === state.variant[r.id]) || r.variants[0]);
  const currentTile = (r) => (r.variants ? tileOfVariant(currentVariant(r)) : r.id);
  // Rows of buttons of a layer, and the variant a button leads to: its own value,
  // with the current choice kept in the other rows
  const choicesOf = (r) => r.choices || [{ key: "label", label: r.variantLabel || "Variant" }];
  const variantWith = (r, key, value) =>
    r.variants.find((v) => choicesOf(r).every((c) => v[c.key] === (c.key === key ? value : currentVariant(r)[c.key])));
  // Water cooling: largest distance to water from the site centre (exclusion radius + chosen distance)
  function reachOf(r) {
    if (!r.transform) return null;
    const from = r.transform.reachFrom && byId[r.transform.reachFrom];
    return (from ? currentVariant(from).value || 0 : 0) + (currentVariant(r).value || 0);
  }
  const fmtKm = (m) => `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(m / 1000)}\u00a0km`;
  // "Show remaining land": ticked constraints are combined instead of drawn one by one
  state.combine = !!C.combine && new URLSearchParams(location.search).get("combine") === "1";
  // Manual mode (box next to Constraints): the constraints are drawn with their
  // own colours and can be combined. Off, they only show the settings of the
  // ticked scenario and are not drawn. Set from the link below, after `initial`.
  state.manual = false;
  state.comboOpacity = (C.combine && C.combine.opacity) ?? 0.7;
  // "Show remaining demand" (box at the top of the demand group, if
  // `combine.demandGroup` is set): the demand layers are shown only on the
  // land left after the ticked constraints. Independent of "Show remaining land".
  const demandOption = !!(C.combine && C.combine.demandGroup);
  {
    const q = new URLSearchParams(location.search);
    state.remDemand = demandOption && (q.get("rd") === "1" || q.get("combine") === "demand"); // old links: combine=demand
  }
  function demandMode() { return demandOption && state.remDemand; }
  // Implementation scenarios are presets of the constraints (Table 1 of the
  // article): ticking one (one at a time) sets every constraint to its value.
  // While the scenario stays ticked, its own layer shows the result and the
  // constraints are not drawn one by one. Changing any constraint unticks the
  // scenario and switches to "Show remaining land", from the preset values.
  const scenarioGroup = C.combine && C.combine.scenarioGroup;
  const constraintGroup = (C.groups.find((g) => g.combine) || {}).id;
  function activeScenario() {
    if (!scenarioGroup) return null;
    return rasters.find((r) => r.group === scenarioGroup && r.preset && state.active.has(r.id) && availability(r) === true) || null;
  }
  function presetOn() { return !!activeScenario(); }
  // With "Show remaining demand", the ticked scenario's own layer cuts the demand
  function scenarioCut() { return demandMode() ? activeScenario() : null; }
  function applyPreset(sc) {
    for (const r of rasters) {
      if (r.group !== constraintGroup) continue;
      const want = sc.preset[r.id];
      if (!want) { state.active.delete(r.id); continue; }
      if (typeof want === "string" && r.variants) {
        const v = r.variants.find((x) => x.id === want);
        if (v && state.available[tileOfVariant(v)] === true) state.variant[r.id] = want;
      }
      if (availability(r) === true) state.active.add(r.id); else state.active.delete(r.id);
    }
  }
  // Switch to manual mode. From a scenario, its values are kept and the scenario
  // is unticked; when this comes from changing a constraint (`edit`), the map
  // shows the remaining land, i.e. the scenario recomputed with that change.
  function enterManual(edit) {
    if (state.manual) return;
    const sc = activeScenario();
    if (sc) { state.active.delete(sc.id); if (edit) state.combine = true; }
    state.manual = true;
  }
  // Leaving manual mode with no scenario: the constraints are unticked, so
  // that no ticked box is shown for constraints that are not in use.
  function clearConstraints() {
    for (const r of rasters) if (r.group === constraintGroup) state.active.delete(r.id);
    state.combine = false;
  }
  function leaveManual() {
    state.manual = false;
    if (!activeScenario()) clearConstraints();
  }
  // keep a single scenario ticked (the first in panel order, or `keepId`)
  function singleScenario(keepId) {
    if (!scenarioGroup) return;
    const on = rasters.filter((r) => r.group === scenarioGroup && state.active.has(r.id));
    const keep = keepId || (on[0] && on[0].id);
    for (const r of on) if (r.id !== keep) state.active.delete(r.id);
  }
  // ticked constraints are combined (not drawn one by one) for the remaining land and/or demand
  function combining() { return !!C.combine && ((state.combine && state.manual) || demandMode()); }
  // true if a tile can be shown, false if none is published, undefined while checking
  function availability(r) {
    const a = tilesOf(r).map((t) => state.available[t]);
    return a.includes(true) ? true : a.every((x) => x === false) ? false : undefined;
  }
  const titleFor = (r) => (r.variants ? r.title.replace("{v}", currentVariant(r).label) : r.title);

  // Layers in the link: plain ids, or the chosen variant's tile id
  const params = new URLSearchParams(location.search);
  const initial = params.has("layers") ? params.get("layers").split(",").map((s) => s.trim()) : C.defaultLayers;
  for (const id of initial) {
    if (id === INDUSTRY || id === BASEMAP || byId[id]) state.active.add(id);
    else if (variantOwner[id]) { state.active.add(variantOwner[id]); state.variant[variantOwner[id]] = id; }
    else if (tileOwner[id]) state.active.add(tileOwner[id]);
  }
  for (const r of rasters) if (state.active.has(r.id) && r.requires) state.active.add(r.requires);
  state.manual = params.get("manual") === "1" ||
    (!params.has("manual") && rasters.some((r) => r.group === constraintGroup && state.active.has(r.id)) &&
      !rasters.some((r) => r.group === scenarioGroup && state.active.has(r.id)));

  function syncUrl() {
    const p = new URLSearchParams(location.search);
    const ids = rasters.filter((r) => state.active.has(r.id)).map((r) => (r.variants ? currentVariant(r).id : r.id));
    for (const id of [INDUSTRY, BASEMAP]) if (state.active.has(id)) ids.push(id);
    p.set("layers", ids.join(","));
    if (state.combine) p.set("combine", "1"); else p.delete("combine");
    if (state.manual) p.set("manual", "1"); else p.delete("manual");
    if (demandMode()) p.set("rd", "1"); else p.delete("rd");
    history.replaceState(null, "", "?" + p.toString().replace(/%2C/g, ",") + location.hash);
  }

  // ---------------------------------------------------------------- notice
  const notice = document.getElementById("notice");
  let noticeTimer;
  function showNotice(text, ms) {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    if (ms) noticeTimer = setTimeout(() => (notice.hidden = true), ms);
  }

  // ---------------------------------------------------------------- legends
  // Legend colours are drawn at the layer's opacity, as they appear on the map
  function rampGradient(stops, op = 1) {
    const lo = stops[0][0], hi = stops[stops.length - 1][0];
    return `linear-gradient(90deg, ${stops.map(([v, c, a]) => `${hexA(c, (a ?? 1) * op)} ${(((v - lo) / (hi - lo || 1)) * 100).toFixed(2)}%`).join(", ")})`;
  }
  function swatchBg(r) {
    const op = state.opacity[r.id] ?? 1;
    return r.legend.type === "ramp" ? rampGradient(r.legend.stops, op) : hexA(r.legend.items[0].color, op);
  }
  function swatchFor(r) {
    return h("i", { class: r.legend.type === "ramp" ? "swatch swatch-ramp" : "swatch", style: { background: swatchBg(r) }, "aria-hidden": "true" });
  }
  function repaintLegend(r) {
    if (rows[r.id] && rows[r.id].swatch) rows[r.id].swatch.style.background = swatchBg(r);
    const bar = rows[r.id] && rows[r.id].detail.querySelector(".ramp");
    if (bar) bar.style.background = rampGradient(r.legend.stops, state.opacity[r.id] ?? 1);
  }
  function detailFor(r) {
    const d = h("div", { class: "tlayer-detail", hidden: true });
    if (r.variants) {
      for (const c of choicesOf(r)) {
        const chips = [...new Set(r.variants.map((v) => v[c.key]))].map((value) => {
          const b = h("button", { type: "button", class: "variant", "data-key": c.key, "data-value": value, "aria-pressed": "false" }, value);
          b.addEventListener("click", () => selectVariant(r.id, variantWith(r, c.key, value).id));
          return b;
        });
        d.append(h("div", { class: "variants", role: "group", "aria-label": c.label },
          h("span", { class: "variants-label" }, c.label), chips));
      }
      if (r.transform && r.transform.reachFrom) d.append(h("p", { class: "reach" }));
    }
    if (r.legend.type === "ramp") {
      const s = r.legend.stops;
      d.append(h("div", { class: "ramp", style: { background: rampGradient(s, state.opacity[r.id] ?? 1) }, "aria-hidden": "true" }),
        h("div", { class: "ramp-scale" }, h("span", {}, nf0.format(s[0][0])), h("span", {}, `${nf0.format(s[s.length - 1][0])} ${r.legend.unit || ""}`)));
    }
    const oid = `op-${r.id}`;
    d.append(h("div", { class: "opacity" },
      h("label", { for: oid }, "Opacity"),
      h("input", {
        type: "range", id: oid, min: "0", max: "100", step: "5", value: String(Math.round(state.opacity[r.id] * 100)),
        oninput: (e) => {
          state.opacity[r.id] = Number(e.target.value) / 100;
          repaintLegend(r);
          if (!state.mapReady) return;
          for (const t of tilesOf(r)) if (map.getLayer(t)) map.setPaintProperty(t, "raster-opacity", state.opacity[r.id]);
        },
      })));
    return d;
  }

  // ---------------------------------------------------------------- panel (layer tree)
  const tree = document.getElementById("tree");
  const rows = {};   // id -> {input, note, detail}
  const groupChecks = {}; // group id -> checkbox

  let combineEls = null, manualInput = null;
  function combineRow() {
    const K = C.combine;
    const input = h("input", { type: "checkbox", id: "combine" });
    input.addEventListener("change", () => { state.combine = input.checked; afterChange(); });
    const comboSwatch = h("i", { class: "swatch", style: { background: hexA(K.color, state.comboOpacity) }, "aria-hidden": "true" });
    const legendLine = h("div", { class: "legend-line" }, comboSwatch, K.legend);
    const detail = h("div", { class: "tlayer-detail", hidden: true },
      legendLine,
      h("div", { class: "opacity combo-opacity" },
        h("label", { for: "op-combine" }, "Opacity"),
        h("input", {
          type: "range", id: "op-combine", min: "0", max: "100", step: "5", value: String(Math.round(state.comboOpacity * 100)),
          oninput: (e) => {
            state.comboOpacity = Number(e.target.value) / 100;
            comboSwatch.style.background = hexA(K.color, state.comboOpacity);
            if (map.getLayer("combo")) map.setPaintProperty("combo", "raster-opacity", state.comboOpacity);
          },
        })));
    combineEls = { input, detail };
    return h("li", { class: "tlayer tcombine" },
      h("label", { class: "tlayer-row" }, input,
        h("span", { class: "tlayer-text" }, h("span", { class: "tlayer-name" }, K.label), K.hint ? h("span", { class: "combine-hint" }, K.hint) : null)),
      detail);
  }
  let remDemandInput = null;
  function remDemandRow() {
    const K = C.combine;
    remDemandInput = h("input", { type: "checkbox", id: "rem-demand" });
    remDemandInput.addEventListener("change", () => {
      state.remDemand = remDemandInput.checked;
      // remaining demand needs a demand layer: tick the default one if none is
      if (state.remDemand && !rasters.some((r) => r.group === K.demandGroup && state.active.has(r.id))) setActive(K.demandDefault, true, true);
      afterChange();
    });
    return h("li", { class: "tlayer tcombine" },
      h("label", { class: "tlayer-row" }, remDemandInput,
        h("span", { class: "tlayer-text" }, h("span", { class: "tlayer-name" }, K.demandLabel || "Show remaining demand"), K.demandHint ? h("span", { class: "combine-hint" }, K.demandHint) : null)));
  }

  // "i" button: short description and sources of a layer (config `info`)
  function infoParts(id, title, info) {
    if (!info || (!info.text && !(info.sources && info.sources.length))) return [null, null];
    const box = h("div", { class: "info-box", id: `info-${id}`, hidden: true },
      info.text ? h("p", {}, info.text) : null,
      info.sources && info.sources.length
        ? h("ul", { class: "info-sources" }, info.sources.map((s) => {
            // { paper: true } points to the article set in config.js (paper.cite, paper.url)
            const src = s.paper ? { label: (C.paper && (C.paper.cite || C.paper.label)) || "The article", url: C.paper && C.paper.url } : s;
            return h("li", {}, src.url ? h("a", { href: src.url, target: "_blank", rel: "noopener" }, src.label) : src.label);
          }))
        : null);
    const btn = h("button", { type: "button", class: "info-btn", "aria-expanded": "false", "aria-controls": box.id, "aria-label": `About ${title}`, title: "About this layer" }, "i");
    btn.addEventListener("click", () => {
      const open = box.hidden;
      box.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    });
    return [btn, box];
  }
  function layerRow(id, title, swatch, detail, info) {
    const input = h("input", { type: "checkbox", "data-id": id });
    input.addEventListener("change", () => setActive(id, input.checked));
    const note = h("span", { class: "row-note" });
    const name = h("span", { class: "tlayer-name" }, title);
    const [infoBtn, infoBox] = infoParts(id, title, info);
    const li = h("li", { class: "tlayer" },
      h("div", { class: "tlayer-line" },
        h("label", { class: "tlayer-row" }, input, swatch, h("span", { class: "tlayer-text" }, name, note)), infoBtn),
      infoBox, detail);
    rows[id] = { input, note, detail, name, swatch };
    return li;
  }

  for (const g of C.groups) {
    const members = rasters.filter((r) => r.group === g.id);
    if (!members.length) continue;
    const listId = `grp-${g.id}`;
    const twisty = h("button", { type: "button", class: "twisty", "aria-expanded": String(!g.collapsed), "aria-controls": listId, "aria-label": `Show or hide the ${g.title} layers` });
    // Group box that ticks every layer of the group (off with selectAll: false)
    let gcheck = h("span", { class: "group-check-spacer", "aria-hidden": "true" });
    if (g.manual) {
      gcheck = h("input", { type: "checkbox", class: "group-check", id: "manual", title: g.manualTitle || "" });
      gcheck.addEventListener("change", () => {
        if (gcheck.checked) enterManual(false); else leaveManual();
        afterChange();
      });
      manualInput = gcheck;
    } else if (g.selectAll !== false) {
      gcheck = h("input", { type: "checkbox", class: "group-check" });
      gcheck.addEventListener("change", () => {
        const avail = members.filter((r) => availability(r) === true);
        const allOn = avail.length && avail.every((r) => state.active.has(r.id));
        for (const r of avail) setActive(r.id, !allOn, true);
        afterChange();
      });
      groupChecks[g.id] = gcheck;
    }
    const list = h("ul", { class: "tlayers", id: listId, hidden: !!g.collapsed },
      g.combine && C.combine && scenarioGroup ? h("li", { class: "tlayers-note preset-note", hidden: true }) : null,
      g.combine && C.combine ? combineRow() : null,
      demandOption && g.id === C.combine.demandGroup ? remDemandRow() : null,
      members.map((r) => layerRow(r.id, titleFor(r), swatchFor(r), detailFor(r), r.info)),
      g.note ? h("li", { class: "tlayers-note" }, g.note) : null);
    twisty.addEventListener("click", () => {
      const open = twisty.getAttribute("aria-expanded") !== "true";
      twisty.setAttribute("aria-expanded", String(open));
      list.hidden = !open;
    });
    tree.append(h("section", { class: "tgroup", "data-group": g.id },
      h("div", { class: "tgroup-head" }, twisty,
        h(g.selectAll !== false || g.manual ? "label" : "div", { class: "tgroup-label" }, gcheck, h("span", {}, g.title))),
      list));
  }
  tree.append(h("ul", { class: "tlayers tlayers-root" },
    layerRow(INDUSTRY, C.industry.title, h("i", { class: "swatch swatch-point", style: { background: C.industry.color, borderColor: C.industry.outline }, "aria-hidden": "true" }), null, C.industry.info),
    layerRow(BASEMAP, C.basemapTitle || "Base map", h("i", { class: "swatch swatch-base", "aria-hidden": "true" }), null, C.basemapInfo)));

  function refreshPanel() {
    for (const r of rasters) {
      const el = rows[r.id];
      const avail = availability(r);
      if (r.variants && avail === true && state.available[currentTile(r)] === false) {
        state.variant[r.id] = r.variants.find((v) => state.available[tileOfVariant(v)] === true).id; // chosen one not published yet
      }
      el.input.checked = state.active.has(r.id) && avail === true;
      const cut = scenarioCut() === r; // scenario used for the remaining demand
      el.input.disabled = avail !== true;
      el.note.textContent = avail === false ? "Not published yet" : avail === undefined ? "Checking…" : cut ? (C.combine.scenarioUsed || "") : "";
      // Combined, or set by a scenario: a constraint has no own layer, so no opacity to set
      const merged = !!((combining() || !state.manual) && r.combine);
      // colours of the constraints only when they are drawn one by one (manual
      // mode, without Show remaining land / remaining demand)
      if (r.group === constraintGroup) el.swatch.style.visibility = state.manual && !combining() ? "" : "hidden";
      const op = el.detail.querySelector(".opacity");
      if (op) op.hidden = merged;
      el.detail.hidden = !el.input.checked || (merged && !r.variants) || cut;
      if (r.variants) {
        el.name.textContent = titleFor(r);
        for (const b of el.detail.querySelectorAll(".variant")) {
          const v = variantWith(r, b.dataset.key, b.dataset.value);
          const t = tileOfVariant(v);
          b.setAttribute("aria-pressed", String(v.id === state.variant[r.id]));
          b.disabled = state.available[t] !== true;
          b.title = state.available[t] === false ? "Not published yet" : "";
        }
        const reach = el.detail.querySelector(".reach");
        if (reach) {
          const from = byId[r.transform.reachFrom];
          reach.textContent = from
            ? `Water within ${fmtKm(reachOf(r))} of the site centre: ${fmtKm(currentVariant(from).value)} exclusion radius + ${fmtKm(currentVariant(r).value)}.`
            : `Water within ${fmtKm(reachOf(r))} of the site.`;
        }
      }
    }
    if (combineEls) {
      combineEls.input.checked = state.combine;
      combineEls.input.disabled = !state.manual;
      combineEls.detail.hidden = !state.combine || !state.manual;
    }
    const sc = activeScenario();
    for (const el of document.querySelectorAll(".preset-note")) {
      el.hidden = !sc;
      if (sc) el.textContent = (C.combine.presetNote || "").replace("{scenario}", titleFor(sc));
    }
    if (remDemandInput) remDemandInput.checked = state.remDemand;
    if (manualInput) manualInput.checked = state.manual;
    rows[INDUSTRY].input.checked = state.active.has(INDUSTRY);
    rows[BASEMAP].input.checked = state.active.has(BASEMAP);
    for (const g of C.groups) {
      const cb = groupChecks[g.id];
      if (!cb) continue;
      const avail = rasters.filter((r) => r.group === g.id && availability(r) === true);
      const on = avail.filter((r) => state.active.has(r.id)).length;
      cb.disabled = !avail.length;
      cb.checked = avail.length > 0 && on === avail.length;
      cb.indeterminate = on > 0 && on < avail.length;
    }
  }

  function selectVariant(id, vid) {
    const v = byId[id].variants.find((x) => x.id === vid);
    if (!v || state.available[tileOfVariant(v)] !== true) return;
    if (vid === state.variant[id]) return;
    if (byId[id].group === constraintGroup) enterManual(true);
    state.variant[id] = vid;
    afterChange();
  }
  // `requires`: ticking a layer also ticks the one it needs; unticking that one unticks it
  function setActive(id, on, batch) {
    const r = byId[id];
    if (r && availability(r) !== true) return;
    if (r && r.group === constraintGroup) enterManual(true);
    if (on) {
      if (r && r.group === scenarioGroup) { singleScenario(id); if (r.preset) { applyPreset(r); state.manual = false; } }
      state.active.add(id);
      if (r && r.requires && byId[r.requires] && availability(byId[r.requires]) === true) state.active.add(r.requires);
    } else {
      // unticking the scenario in use clears the constraints it had set
      if (r && r.preset && activeScenario() === r) {
        for (const o of rasters) if (o.group === constraintGroup) state.active.delete(o.id);
        state.combine = false;
      }
      state.active.delete(id);
      for (const o of rasters) if (o.requires === id) state.active.delete(o.id);
    }
    if (!batch) afterChange();
  }
  function afterChange() {
    applyVisibility();
    refreshPanel();
    syncUrl();
  }

  // ---------------------------------------------------------------- map
  const map = new maplibregl.Map({
    container: "map",
    style: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#f2f3f0" } }] },
    center: C.view.center,
    zoom: C.view.zoom,
    minZoom: 2,
    maxZoom: 14,
    hash: "map",
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });
  const mapLoaded = new Promise((res) => map.once("load", res));

  // ---------------------------------------------------------------- "Computing…" badge
  // Shown at the bottom right while tiles are being loaded or computed
  // (after a short delay, so quick updates do not make it flicker).
  class BusyControl {
    onAdd(m) {
      const el = h("div", { class: "maplibregl-ctrl busy-ctrl", role: "status", "aria-live": "polite", hidden: true },
        h("span", { class: "busy-spin", "aria-hidden": "true" }), "Computing…");
      let timer = null;
      const show = () => { if (!timer && el.hidden) timer = setTimeout(() => { timer = null; if (!m.loaded() || !m.areTilesLoaded()) el.hidden = false; }, 300); };
      const hide = () => { clearTimeout(timer); timer = null; el.hidden = true; };
      m.on("dataloading", show);
      m.on("idle", hide);
      this.el = el;
      return el;
    }
    onRemove() { this.el.remove(); }
  }

  // ---------------------------------------------------------------- export as PNG
  // Map as shown + title, legend of the layers on display, credits and date.
  class ExportControl {
    onAdd() {
      const b = h("button", { type: "button", class: "export-btn", title: "Download the map as a PNG image", "aria-label": "Download the map as a PNG image" });
      b.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 3.5v8.5m0 0-3.4-3.4M10 12l3.4-3.4M4.5 13.5v2.5h11v-2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      b.addEventListener("click", () => exportPng().catch((err) => { console.error(err); showNotice("The image could not be created.", 6000); }));
      this.el = h("div", { class: "maplibregl-ctrl maplibregl-ctrl-group" }, b);
      return this.el;
    }
    onRemove() { this.el.remove(); }
  }
  function legendItems() {
    const items = [];
    const label = (r) => {
      let t = titleFor(r).replace(/\*$/, "");
      if (r.transform) return `${t} (water within ${fmtKm(reachOf(r))}${r.transform.reachFrom ? " of the site centre" : ""})`;
      if (r.variants && (r.variants.length > 1 || r.variantLabel)) t += ` (${currentVariant(r).label})`;
      return t;
    };
    const ticked = rasters.filter((r) => r.combine && state.active.has(r.id) && availability(r) === true).map(label);
    const sc = scenarioCut();
    if (state.combine && state.manual) items.push({ color: hexA(C.combine.color, state.comboOpacity), label: `${C.combine.legend}: ${ticked.join(", ") || "none"}` });
    for (const r of C.groups.flatMap((g) => rasters.filter((x) => x.group === g.id))) {
      if (!state.active.has(r.id) || availability(r) !== true || ((combining() || !state.manual) && r.combine) || r === sc) continue;
      if (r.legend.type === "ramp") {
        const st = r.legend.stops;
        items.push({ ramp: st, op: state.opacity[r.id] ?? 1, label: `${r.describe ? describe(r) : label(r) + "."} Scale: 0 to ${nf0.format(st[st.length - 1][0])} ${r.legend.unit || ""}.` });
      } else items.push({ color: hexA(r.legend.items[0].color, state.opacity[r.id] ?? 1), label: label(r) });
    }
    if (demandMode()) items.push({ note: sc ? `Demand shown only on the land of the ${titleFor(sc)} scenario` : `Demand shown only on the land left after: ${ticked.join(", ") || "no constraint"}` });
    if (state.active.has(INDUSTRY)) items.push({ dot: C.industry.color, label: `${C.industry.title} (${C.industry.year})` });
    return items;
  }
  // Word wrap within maxW; a single word wider than maxW is cut with "…"
  function wrapText(ctx, text, maxW) {
    const lines = [];
    let cur = "";
    for (const w of String(text).split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (!cur || ctx.measureText(t).width <= maxW) cur = t;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.map((l) => fitText(ctx, l, maxW));
  }
  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t + "…";
  }
  async function exportPng() {
    const src = map.getCanvas();
    const shot = await new Promise((res) => {
      map.once("render", () => {
        const c = document.createElement("canvas");
        c.width = src.width; c.height = src.height;
        c.getContext("2d").drawImage(src, 0, 0);
        res(c);
      });
      map.triggerRepaint();
    });
    const k = src.width / src.clientWidth; // device pixels per CSS pixel
    const W = src.width, pad = 16 * k;
    const font = (wt, px) => `${wt} ${px * k}px Archivo, "Helvetica Neue", Arial, sans-serif`;
    const measure = document.createElement("canvas").getContext("2d");
    // Title, legend and credits wrap onto several lines: nothing is cut off
    measure.font = font(650, 18);
    const titleLines = wrapText(measure, C.title, W - 2 * pad), titleLH = 24 * k;
    const headH = titleLines.length * titleLH + 2 * pad;
    const items = legendItems();
    const cols = src.clientWidth >= 900 && items.length > 1 ? 2 : 1, colW = (W - 2 * pad) / cols, gutter = 24 * k;
    const swatchW = (it) => (it.ramp ? 38 : it.dot ? 20 : it.color ? 22 : 0) * k;
    measure.font = font(400, 13);
    const blocks = items.map((it) => ({ it, lines: wrapText(measure, it.label || it.note, colW - swatchW(it) - gutter) }));
    const textLH = 18 * k, rowGap = 8 * k, rows = [];
    for (let i = 0; i < blocks.length; i += cols) rows.push(blocks.slice(i, i + cols));
    const rowH = rows.map((row) => Math.max(...row.map((b) => b.lines.length)) * textLH);
    const legendH = rows.length ? 2 * pad + rowH.reduce((a, b) => a + b, 0) + rowGap * (rows.length - 1) : 0;
    const credits = [...document.querySelectorAll(".maplibregl-ctrl-attrib-inner")].map((e) => {
      const c = e.cloneNode(true);
      return c.textContent.replace(/^\s*\|\s*/, "").trim();
    }).join(" ");
    const date = new Date().toISOString().slice(0, 10);
    measure.font = font(400, 11);
    const footLines = wrapText(measure, `${credits}   ${location.origin}${location.pathname}   ${date}`, W - 2 * pad), footLH = 15 * k;
    const footH = footLines.length * footLH + 1.5 * pad;

    const out = document.createElement("canvas");
    out.width = W; out.height = Math.ceil(headH + shot.height + legendH + footH);
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, out.width, out.height);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#17212b"; ctx.font = font(650, 18);
    titleLines.forEach((l, i) => ctx.fillText(l, pad, pad + i * titleLH + titleLH / 2));
    ctx.drawImage(shot, 0, headH);
    ctx.font = font(400, 13);
    let y0 = headH + shot.height + pad;
    rows.forEach((row, r) => {
      row.forEach(({ it, lines }, c) => {
        const x0 = pad + c * colW, y = y0 + textLH / 2; // swatch on the first line
        if (it.ramp) {
          const lo = it.ramp[0][0], hi = it.ramp[it.ramp.length - 1][0], g = ctx.createLinearGradient(x0, 0, x0 + 30 * k, 0);
          for (const [v, col, a] of it.ramp) g.addColorStop((v - lo) / (hi - lo || 1), hexA(col, (a ?? 1) * (it.op ?? 1)));
          ctx.fillStyle = "#ffffff"; ctx.fillRect(x0, y - 5 * k, 30 * k, 10 * k);
          ctx.fillStyle = g; ctx.fillRect(x0, y - 5 * k, 30 * k, 10 * k);
          ctx.strokeStyle = "#d9dfe4"; ctx.lineWidth = k; ctx.strokeRect(x0, y - 5 * k, 30 * k, 10 * k);
        } else if (it.dot) {
          ctx.fillStyle = it.dot; ctx.beginPath(); ctx.arc(x0 + 6 * k, y, 4 * k, 0, 2 * Math.PI); ctx.fill();
        } else if (it.color) {
          ctx.fillStyle = it.color; ctx.fillRect(x0, y - 6 * k, 14 * k, 12 * k);
        }
        ctx.fillStyle = it.note ? "#56626e" : "#17212b";
        lines.forEach((l, j) => ctx.fillText(l, x0 + swatchW(it), y0 + j * textLH + textLH / 2));
      });
      y0 += rowH[r] + rowGap;
    });
    ctx.font = font(400, 11); ctx.fillStyle = "#56626e";
    footLines.forEach((l, i) => ctx.fillText(l, pad, out.height - footH + 0.75 * pad + i * footLH + footLH / 2));
    const blob = await new Promise((res) => out.toBlob(res, "image/png"));
    const a = h("a", { href: URL.createObjectURL(blob), download: `smr-deployment-map-${date}.png` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new ExportControl(), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
  map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-right");
  map.addControl(new BusyControl(), "bottom-right"); // added last: sits above the credits

  const tileUrl = (id) => new URL(C.tilesBaseUrl + id + ".pmtiles", location.href).href;

  // ---------------------------------------------------------------- data extent mask
  // Raster tiles are cut to the countries covered by the data (config `mask`):
  // each tile is drawn through the mask polygons in the browser before display.
  let mask = null; // [{bbox: [w, s, e, n], rings: [[[lng, lat], ...], ...]}]
  async function loadPolys(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fc = await res.json();
    const out = [];
    for (const f of fc.features) {
      const g = f.geometry;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
      for (const rings of polys) {
        let w = 180, so = 90, e = -180, n = -90;
        for (const [x, y] of rings[0]) { w = Math.min(w, x); e = Math.max(e, x); so = Math.min(so, y); n = Math.max(n, y); }
        out.push({ bbox: [w, so, e, n], rings });
      }
    }
    return out;
  }
  async function loadMask() {
    if (!C.mask) return;
    try {
      mask = await loadPolys(C.mask);
    } catch (err) {
      console.warn("Mask unavailable, layers shown uncut:", err);
      mask = null;
    }
  }
  const mercY = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const tileLng = (x, z) => (x / 2 ** z) * 360 - 180;
  const tileLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
  const boxesOverlap = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  function inRings(rings, x, y) {
    let inside = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    return inside;
  }
  const inPolys = (polys, lng, lat) =>
    polys.some((p) => lng >= p.bbox[0] && lng <= p.bbox[2] && lat >= p.bbox[1] && lat <= p.bbox[3] && inRings(p.rings, lng, lat));
  const inMask = (lng, lat) => !mask || inPolys(mask, lng, lat);
  // "inside" (tile fully covered), "outside" (not touched) or the polygon parts that cross it
  function tileVsPolys(polys, z, x, y) {
    const tb = [tileLng(x, z), tileLat(y + 1, z), tileLng(x + 1, z), tileLat(y, z)];
    const parts = polys.filter((p) => boxesOverlap(p.bbox, tb));
    for (const p of parts) {
      for (const ring of p.rings) {
        for (let i = 1; i < ring.length; i++) {
          const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
          if (boxesOverlap([Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)], tb)) return parts;
        }
      }
    }
    return inPolys(parts, (tb[0] + tb[2]) / 2, (tb[1] + tb[3]) / 2) ? "inside" : "outside";
  }
  const tileVsMask = (z, x, y) => tileVsPolys(mask, z, x, y);
  // Polygon parts as a canvas path in the pixel space of tile z/x/y (w x h pixels)
  function tilePath(parts, z, x, y, w, hh) {
    const n = 2 ** z, path = new Path2D();
    for (const p of parts) {
      for (const ring of p.rings) {
        ring.forEach(([lng, lat], i) => {
          const X = (((lng + 180) / 360) * n - x) * w;
          const Y = (mercY(lat) * n - y) * hh;
          if (i) path.lineTo(X, Y); else path.moveTo(X, Y);
        });
        path.closePath();
      }
    }
    return path;
  }
  const newCanvas = (w, h) => {
    if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
    const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
  };
  const toPng = (cv) => (cv.convertToBlob ? cv.convertToBlob({ type: "image/png" }) : new Promise((r) => cv.toBlob(r, "image/png"))).then((b) => b.arrayBuffer());
  let emptyPng;
  const getEmptyPng = () => {
    if (!emptyPng) {
      const cv = newCanvas(1, 1);
      cv.getContext("2d"); // a canvas needs a context before it can be encoded
      emptyPng = toPng(cv);
    }
    return emptyPng;
  };
  async function cutTile(buf, parts, z, x, y) {
    const bmp = await createImageBitmap(new Blob([buf], { type: "image/png" }));
    const w = bmp.width, hh = bmp.height, n = 2 ** z;
    const cv = newCanvas(w, hh);
    const ctx = cv.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.fill(tilePath(parts, z, x, y, w, hh), "evenodd");
    return toPng(cv);
  }
  // Distance tiles (grey 0..255 = 0..max metres, transparent = beyond max): keep the
  // pixels at most `w` metres from water, painted in `tr.color`.
  function withinCanvas(bmp, w, tr) {
    const W = bmp.width, H = bmp.height, cv = newCanvas(W, H);
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, W, H), d = img.data;
    const gMax = Math.floor((w * 255) / tr.max);
    const k = parseInt(tr.color.slice(1), 16), cr = (k >> 16) & 255, cg = (k >> 8) & 255, cb = k & 255;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 127 && d[i] <= gMax) { d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = 255; } else d[i + 3] = 0;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
  maplibregl.addProtocol("atlas", async (params, abortController) => {
    const m = params.url.match(/^atlas:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/);
    const id = m[1], z = +m[2], x = +m[3], y = +m[4];
    const w = (params.url.match(/[?&]w=(\d+)/) || [])[1];
    const rl = (params.url.match(/[?&]rl=([^&]+)/) || [])[1]; // "remaining demand": keep only remaining land
    if (rl) {
      if (!land) return { data: await getEmptyPng() }; // land outline still loading: the tiles reload once it is in
      const res = await archives[id].getZxy(z, x, y, abortController.signal);
      const keep = res && res.data ? await comboCanvas(decodeURIComponent(rl), z, x, y) : null;
      if (!keep) return { data: await getEmptyPng() };
      const bmp = await createImageBitmap(new Blob([res.data], { type: "image/png" }));
      const cv = newCanvas(bmp.width, bmp.height), ctx = cv.getContext("2d");
      ctx.drawImage(bmp, 0, 0);
      ctx.globalCompositeOperation = "destination-in";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(keep, 0, 0, cv.width, cv.height);
      return { data: await toPng(cv) };
    }
    const owner = byId[tileOwner[id]];
    const res = await archives[id].getZxy(z, x, y, abortController.signal);
    if (!res || !res.data) return { data: await getEmptyPng() };
    const where = mask ? tileVsMask(z, x, y) : "inside";
    if (where === "outside") return { data: await getEmptyPng() };
    if (owner && owner.transform && w) {
      const bmp = await createImageBitmap(new Blob([res.data], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      const cv = withinCanvas(bmp, +w, owner.transform);
      if (where !== "inside") {
        const ctx = cv.getContext("2d");
        ctx.globalCompositeOperation = "destination-in";
        ctx.fill(tilePath(where, z, x, y, cv.width, cv.height), "evenodd");
      }
      return { data: await toPng(cv) };
    }
    if (where === "inside") return { data: res.data };
    return { data: await cutTile(res.data, where, z, x, y) };
  });
  function atlasTiles(r, t) {
    const q = [];
    if (r.transform) q.push(`w=${reachOf(r)}`);
    if (demandMode() && r.group === C.combine.demandGroup) q.push(`rl=${encodeURIComponent(cutKey())}`, `lv=${land ? 1 : 0}`);
    return [`atlas://${t}/{z}/{x}/{y}` + (q.length ? "?" + q.join("&") : "")];
  }
  const shownTiles = {}; // tile id -> URL template currently set on its source

  async function loadBasemap() {
    if (!C.basemap) return null;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(C.basemap, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn("Base map unavailable:", err);
      return null;
    }
  }

  function probeTiles() {
    return Promise.allSettled(allTiles.map(async (t) => {
      const p = new pmtiles.PMTiles(tileUrl(t));
      try {
        headers[t] = await p.getHeader();
        archives[t] = p;
        state.available[t] = true;
      } catch (err) {
        state.available[t] = false;
      } finally {
        refreshPanel();
      }
    }));
  }

  let beforeId; // basemap labels stay above the data layers
  function addFallbackBasemap() {
    if (!C.basemapFallback) return;
    map.addSource("countries", { type: "geojson", data: C.basemapFallback, attribution: "Natural Earth" });
    map.addLayer({ id: "countries-fill", type: "fill", source: "countries", paint: { "fill-color": "#fbfbfa" } });
    map.addLayer({ id: "countries-line", type: "line", source: "countries", paint: { "line-color": "#b9c3cc", "line-width": 0.7 } });
    map.setPaintProperty("background", "background-color", "#dbe3e9");
    state.basemapLayers = ["countries-fill", "countries-line"];
    beforeId = "countries-line";
  }

  // ---------------------------------------------------------------- remaining land
  // Start from the land of the covered countries (config combine.land) and, for
  // each ticked constraint, remove what it excludes ("remove": the coloured
  // pixels are excluded) or keep only what it allows ("keep": the coloured
  // pixels are acceptable). Computed in the browser from the map tiles.
  let land = null, landLoading = null;
  const bitmapCache = new Map();
  function tileBitmap(t, z, x, y) {
    const key = `${t}/${z}/${x}/${y}`;
    if (!bitmapCache.has(key)) {
      if (bitmapCache.size >= 400) bitmapCache.delete(bitmapCache.keys().next().value);
      const job = (async () => {
        const res = await archives[t].getZxy(z, x, y);
        if (!res || !res.data) return null;
        return createImageBitmap(new Blob([res.data], { type: "image/png" }));
      })();
      job.catch(() => bitmapCache.delete(key));
      bitmapCache.set(key, job);
    }
    return bitmapCache.get(key);
  }
  // Remaining land of tile z/x/y for a combination key, as a canvas (null = none left)
  const comboCache = new Map();
  function comboCanvas(key, z, x, y) {
    const ck = `${key}/${z}/${x}/${y}`;
    if (!comboCache.has(ck)) {
      if (comboCache.size >= 200) comboCache.delete(comboCache.keys().next().value);
      const job = buildComboCanvas(key, z, x, y);
      job.catch(() => comboCache.delete(ck));
      comboCache.set(ck, job);
    }
    return comboCache.get(ck);
  }
  async function buildComboCanvas(key, z, x, y) {
    if (!land) return null;
    const where = tileVsPolys(land, z, x, y);
    if (where === "outside") return null;
    const items = key === "none" ? [] : key.split("+").map((s) => s.split(":"));
    const bmps = await Promise.all(items.map(([t]) => tileBitmap(t, z, x, y)));
    if (items.some(([, mode], i) => mode !== "remove" && !bmps[i])) return null;
    const S = 256, cv = newCanvas(S, S), ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = C.combine.color;
    if (where === "inside") ctx.fillRect(0, 0, S, S);
    else ctx.fill(tilePath(where, z, x, y, S, S), "evenodd");
    items.forEach(([t, mode], i) => {
      if (!bmps[i]) return;
      if (mode.startsWith("within")) { // keep the land close enough to water
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(withinCanvas(bmps[i], +mode.slice(6), byId[tileOwner[t]].transform), 0, 0, S, S);
        return;
      }
      ctx.globalCompositeOperation = mode === "keep" ? "destination-in" : "destination-out";
      ctx.drawImage(bmps[i], 0, 0, S, S);
    });
    return cv;
  }
  maplibregl.addProtocol("combo", async (params) => {
    const m = params.url.match(/^combo:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/);
    const cv = await comboCanvas(decodeURIComponent(m[1]), +m[2], +m[3], +m[4]);
    return { data: cv ? await toPng(cv) : await getEmptyPng() };
  });
  // Is there remaining land at this point? (finest combined tile)
  async function remainingLandAt(ll) {
    const key = cutKey();
    const zs = (key === "none" ? [] : key.split("+").map((p) => p.split(":")[0])).filter((t) => headers[t]).map((t) => headers[t].maxZoom);
    const z = zs.length ? Math.min(...zs) : 10, n = 2 ** z;
    const fx = ((ll.lng + 180) / 360) * n, fy = mercY(ll.lat) * n;
    const cv = await comboCanvas(key, z, Math.floor(fx), Math.floor(fy));
    if (!cv) return false;
    const px = Math.min(255, Math.floor((fx % 1) * 256)), py = Math.min(255, Math.floor((fy % 1) * 256));
    return cv.getContext("2d").getImageData(px, py, 1, 1).data[3] > 0;
  }
  const comboKey = () => {
    const parts = rasters.filter((r) => r.combine && state.active.has(r.id) && state.available[currentTile(r)] === true)
      .map((r) => `${currentTile(r)}:${r.combine === "within" ? "within" + reachOf(r) : r.combine}`);
    return parts.length ? parts.join("+") : "none";
  };
  // land used to cut the demand: the scenario if one is used, else the ticked constraints
  function cutKey() {
    const sc = scenarioCut();
    return sc ? `${currentTile(sc)}:keep` : state.manual ? comboKey() : "none";
  }
  const comboTiles = () => [`combo://${encodeURIComponent(comboKey())}/{z}/{x}/{y}`];
  let comboShownKey = null;
  function updateCombo() {
    if (!C.combine || !state.mapReady) return;
    if (combining() && !land) {
      if (!landLoading) {
        landLoading = loadPolys(C.combine.land)
          .then((polys) => { land = polys; applyVisibility(); })
          .catch((err) => { console.error(err); showNotice("The land outline for “" + C.combine.label + "” could not be loaded."); });
      }
      return;
    }
    if (!land) return;
    if (!map.getSource("combo")) {
      // Same zoom range as the constraint tiles, so every combined tile has its inputs
      const zs = rasters.filter((r) => r.combine).flatMap(tilesOf).filter((t) => headers[t]).map((t) => headers[t]);
      map.addSource("combo", {
        type: "raster", tiles: comboTiles(), tileSize: 256,
        minzoom: zs.length ? Math.max(...zs.map((hd) => hd.minZoom)) : 3,
        maxzoom: zs.length ? Math.min(...zs.map((hd) => hd.maxZoom)) : 10,
      });
      // just below the implementation scenarios, above everything else
      const scen = new Set(rasters.filter((r) => r.group === C.groups[0].id).flatMap(tilesOf));
      const firstScen = map.getStyle().layers.find((l) => scen.has(l.id));
      map.addLayer({
        id: "combo", type: "raster", source: "combo", layout: { visibility: "none" },
        paint: { "raster-opacity": state.comboOpacity, "raster-resampling": "nearest", "raster-fade-duration": 0 },
      }, firstScen ? firstScen.id : beforeId);
      comboShownKey = comboKey();
    } else if (comboKey() !== comboShownKey) {
      comboShownKey = comboKey();
      map.getSource("combo").setTiles(comboTiles());
    }
    map.setLayoutProperty("combo", "visibility", state.combine && state.manual ? "visible" : "none");
  }

  // Panel order is drawing order: a layer higher in the list is drawn on top.
  function addRasterLayers() {
    const panelOrder = C.groups.flatMap((g) => rasters.filter((r) => r.group === g.id));
    for (const r of panelOrder.slice().reverse()) {
      for (const t of tilesOf(r)) {
        if (state.available[t] !== true || map.getLayer(t)) continue;
        const hd = headers[t];
        map.addSource(t, {
          type: "raster", tiles: atlasTiles(r, t), tileSize: 256,
          minzoom: hd.minZoom, maxzoom: hd.maxZoom, bounds: [hd.minLon, hd.minLat, hd.maxLon, hd.maxLat],
        });
        shownTiles[t] = atlasTiles(r, t)[0];
        map.addLayer({
          id: t, type: "raster", source: t,
          layout: { visibility: "none" },
          paint: {
            "raster-opacity": state.opacity[r.id],
            "raster-resampling": r.legend.type === "ramp" ? "linear" : "nearest",
            "raster-fade-duration": 0,
          },
        }, beforeId);
      }
    }
  }

  function addIndustryLayer() {
    if (!state.industry || map.getLayer(INDUSTRY)) return;
    map.addSource(INDUSTRY, { type: "geojson", data: state.industry, attribution: `Industry: EU Transaction Log ${C.industry.year}` });
    map.addLayer({
      id: INDUSTRY, type: "circle", source: INDUSTRY,
      layout: { visibility: "none" },
      paint: {
        "circle-color": C.industry.color,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 2.6, 6, 3.6, 10, 5.2],
        "circle-stroke-color": C.industry.outline,
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 3, 0.7, 10, 1.3],
      },
    });
    map.on("mouseenter", INDUSTRY, () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", INDUSTRY, () => (map.getCanvas().style.cursor = baseCursor));
  }

  // One click handler: an industry point wins; otherwise read the demand layers.
  let baseCursor = "";
  const queryable = () => C.groups.flatMap((g) => rasters.filter((r) => r.group === g.id))
    .filter((r) => r.query && state.active.has(r.id) && state.available[currentTile(r)] === true);
  map.on("click", async (e) => {
    if (map.getLayer(INDUSTRY) && state.active.has(INDUSTRY)) {
      const { x, y } = e.point;
      const hits = map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers: [INDUSTRY] });
      if (hits.length) { openPopup(hits[0].properties, hits[0].geometry.coordinates.slice()); return; }
    }
    const layers = queryable();
    if (!layers.length || !inMask(e.lngLat.lng, e.lngLat.lat)) return;
    if (demandMode() && !(await remainingLandAt(e.lngLat).catch(() => true))) {
      if (popup) popup.remove();
      popup = new maplibregl.Popup({ maxWidth: "280px", focusAfterOpen: false }).setLngLat(e.lngLat)
        .setDOMContent(h("div", { class: "pp" }, h("p", { class: "pv-name pv-name-single" },
          "This location does not meet the siting criteria."))).addTo(map);
      return;
    }
    const values = await Promise.all(layers.map((r) => readValue(r, e.lngLat).catch(() => null)));
    openValuePopup(layers, values, e.lngLat);
  });

  // ---------------------------------------------------------------- value under the cursor
  // The tiles are coloured images. The value is read back from the colour of
  // the clicked pixel in the finest tile, by inverting the QGIS colour ramp
  // (linear RGBA interpolation between the legend stops). The precision is one
  // colour step, given as ± in the popup.
  const archives = {}; // id -> PMTiles
  const headers = {};  // id -> PMTiles header
  const tileCache = new Map();

  function loadTile(id, z, x, y) {
    const key = `${id}/${z}/${x}/${y}`;
    if (!tileCache.has(key)) {
      if (tileCache.size >= 32) tileCache.delete(tileCache.keys().next().value);
      const job = (async () => {
        const res = await archives[id].getZxy(z, x, y);
        if (!res || !res.data) return null; // no tile: nothing drawn there
        const bmp = await createImageBitmap(new Blob([res.data], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
        const cv = document.createElement("canvas");
        cv.width = bmp.width; cv.height = bmp.height;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, bmp.width, bmp.height);
      })();
      job.catch(() => tileCache.delete(key)); // a network error is retried on the next click
      tileCache.set(key, job);
    }
    return tileCache.get(key);
  }

  async function readValue(r, ll) {
    const tile = currentTile(r);
    const z = headers[tile].maxZoom;
    const n = 2 ** z;
    const s = Math.sin((ll.lat * Math.PI) / 180);
    const fx = ((ll.lng + 180) / 360) * n;
    const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    const tx = Math.floor(fx), ty = Math.floor(fy);
    if (tx < 0 || ty < 0 || tx >= n || ty >= n) return null;
    const img = await loadTile(tile, z, tx, ty);
    if (!img) return { value: 0, step: 0 }; // no tile: nothing drawn here
    const px = Math.min(img.width - 1, Math.floor((fx - tx) * img.width));
    const py = Math.min(img.height - 1, Math.floor((fy - ty) * img.height));
    const i = (py * img.width + px) * 4;
    return invertRamp(img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3], r.legend.stops);
  }

  const rampCache = new Map();
  function rampRgba(stops) {
    if (!rampCache.has(stops)) {
      rampCache.set(stops, stops.map(([v, c, a]) => {
        const k = parseInt(c.slice(1), 16);
        return [v, (k >> 16) & 255, (k >> 8) & 255, k & 255, Math.round((a ?? 1) * 255)];
      }));
    }
    return rampCache.get(stops);
  }

  // Returns {value, step, above} or null when the colour is not on the ramp.
  function invertRamp(R, G, B, A, stops) {
    const S = rampRgba(stops);
    if (A === 0) return { value: S[0][4] === 0 ? S[0][0] : null, step: 0 };
    const px = [R, G, B, A];
    // Where the pixel is semi-transparent, only alpha is reliable.
    const chans = A < 255 ? [3] : [0, 1, 2, 3];
    let best = null;
    const steps = [];
    for (let k = 0; k < S.length - 1; k++) {
      const a = S[k], b = S[k + 1];
      let num = 0, den = 0, maxd = 0;
      for (const c of chans) {
        const d = b[c + 1] - a[c + 1];
        num += d * (px[c] + 0.5 - a[c + 1]); // QGIS truncates, so take mid-level
        den += d * d;
        maxd = Math.max(maxd, Math.abs(d));
      }
      steps[k] = maxd ? (b[0] - a[0]) / maxd : Infinity; // value change per colour level
      if (!den) continue;
      const t = Math.min(1, Math.max(0, num / den));
      let res = 0;
      for (const c of chans) {
        const e = px[c] - (a[c + 1] + (b[c + 1] - a[c + 1]) * t);
        res += e * e;
      }
      if (!best || res < best.res) best = { res, k, t, tol: 1.5 / maxd };
    }
    if (!best || best.res > 3 * 3 * chans.length) return null;
    const a = S[best.k], b = S[best.k + 1];
    // Near a legend stop the neighbouring segment may be the right one: widen the margin.
    let step = steps[best.k];
    if (best.t <= best.tol && best.k > 0 && isFinite(steps[best.k - 1])) step = Math.max(step, steps[best.k - 1]);
    if (1 - best.t <= best.tol && best.k < S.length - 2 && isFinite(steps[best.k + 1])) step = Math.max(step, steps[best.k + 1]);
    // The top colour also covers values above the last stop (QGIS clamps):
    // those are shown as the legend maximum.
    const top = S[S.length - 1];
    if (best.k === S.length - 2 && chans.every((c) => px[c] === top[c + 1])) {
      return { value: top[0], step, above: true };
    }
    return { value: a[0] + (b[0] - a[0]) * best.t, step, above: false };
  }

  // Values are shown rounded to the nearest ROUND_TO (e.g. 232 -> 230, 458 -> 460).
  const ROUND_TO = 5;
  function fmtReading(v, unit) {
    if (v === null) return null;
    if (v.value === 0 && !v.step) return `0 ${unit}`;
    if (v.value < ROUND_TO / 2) return `< ${ROUND_TO} ${unit}`;
    return `${nf0.format(Math.round(v.value / ROUND_TO) * ROUND_TO)} ${unit}`;
  }

  // Layer name in the popup, with the chosen radius when the layer has variants
  function readingName(r) {
    if (!r.variants) return r.title;
    const v = r.variants.find((x) => x.id === currentTile(r));
    return `${titleFor(r)}, ${v ? v.label : ""} radius`;
  }
  // Sentence describing a demand layer (config `describe`, {v} = chosen radius, {temp} = maximum temperature)
  function describe(r) {
    if (!r.describe) return readingName(r);
    const v = currentVariant(r) || {};
    return r.describe.replace("{v}", v.label || "").replace("{temp}", v.temp || "");
  }
  function openValuePopup(layers, values, lngLat) {
    const el = h("div", { class: "pp pp-values" },
      layers.map((r, i) => h("div", { class: "pv" },
        h("span", { class: "pv-val" }, fmtReading(values[i], r.legend.unit) ?? h("span", { class: "muted" }, "No value here")),
        h("p", { class: "pv-name" }, describe(r)))));
    if (popup) popup.remove();
    popup = new maplibregl.Popup({ maxWidth: "320px", focusAfterOpen: false }).setLngLat(lngLat).setDOMContent(el).addTo(map);
  }

  function applyVisibility() {
    if (!state.mapReady) return;
    const vis = (on) => (on ? "visible" : "none");
    // used through the combination instead, switched off by the scenario, or used for the cut
    const combined = (r) => (combining() && r.combine) || (!state.manual && r.group === constraintGroup) || scenarioCut() === r;
    for (const r of rasters) {
      for (const t of tilesOf(r)) {
        const src = map.getSource(t);
        if (!src) continue;
        const url = atlasTiles(r, t);
        if (shownTiles[t] !== url[0]) { shownTiles[t] = url[0]; src.setTiles(url); }
      }
    }
    for (const r of rasters) {
      for (const t of tilesOf(r)) if (map.getLayer(t)) map.setLayoutProperty(t, "visibility", vis(state.active.has(r.id) && t === currentTile(r) && !combined(r)));
    }
    updateCombo();
    if (map.getLayer(INDUSTRY)) map.setLayoutProperty(INDUSTRY, "visibility", vis(state.active.has(INDUSTRY)));
    for (const id of state.basemapLayers) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis(state.active.has(BASEMAP)));
    baseCursor = queryable().length ? "crosshair" : "";
    map.getCanvas().style.cursor = baseCursor;
  }

  // ---------------------------------------------------------------- popup
  const BANDS = { lt300: "Below 300 °C", "300-500": "300–500 °C", "500-800": "500–800 °C", gt800: "Above 800 °C" };
  let popup;
  function row(label, value) {
    return h("div", { class: "pp-row" }, h("dt", {}, label), h("dd", {}, value === null ? h("span", { class: "muted" }, "Not available") : value));
  }
  function openPopup(p, lngLat) {
    const co2 = numOrNull(p.co2_t);
    const el = h("div", { class: "pp" },
      h("h3", {}, p.name),
      h("p", { class: "pp-sub" }, p.country),
      h("dl", {},
        row(`NACE ${p.nace_id}`, p.nace || null),
        row("Temperature category", BANDS[p.temp] || null),
        row(`CO₂ (${C.industry.year})`, co2 === null ? null : `${nf0.format(co2)} t`)));
    if (popup) popup.remove();
    popup = new maplibregl.Popup({ maxWidth: "300px", focusAfterOpen: false, offset: 8 }).setLngLat(lngLat).setDOMContent(el).addTo(map);
  }

  // ---------------------------------------------------------------- mobile sheet
  const sheetBtn = document.getElementById("sheet-toggle");
  const panel = document.getElementById("panel");
  sheetBtn.addEventListener("click", () => {
    const open = !panel.classList.contains("open");
    panel.classList.toggle("open", open);
    sheetBtn.setAttribute("aria-expanded", String(open));
  });

  // ---------------------------------------------------------------- boot
  refreshPanel();
  syncUrl();

  const industryReady = fetch(C.industry.url)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((fc) => {
      state.industry = fc;
    })
    .catch((err) => {
      console.error(err);
      rows[INDUSTRY].note.textContent = "Could not load";
      showNotice("The industry layer could not be loaded. Check that data/industry.geojson is published with the page.");
    });

  Promise.all([loadBasemap(), probeTiles(), mapLoaded, loadMask()]).then(async ([style]) => {
    // a scenario in the link: one at a time, and the constraints follow its preset
    singleScenario();
    if (activeScenario()) { applyPreset(activeScenario()); state.manual = false; }
    else if (!state.manual) clearConstraints(); // neither scenario nor manual mode: nothing ticked
    if (style) {
      const styleLoaded = new Promise((res) => map.once("style.load", res));
      map.setStyle(style, { diff: false });
      await styleLoaded;
      state.basemapLayers = style.layers.filter((l) => l.type !== "background").map((l) => l.id);
      beforeId = (style.layers.find((l) => l.type === "symbol") || {}).id;
    } else {
      addFallbackBasemap();
      if (C.basemap) showNotice("The detailed base map could not be loaded, so simplified country outlines are shown.", 9000);
    }
    addRasterLayers();
    await industryReady;
    addIndustryLayer();
    state.mapReady = true;
    applyVisibility();
    refreshPanel();
    syncUrl(); // variants may have fallen back to a published one
    if (allTiles.every((t) => state.available[t] === false)) {
      showNotice("The raster layers have not been published yet.", 9000);
    }
    window.__atlasReady = true;
  });

  window.__atlas = { map, state, inMask, readValue: (id, lng, lat) => readValue(byId[id], { lng, lat }) };
})();
