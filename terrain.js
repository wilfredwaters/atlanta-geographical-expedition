// 3D view: census tracts raised by the variable that colors them (by overall
// SVI for #1 driver, a category), so it reads as terrain. deck.gl (WebGL) loads on first use and draws
// over the Leaflet map, which keeps the shared center and zoom.
//
// Lines ride on the terrain: each point takes its tract's height. County
// lines climb the steps between tracts. Streetcar lines break there, as
// hundreds of short risers would read as fences.
//
//        ____                  ____
//   ____|    |____  county  ___    ____  streetcar
var TERRAIN = window.TERRAIN = (function(){
var SRC = 'https://cdn.jsdelivr.net/npm/deck.gl@9.1.14/dist.min.js';
var MAX_M = 7000;        // meters from lowest to highest value at 1x: about 1/5 of DeKalb's width
var BASE_M = 150;        // lowest scored tract, so it still shows as a block
var LIFT_M = 40;         // lines sit this far above the tops
var PITCH = 52, BEARING = -18, TURN = 30;
var CELL = 0.02;         // degrees, lookup grid
var STEP = 0.0015;       // degrees, longest line piece between height samples
var EDGE = 0.0006;       // degrees, nudge that finds the tracts either side of a county line

var map = map_81f614882c315cc8a20dc059629ce4e3;
var box = document.getElementById('terrain'), msg = document.getElementById('tmsg');
var deckgl = null, loading = false, view = null, tracts = null, grid = {}, lines = null;
var isOpen = false;

function rgb(hex, a){ var n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255, a === undefined ? 255 : a]; }
function polys(g){ return g.type === 'Polygon' ? [g.coordinates] : g.coordinates; }

// --- Heights ------------------------------------------------------------

// Height range: fixed for all counties, or each county's own 2nd to 98th
// percentile, which shows small differences where values bunch together.
function ranges(c){
  if(UI.scale === 'all'){ return function(){ return [c.lo, c.hi]; }; }
  var by = {};
  tracts.forEach(function(f){
    var v = c.value(f.d), k = f.id.slice(0, 5);
    if(v !== undefined){ (by[k] = by[k] || []).push(v); }
  });
  Object.keys(by).forEach(function(k){
    var a = by[k].sort(function(x, y){ return x - y; });
    by[k] = [a[Math.floor(a.length * 0.02)], a[Math.floor((a.length - 1) * 0.98)]];
  });
  return function(id){ return by[id.slice(0, 5)]; };
}

function setHeights(){
  var c = UI.COLORS[UI.color];
  // No tract layer on: flat ground, so lines and the map still show.
  if(!c.value){ tracts.forEach(function(f){ f.off = true; f.h = 0; }); return; }
  var range = ranges(c);
  tracts.forEach(function(f){
    var v = c.value(f.d);
    f.fill = rgb(c.color(f.d));
    f.off = UI.off[UI.cls(UI.color, c.color(f.d))] || !UI.shown(f.id);
    if(v === undefined || f.off){ f.h = 0; return; }
    var r = range(f.id), t = (v - r[0]) / ((r[1] - r[0]) || 1);
    f.h = (BASE_M + MAX_M * Math.max(0, Math.min(1, t))) * UI.height * UI.fit;
  });
}

// --- Which tract is under a point? --------------------------------------

function build(){
  tracts = Object.keys(UI.FEATS).map(function(id){
    var g = UI.FEATS[id].geometry;
    return {type:'Feature', id:id, geometry:g, properties:{}, d:SVI.DATA[id] || {}};
  });
  tracts.forEach(function(f){
    polys(f.geometry).forEach(function(p){
      var xs = p[0].map(function(q){ return q[0]; }), ys = p[0].map(function(q){ return q[1]; });
      var x1 = Math.max.apply(null, xs), y1 = Math.max.apply(null, ys);
      for(var i = Math.floor(Math.min.apply(null, xs) / CELL); i <= Math.floor(x1 / CELL); i++){
        for(var j = Math.floor(Math.min.apply(null, ys) / CELL); j <= Math.floor(y1 / CELL); j++){
          (grid[i + ',' + j] = grid[i + ',' + j] || []).push([f, p]);
        }
      }
    });
  });
}

function inPoly(x, y, rings){
  var inside = false;
  rings.forEach(function(r){
    for(var i = 0, j = r.length - 1; i < r.length; j = i++){
      if((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]){ inside = !inside; }
    }
  });
  return inside;
}
function tractAt(x, y){
  var hit = (grid[Math.floor(x / CELL) + ',' + Math.floor(y / CELL)] || []).filter(function(c){ return inPoly(x, y, c[1]); })[0];
  return hit ? hit[0] : null;
}

// --- Lines on the terrain -----------------------------------------------

// Split a line into short pieces and note the tracts under each point.
function sample(path, nudge){
  var out = [];
  path.forEach(function(p, i){
    var q = path[i + 1], n = q ? Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / STEP)) : 1;
    for(var k = 0; k < n; k++){
      var x = q ? p[0] + (q[0] - p[0]) * k / n : p[0], y = q ? p[1] + (q[1] - p[1]) * k / n : p[1];
      var at = nudge ? [[1,1],[1,-1],[-1,1],[-1,-1]].map(function(d){ return tractAt(x + d[0] * EDGE, y + d[1] * EDGE); }) : [tractAt(x, y)];
      out.push([x, y, at.filter(Boolean)]);
    }
  });
  return out;
}
function drape(pts, climb){
  var out = [], runs = [out], last = null;
  pts.forEach(function(p){
    // With one county on, lines stop at its border
    if(UI.county !== 'all' && !p[2].some(function(f){ return UI.shown(f.id); })){ last = null; out = []; runs.push(out); return; }
    var h = LIFT_M + p[2].reduce(function(m, f){ return Math.max(m, f.h); }, 0);
    if(last && h !== last[2]){
      if(climb){ out.push(h > last[2] ? [last[0], last[1], h] : [p[0], p[1], last[2]]); }
      else { out.push([p[0], p[1], last[2]]); out = []; runs.push(out); }
    }
    last = [p[0], p[1], h];
    out.push(last);
  });
  return runs.filter(function(r){ return r.length > 1; });
}

