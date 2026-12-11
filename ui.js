// Panels, controls, legend and details. Layout matches regime-change.
//
//   controls --> one tract color layer + extras --> legend, 3D view
//   hover / click a shape --> details panel (click pins it)
(function(){
var map = map_81f614882c315cc8a20dc059629ce4e3;
var PHONE = window.matchMedia('(max-width:700px)');
var SIDE_MIN = 260, SIDE_MAX = 720, SECTION_MIN = 80;
var root = document.documentElement;

function $(id){ return document.getElementById(id); }

// --- Tract colors: one at a time ---------------------------------------
// value() also sets the 3D height; lo..hi is the height range.

var SVI_KEY = [['#238443','High (0.75-1.00)'],['#78c679','Moderate-high (0.50-0.75)'],['#c2e699','Low-moderate (0.25-0.50)'],['#ffffcc','Low (0.00-0.25)']];
var MIN_KEY = [['#3f007d','97%+'],['#6a51a3','90-97%'],['#9e9ac8','75-90%'],['#cbc9e2','50-75%'],['#f2f0f7','Under 50%']];
var COLORS = {
  svi:{title:'Overall SVI (national percentile)', layer:choropleth_16a573e410c3036aa9f5ae79511ce959, key:SVI_KEY,
    lo:0, hi:1, height:'overall SVI', value:function(d){ return d.r; }, color:function(d){ return sviCol(d.r); }},
  driver:{title:'#1 structural driver', layer:geo_json_cbd8c3b3a785c6e242ed10f7b457e624,
    key:Object.keys(DRV_COL).map(function(k){ return [DRV_COL[k], SVI.LAB[k]]; }),
    // A driver is a category, so height is overall SVI. Its share of the
    // score would mislead: it runs highest in the least vulnerable tracts.
    lo:0, hi:1, height:'overall SVI', value:function(d){ return d.r; },
    color:function(d){ return d.s ? DRV_COL[d.s[0][0]] : '#cccccc'; }},
  minority:{title:'Minority share', layer:minority_layer, key:MIN_KEY,
    lo:0, hi:100, height:'minority share', value:function(d){ return d.MINRTY ? d.MINRTY[0] : undefined; },
    color:function(d){ return d.MINRTY ? mcol(d.MINRTY[0], false) : '#eeeeee'; }},
  none:{title:'', layer:geo_json_61cc50ef9183145099fdb1e3ebcef135, key:[]}
};
var BASES = {osm:tile_layer_89240c9b1be5fc90cde2dd77200731a4, gray:tile_gray, topo:tile_topo};
var EXTRAS = {county:countyLayer, trams:HOLC.trams, nohs:noHsGroup}, extraOn = {county:true, trams:true, nohs:true};

var UI = window.UI = {color:'svi', base:'osm', scale:'all', county:'all', height:1, fit:1, view:'map', COLORS:COLORS, BASES:BASES,
  on:function(k){ return map.hasLayer(EXTRAS[k]); }, legend:legend, show:show, hover:hover, redraw3d:function(){}};

function setLayer(layer, on){ if(on){ map.addLayer(layer); } else { map.removeLayer(layer); } }

function draw(){
  Object.keys(COLORS).forEach(function(k){ setLayer(COLORS[k].layer, k === UI.color); });
  Object.keys(BASES).forEach(function(k){ setLayer(BASES[k], k === UI.base); });
  Object.keys(EXTRAS).forEach(function(k){ setLayer(EXTRAS[k], extraOn[k]); });
  if(UI.on('nohs')){ noHsGroup.bringToFront(); }
  HOLC.tramsSync();
  Array.prototype.forEach.call(document.querySelectorAll('.seg[data-ui] button'), function(b){
    b.classList.toggle('on', UI[b.parentNode.getAttribute('data-ui')] === b.getAttribute('data-v'));
  });
  legend();
  UI.redraw3d();
}

Array.prototype.forEach.call(document.querySelectorAll('.seg[data-ui]'), function(seg){
  seg.addEventListener('click', function(e){
    var v = e.target.getAttribute('data-v');
    if(!v){ return; }
    if(seg.id === 'cty'){ only(v, true); return; }
    UI[seg.getAttribute('data-ui')] = v;
    draw();
  });
});
$('tall').oninput = function(){ UI.height = +this.value; UI.redraw3d(); };

// --- Layer list ---------------------------------------------------------

// Every layer has a checkbox; a layer that is on shows its legend. Tract
// layers would cover each other, so ticking one unticks the last.
function layer(k, name, on, legend){
  return '<div class="lay"><label><input type="checkbox" data-layer="' + k + '"' + (on ? ' checked' : '') + '>' + name + '</label>'
    + (on && legend ? '<div class="cats">' + legend + '</div>' : '') + '</div>';
}
$('lg').onchange = function(e){
  var k = e.target.getAttribute('data-layer');
  if(k === 'holc'){ HOLC.toggle(); }
  else if(COLORS[k]){ UI.color = e.target.checked ? k : 'none'; draw(); }
  else { extraOn[k] = e.target.checked; draw(); }
  // The list was redrawn: give the keyboard its place back.
  $('lg').querySelector('[data-layer="' + k + '"]').focus({preventScroll:true});
};

// Legend entries are switches too. Each names a CSS class its shapes carry; off
// classes are hidden by one style rule, on both maps. 3D reads UI.off.
var off = UI.off = {}, offCss = document.head.appendChild(document.createElement('style'));
UI.cls = function(k, col){ return 'k-' + k + '-' + col.replace('#', ''); };
function entry(icon, text, cls){
  if(!cls){ return '<div>' + icon + text + '</div>'; }
  return '<button type="button" data-off="' + cls + '" aria-pressed="' + !off[cls] + '">' + icon + '<span>' + text + '</span></button>';
}
function swatches(rows, k){ return rows.map(function(r){ return entry('<i style="background:' + r[0] + '"></i>', r[1], k && UI.cls(k, r[0])); }).join(''); }
function line(css, text, cls){ return entry('<i class="ln" style="border-top:' + css + '"></i>', text, cls); }
$('lg').onclick = function(e){
  var b = e.target.closest('[data-off]');
  if(!b){ return; }
  var cls = b.getAttribute('data-off');
  off[cls] = !off[cls];
  b.setAttribute('aria-pressed', !off[cls]);
  var gone = Object.keys(off).filter(function(k){ return off[k]; });
  offCss.textContent = gone.length ? '.' + gone.join(',.') + '{display:none}' : '';
  UI.redraw3d();
};
// Leaflet reads className when it draws a shape; drawn ones get it now.
function tag(l, cls){
  l.options.className = ((l.options.className || '') + ' ' + cls).trim();
  if(l.getElement && l.getElement()){ l.getElement().classList.add(cls); }
}

// --- One county at a time -------------------------------------------------
// Tracts, county lines and names carry the class c-<county FIPS>, so one style
// rule hides the other counties. The 1930s layers and streetcar lines cross
// county lines: their panes are clipped to the county instead.

var ctyCss = document.head.appendChild(document.createElement('style')), CLIPPED = ['past', 'trams'];
UI.shown = function(id){ return UI.county === 'all' || id.slice(0, 5) === UI.county; };
var COUNTY = {}, FIPS = {};   // by code, by name
COUNTY_LINES.features.forEach(function(f){ COUNTY[f.properties.GEOID] = f; FIPS[f.properties.NAME] = f.properties.GEOID; });

function outlinePath(m){
  var g = COUNTY[UI.county].geometry;
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(function(poly){
    return poly.map(function(ring){
      return 'M' + ring.map(function(p){ var q = m.latLngToLayerPoint([p[1], p[0]]); return q.x + ' ' + q.y; }).join('L') + 'Z';
    }).join('');
  }).join('');
}
UI.clip = function(){
  HOLC.maps().forEach(function(m){
    var css = UI.county === 'all' ? '' : 'path("' + outlinePath(m) + '")';
    CLIPPED.forEach(function(n){ if(m.getPane(n)){ m.getPane(n).style.clipPath = css; } });
  });
};
map.on('zoomend viewreset moveend', UI.clip);

function only(county, go){
  UI.county = county;
  ctyCss.textContent = Object.keys(COUNTY).filter(function(k){ return !UI.shown(k); }).map(function(k){ return '.c-' + k; }).join(',') + '{display:none!important}';
  if(shownId && FEATS[shownId] && !UI.shown(shownId)){ close(); }
  UI.clip();
  draw();
  if(go && county !== 'all'){ jump([COUNTY[county].properties.NAME]); }
}
$('cty').innerHTML = '<button type="button" data-v="all">All</button>' + CITY.map(function(c){
  return c[1].map(function(n){ return '<button type="button" data-v="' + FIPS[n] + '">' + n + '</button>'; }).join('');
}).join('');

function legend(){
  var flat = UI.view === 'map', mode = HOLC.state.mode;
  var h = ['svi', 'driver', 'minority'].map(function(k){
    var c = COLORS[k];
    // 3D names the height: it differs from the color for #1 driver.
    return layer(k, c.title, UI.color === k, swatches(c.key, k) + (flat ? '' : '<small><b>Height: ' + c.height + '.</b> Taller = higher'
      + (UI.scale === 'each' ? ', scaled within each county: compare heights inside a county only' : '') + '.</small>'));
  }).join('');
  if(flat){
    h += layer('holc', '1930s redlining (HOLC grades)', mode !== 'off',
      swatches(['A','B','C','D'].map(function(g){ return [HOLC.COL[g], g + ' ' + HOLC.NAME[g]]; }), HOLC.state.view !== 'scan' && 'holc')
      + '<small>Tract score: area-weighted grade, A=1 to D=4</small>');
  }
  h += layer('trams', 'Historic streetcar lines', UI.on('trams'), line('2.5px solid ' + HOLC.TRAM_COL, 'Atlanta 1928, Detroit 1941', 'k-tram-main') + line('1.5px dashed ' + HOLC.TRAM_COL, 'Atlanta 1871-1920', 'k-tram-early'))
    + layer('nohs', 'No-diploma priority tracts (DeKalb)', UI.on('nohs'), line('4px solid #e6007e', 'Priority tracts', UI.cls('nohs', '#e6007e')) + line('4px solid #08519c', 'Dunwoody cluster schools', UI.cls('nohs', '#08519c')))
    + layer('county', 'County boundaries', UI.on('county'));
  $('lg').innerHTML = h;
}

// --- Details panel ------------------------------------------------------
// Hovering previews a tract. A click pins it, so the pointer can cross
// other tracts to reach the panel; Close or a second click unpins.

var info = $('info'), pinned = null, shownId = null, ring = null;
map.createPane('hl').style.zIndex = 448;
map.getPane('hl').style.pointerEvents = 'none';

var FEATS = {};
EXTRA_GEO.features.forEach(function(f){ FEATS[f.properties.GEOID] = f; });
minority_data.features.forEach(function(f){ FEATS[f.properties.GEOID] = f; });
UI.FEATS = FEATS;

function mark(id){
  if(ring){ map.removeLayer(ring); ring = null; }
  UI.marked = id;
  if(id && FEATS[id]){ ring = L.geoJson(FEATS[id], {pane:'hl', interactive:false, style:{color:'#111', weight:3, fill:false}}).addTo(map); }
  UI.redraw3d();
}

function show(html, key, pin){
  info.querySelector('.ibd').innerHTML = html;
  info.querySelector('.ibd').scrollTop = 0;
  shownId = key;
  pinned = pin ? key : null;
  info.querySelector('.ihd span').textContent = pin ? 'Pinned' : 'Click the map to pin';
  info.hidden = false;
  document.body.classList.add('info');
  document.body.classList.toggle('pinned', !!pin);
  if(pin && PHONE.matches){ $('sheet').scrollTop = 0; }
  mark(FEATS[key] ? key : null);
  // Docking narrows the map: keep the pinned tract in view.
  if(pin && ring && !PHONE.matches){
    map.invalidateSize({animate:false});
    map.panInside(ring.getBounds().getCenter(), {padding:[60, 60], animate:false});
  }
}
function close(){
  info.hidden = true;
  pinned = shownId = null;
  document.body.classList.remove('info', 'pinned');
  mark(null);
}
function hover(id){ if(SVI.HOVER && !pinned && id !== shownId && SVI.DATA[id]){ show(SVI.popupHtml(id), id, false); } }
UI.unpreview = function(){ if(!pinned && !info.hidden){ close(); } };
UI.pick = function(id){
  if(!SVI.DATA[id]){ return; }
  if(pinned === id){ close(); return; }
  show(SVI.popupHtml(id), id, true);
};
$('infoClose').onclick = close;

function attach(l, k){
  if(l.unbindPopup){ l.unbindPopup(); }
  if(l.eachLayer && !l.feature){ l.eachLayer(function(x){ attach(x, k); }); return; }
  if(!l.feature){ return; }
  var id = l.feature.properties.GEOID || l.feature.id;
  // Compare modes show a one-line tip on hover instead (redlining.js).
  l.on('mouseover', function(){ if(!SVI.quiet){ hover(id); } });
  l.on('click', function(){ UI.pick(id); });
  var col = k === 'nohs' ? l.options.color : COLORS[k].color && COLORS[k].color(SVI.DATA[id] || {});
  if(col){ tag(l, UI.cls(k, col)); }
  tag(l, 'c-' + id.slice(0, 5));
}
Object.keys(COLORS).forEach(function(k){ attach(COLORS[k].layer, k); });
attach(noHsGroup, 'nohs');

// --- Top bar: view and jump buttons -------------------------------------

// Part of the map under a floating preview; docked panels cover none.
function pads(){ return {left:0, right:PHONE.matches || info.hidden || pinned ? 0 : info.offsetWidth + 20}; }
UI.pads = pads;
// 3D heights grow as the view widens, or a whole metro would look flat.
var FIT_ZOOM = 11, FIT_RATE = 0.45;
function fit(){ UI.fit = Math.pow(2, Math.max(0, FIT_ZOOM - map.getZoom()) * FIT_RATE); UI.redraw3d(); }
function jump(names){
  UI.unpreview();
  var b = L.latLngBounds([]), p = pads(), top = PHONE.matches ? 0 : $('top').offsetHeight + 16;
  names.forEach(function(n){ b.extend(ctyBounds[n]); });
  map.fitBounds(b, {animate:false, paddingTopLeft:[p.left, top], paddingBottomRight:[p.right, 0]});
  fit();
  if(UI.fly3d){ UI.fly3d(); }
}
CITY.forEach(function(c){
  var g = document.createElement('span');
  [[c[0], c[1]]].concat(c[1].map(function(n){ return [n, [n]]; })).forEach(function(x, i){
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = x[0]; b.className = i ? '' : 'city';
    b.onclick = function(){
      // With one county on, the data follows the button
      if(UI.county !== 'all'){ only(i ? FIPS[x[0]] : 'all'); }
      jump(x[1]);
    };
    g.appendChild(b);
  });
  $('top').appendChild(g);
});

function setView(v){
  UI.view = v;
  Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-view') === v); });
  $('c3d').hidden = v !== '3d';
  $('holc-ctl').hidden = v === '3d';
  $('holc-tip').style.display = 'none';
  draw();
  if(v === '3d'){ fit(); TERRAIN.open(); } else { TERRAIN.close(); }
}
UI.setView = setView;
$('vw').onclick = function(e){ var v = e.target.getAttribute('data-view'); if(v && v !== UI.view){ setView(v); } };

// --- My location (locate.js) --------------------------------------------

var ZOOM_FLAT = 15, ZOOM_3D = 12, ZOOM_3D_PHONE = 11;   // closer in 3D, the blocks hide the view
var AROUND = [[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]], M_PER_DEG = 111320;

// Name and pin the tract. If the GPS error reaches another tract, say so.
function foundMe(me){
  var t = TERRAIN.at(me.lng, me.lat), near = ' Accurate to about ' + UI.locate.dist(me.acc);
  if(!t){ return 'You are outside the six mapped counties.' + near + '.'; }
  var d = SVI.DATA[t.id], r = me.acc / M_PER_DEG, rx = r / Math.cos(me.lat * Math.PI / 180);
  var edge = AROUND.some(function(a){ return TERRAIN.at(me.lng + a[0] * rx, me.lat + a[1] * r) !== t; });
  near += edge ? ', so you could be in a neighboring tract.' : '.';
  if(!d){ return 'You are in a tract with no SVI data.' + near; }
  if(!UI.shown(t.id)){ only('all'); }
  show(SVI.popupHtml(t.id), t.id, true);
  return 'You are in ' + d.n + '.' + near;
}
UI.locate = locateMe(map, {pads:pads, found:foundMe, after:function(){ fit(); UI.fly3d(); },
  zoom:function(){ return UI.view !== '3d' ? ZOOM_FLAT : PHONE.matches ? ZOOM_3D_PHONE : ZOOM_3D; },
  where:function(){
    TERRAIN.toMap();
    var c = map.getCenter(), z = map.getZoom();
    return function(){ map.setView(c, z, {animate:false}); fit(); UI.fly3d(); };
  }});
$('tbtn').prepend(UI.locate.button());

// --- Resizing -----------------------------------------------------------

function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

// Drag or arrow keys; size() reads the current size, set() applies one.
function resizer(id, axis, dir, size, set){
  var h = $(id);
  h.addEventListener('pointerdown', function(e){
    var at = e[axis], was = size();
    h.setPointerCapture(e.pointerId);
    h.onpointermove = function(ev){ set(was + (ev[axis] - at) * dir); };
  });
  ['pointerup', 'pointercancel'].forEach(function(t){ h.addEventListener(t, function(){ h.onpointermove = null; }); });
  h.addEventListener('keydown', function(e){
    var d = {ArrowRight:20, ArrowDown:20, ArrowLeft:-20, ArrowUp:-20}[e.key];
    if(d){ e.preventDefault(); set(size() + d * dir); }
  });
}
function width(name){ return function(w){ root.style.setProperty(name, clamp(w, SIDE_MIN, Math.min(SIDE_MAX, window.innerWidth - 300)) + 'px'); }; }
resizer('edge', 'clientX', 1, function(){ return $('side').offsetWidth; }, width('--sideW'));
resizer('infoEdge', 'clientX', -1, function(){ return info.offsetWidth; }, width('--infoW'));
resizer('split', 'clientY', 1, function(){ return $('ctl').offsetHeight; }, function(h){
  root.style.setProperty('--topH', clamp(h, SECTION_MIN, $('side').clientHeight - SECTION_MIN) + 'px');
});

// Phone bar under the map: drag to any height (15-90%); tap steps.
var SNAPS = [0.25, 0.5, 0.85], MAP_MIN = 0.15, MAP_MAX = 0.9, TAP_PX = 6, drag = null;
function setMapH(px){ root.style.setProperty('--mapH', clamp(px, window.innerHeight * MAP_MIN, window.innerHeight * MAP_MAX - $('top').offsetHeight) + 'px'); }
function step(){
  var share = $('mapbox').offsetHeight / window.innerHeight;
  var next = SNAPS.filter(function(s){ return s > share + 0.08; })[0] || SNAPS[0];
  setMapH(window.innerHeight * next);
}
$('grab').addEventListener('pointerdown', function(e){ this.setPointerCapture(e.pointerId); drag = {y:e.clientY, h:$('mapbox').offsetHeight, moved:false}; });
$('grab').addEventListener('pointermove', function(e){
  if(!drag){ return; }
  if(Math.abs(e.clientY - drag.y) > TAP_PX){ drag.moved = true; }
  if(drag.moved){ setMapH(drag.h + e.clientY - drag.y); }
});
$('grab').addEventListener('pointerup', function(){ if(drag && !drag.moved){ step(); } drag = null; });
$('grab').addEventListener('pointercancel', function(){ drag = null; });
$('grab').addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); step(); } });

dock.tab({side:'left', at:'var(--leftW)', bottom:'0px', off:'no-left'});
new ResizeObserver(function(){ map.invalidateSize(PHONE.matches ? {pan:false} : {animate:false}); HOLC.resize(); }).observe($('mapbox'));
new ResizeObserver(function(){ root.style.setProperty('--barH', $('top').offsetHeight + 'px'); }).observe($('top'));

map.zoomControl.setPosition('bottomright');
map.invalidateSize();
draw();
jump(['DeKalb']);
})();