function buildLines(){
  lines = {trams:[], county:[]};
  TRAMS.features.forEach(function(f){
    var g = f.geometry, early = f.properties.y === 'early';
    (g.type === 'LineString' ? [g.coordinates] : g.coordinates).forEach(function(c){
      lines.trams.push({pts:sample(c, false), color:rgb(HOLC.TRAM_COL, early ? 150 : 255), w:early ? 1.5 : 2.5, cls:early ? 'k-tram-early' : 'k-tram-main'});
    });
  });
  COUNTY_LINES.features.forEach(function(f){
    polys(f.geometry).forEach(function(p){ p.forEach(function(r){ lines.county.push({pts:sample(r, true), color:[0, 0, 0, 255], w:3.5, county:f.properties.GEOID}); }); });
  });
}

function pathLayer(id, data){
  return new deck.PathLayer({id:id, data:data, getPath:function(d){ return d.path; }, getColor:function(d){ return d.color; },
    getWidth:function(d){ return d.w; }, widthUnits:'pixels', billboard:true, capRounded:true, jointRounded:true});
}
function outline(id, color, w){
  var f = tracts.filter(function(t){ return t.id === id; })[0];
  return f ? rim(f, color, w) : [];
}
// The top edge of one block.
function rim(f, color, w){
  return polys(f.geometry).map(function(p){
    return {path:p[0].map(function(q){ return [q[0], q[1], f.h + LIFT_M]; }), color:color, w:w};
  });
}

// --- Drawing ------------------------------------------------------------

var TILES = {
  osm:['https://tile.openstreetmap.org/{z}/{x}/{y}.png', 19, '© OpenStreetMap contributors'],
  gray:['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', 16, 'Esri, HERE, Garmin, © OpenStreetMap contributors'],
  topo:['https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}', 16, 'USGS The National Map']
};

function layers(){
  var t = TILES[UI.base], out = [], seen = tracts.filter(function(f){ return !f.off; });
  out.push(new deck.TileLayer({id:'base-' + UI.base, data:t[0], maxZoom:t[1], tileSize:256,
    renderSubLayers:function(p){
      var b = p.tile.boundingBox;
      return new deck.BitmapLayer(p, {data:null, image:p.data, bounds:[b[0][0], b[0][1], b[1][0], b[1][1]]});
    }}));
  out.push(new deck.GeoJsonLayer({id:'tracts', data:seen, extruded:true, pickable:true,
    getFillColor:function(f){ return f.fill; }, getElevation:function(f){ return f.h; },
    material:{ambient:0.55, diffuse:0.6, shininess:12, specularColor:[30, 30, 30]},
    updateTriggers:{getFillColor:[UI.color], getElevation:[UI.color, UI.scale, UI.height, UI.fit]}}));

  var rims = [];
  seen.forEach(function(f){ rims = rims.concat(rim(f, [255, 255, 255, 170], 0.8)); });
  out.push(pathLayer('rims', rims));

  function draped(k, climb){
    var all = [];
    lines[k].filter(function(l){ return !UI.off[l.cls] && (!l.county || UI.shown(l.county)); }).forEach(function(l){ drape(l.pts, climb).forEach(function(r){ all.push({path:r, color:l.color, w:l.w}); }); });
    return all;
  }
  if(UI.on('county')){ out.push(pathLayer('county', draped('county', true))); }
  if(UI.on('trams')){ out.push(pathLayer('trams', draped('trams', false))); }
  if(UI.on('nohs')){
    var o = [];
    [[NOHS_PRI, '#e6007e'], [NOHS_CLU, '#08519c']].forEach(function(g){
      if(UI.off[UI.cls('nohs', g[1])]){ return; }
      g[0].filter(UI.shown).forEach(function(id){ o = o.concat(outline(id, rgb(g[1]), 4)); });
    });
    out.push(pathLayer('nohs', o));
  }
  return out;
}

var base = [];
function marked(){ return UI.marked ? [pathLayer('mark', outline(UI.marked, [17, 17, 17, 255], 4))] : []; }
// My location, on top of its tract and never hidden behind a block.
function meDot(){
  var me = UI.locate && UI.locate.me;
  if(!me){ return []; }
  var t = tractAt(me.lng, me.lat);
  return [new deck.ScatterplotLayer({id:'me', data:[[me.lng, me.lat, (t ? t.h : 0) + LIFT_M]], getPosition:function(d){ return d; },
    getRadius:8, radiusUnits:'pixels', billboard:true, stroked:true, getFillColor:[26, 115, 232], getLineColor:[255, 255, 255],
    getLineWidth:3, lineWidthUnits:'pixels', parameters:{depthCompare:'always'}, updateTriggers:{getPosition:[UI.color, UI.scale, UI.height, UI.fit]}})];
}
function redraw(){
  if(!deckgl || !isOpen){ return; }
  var key = [UI.color, UI.scale, UI.height, UI.fit, UI.base, UI.on('county'), UI.on('trams'), UI.on('nohs'), UI.county, JSON.stringify(UI.off)].join();
  if(key !== redraw.key){ redraw.key = key; setHeights(); base = layers(); caption(); msg.textContent = TILES[UI.base][2] + ' · ' + help(); }
  deckgl.setProps({layers:base.concat(marked(), meDot())});
}
// On-map caption, as the legend sits below the map on phones.
function caption(){
  var c = UI.COLORS[UI.color];
  document.getElementById('tkey').hidden = !c.value;
  document.getElementById('tkey').innerHTML = '<b>Color:</b> ' + c.title + '<br><b>Height:</b> ' + c.height;
}
function help(){ return SVI.HOVER ? 'drag to move, right-drag to turn and tilt' : 'two fingers to turn and tilt'; }

// Camera. Leaflet counts zoom in 256px tiles, deck.gl in 512px ones.
function fromMap(){
  var c = map.getCenter();
  return {longitude:c.lng, latitude:c.lat, zoom:map.getZoom() - 1, pitch:view ? view.pitch : PITCH, bearing:view ? view.bearing : BEARING, maxPitch:75, minZoom:4, maxZoom:17};
}
function setCam(v, ms){
  view = v;
  deckgl.setProps({viewState:ms ? Object.assign({}, v, {transitionDuration:ms, transitionInterpolator:new deck.LinearInterpolator(['zoom', 'bearing', 'longitude', 'latitude'])}) : v});
}

function start(){
  if(!tracts){ build(); }
  buildLines();
  view = fromMap();
  deckgl = new deck.Deck({parent:box, views:new deck.MapView({repeat:false}), viewState:view, layers:[],
    controller:{touchRotate:true, dragRotate:true},
    onViewStateChange:function(e){ setCam(e.viewState, 0); },
    onHover:function(i){ if(i.object){ UI.hover(i.object.id); } },
    onClick:function(i){ if(i.object){ UI.pick(i.object.id); } },
    getCursor:function(s){ return s.isDragging ? 'grabbing' : s.isHovering ? 'pointer' : 'grab'; }});
  box.addEventListener('contextmenu', function(e){ e.preventDefault(); });
  redraw();
}

function fail(){ loading = false; UI.setView('map'); window.alert('3D needs WebGL and a network connection. Showing the flat map.'); }

function open(){
  isOpen = true;
  box.hidden = false;
  if(deckgl){ setCam(fromMap(), 0); redraw(); return; }
  if(loading){ return; }
  loading = true;
  msg.textContent = 'Loading 3D…';
  var s = document.createElement('script');
  s.src = SRC;
  s.onload = function(){ try { start(); } catch(e){ console.error(e); fail(); } };
  s.onerror = fail;
  document.head.appendChild(s);
}
// Bring the flat map to where the 3D camera is.
function toMap(){ if(deckgl && isOpen){ map.setView([view.latitude, view.longitude], Math.round(view.zoom + 1), {animate:false}); } }
function close(){
  toMap();
  isOpen = false;
  box.hidden = true;
}

document.getElementById('tbtn').onclick = function(e){
  var k = e.target.getAttribute('data-t');
  if(!k || !deckgl){ return; }
  var d = {'in':{zoom:view.zoom + 0.7}, out:{zoom:view.zoom - 0.7}, left:{bearing:view.bearing - TURN}, right:{bearing:view.bearing + TURN}}[k];
  setCam(Object.assign({}, view, d), 300);
};

UI.redraw3d = redraw;
UI.fly3d = function(){ if(isOpen && deckgl){ setCam(fromMap(), 0); } };
return {open:open, close:close, toMap:toMap, at:function(x, y){ if(!tracts){ build(); } return tractAt(x, y); }};
})();
