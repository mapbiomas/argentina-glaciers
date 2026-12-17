// ============================================================
// MapBiomas Argentina · Glaciers | Script 06-2 — Overlap correction and 2025 of region 5
// ============================================================
//
// DESCRIPTION:
//   Corrects the national map of 06-1 in two places: the overlap between
//   regions 1 and 2, and the year 2025 of region 5.
//
// METHODOLOGY:
//   1. Inside the overlap polygon, pixels that are glacier in region 1 become
//      glacier in the national map. The rest of the map does not change.
//   2. Inside region 5, the 2025 band is replaced by the 2024 band, because
//      the 2025 classification of that region is not reliable.
//
// INPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN} (06-1)
//   - FILTERS/GLACIER-FINAL-R1-{ANIO_INICIO}-{ANIO_FIN} (05-4)
//   - Overlap polygon, study regions and country boundary.
//
// OUTPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN}-v2
//
// PREVIOUS STEP: 06-1-national_integration.js
// NEXT STEP:     06-3-region5_south_georgia.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// ANIO_INICIO / ANIO_FIN must match 06-1. VERSION_OUT is read by 06-3.
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var VERSION_OUT = 'v2';
var EXPORTAR = true;

var GLACIAR = 34;

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathIntegrated = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/INTEGRATION/';
var pathFilter     = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
// 🔁 REPLACE: Country boundary (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pathPais       = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones   = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';

// 🔁 REPLACE: Polygon (ee.Geometry) of the overlap where region 1 prevails.
// The one below is the overlap between regions 1 and 2 in Argentina.
var geomParche = ee.Geometry.MultiPolygon(
  [[[[-69.69637246427438, -30.617530651763598],
     [-69.67302651700875, -30.605120585399302],
     [-69.63381423997478, -30.443043944642866],
     [-69.68805923509197, -30.3784967871315],
     [-69.77457656907634, -30.351836435328195],
     [-69.81096878099041, -30.355984078493563],
     [-69.82658996629314, -30.38071815501046],
     [-69.82470169114666, -30.382050951503793],
     [-69.8201526646574, -30.382347126033967],
     [-69.8146595005949, -30.384050112163436],
     [-69.81242790269451, -30.385234780663012],
     [-69.81088295030193, -30.386345394337518],
     [-69.80993881272869, -30.387085796440896],
     [-69.8091663365324, -30.388270428136508],
     [-69.80762138413982, -30.391083870848313],
     [-69.80710640000896, -30.394785645712833],
     [-69.80744972276287, -30.399375651719204],
     [-69.80315818833904, -30.401152370325],
     [-69.79955329942302, -30.402188774583873],
     [-69.79629173326092, -30.404557657298604],
     [-69.79457511949138, -30.4070745322121],
     [-69.7926868443449, -30.409443296390588],
     [-69.79251518296795, -30.41728941718899],
     [-69.792343521591, -30.423062574937966],
     [-69.79255911614416, -30.432163724546253],
     [-69.79230162407873, -30.433495818923742],
     [-69.79230162407873, -30.4349018988058],
     [-69.78878256585119, -30.434161859289638],
     [-69.78637930657385, -30.434309867642117],
     [-69.7836327245426, -30.4349018988058],
     [-69.78083980498369, -30.43582460055174],
     [-69.77929485259111, -30.43693463879352],
     [-69.77843654570634, -30.436638629831204],
     [-69.77517497954423, -30.436490625013096],
     [-69.7708834451204, -30.437378650552237],
     [-69.76779354033525, -30.43856267202464],
     [-69.76659191069658, -30.440486676253304],
     [-69.7653902810579, -30.44300262449657],
     [-69.76470363555009, -30.446110470920857],
     [-69.76315868315751, -30.44655444089325],
     [-69.76144206938798, -30.44803432619703],
     [-69.7595537942415, -30.450402095948302],
     [-69.75869548735673, -30.453953642720585],
     [-69.75818050322587, -30.457209113558353],
     [-69.75612056670244, -30.457357086921235],
     [-69.75131404814775, -30.458836808190068],
     [-69.74908245024736, -30.46061244404793],
     [-69.74582088408525, -30.462683978312704],
     [-69.74367127603294, -30.465136966006572],
     [-69.74281296914818, -30.467948192681174],
     [-69.74315629190208, -30.470611385208134],
     [-69.7438429374099, -30.473718351107113],
     [-69.74573121255638, -30.475937551768645],
     [-69.74882111734154, -30.47830464338882],
     [-69.75019440835716, -30.48007992433482],
     [-69.75242600625755, -30.481559300392465],
     [-69.75603089517357, -30.483038653967004],
     [-69.75798240873289, -30.48361287762401],
     [-69.75849739286375, -30.485240130986888],
     [-69.75557914945554, -30.48657149986577],
     [-69.7531758901782, -30.48819870376161],
     [-69.75163093778562, -30.490121727832985],
     [-69.7506009695239, -30.49219263433273],
     [-69.7506009695239, -30.4950030797972],
     [-69.75128761503171, -30.498553000129668],
     [-69.75626579496335, -30.50180697996591],
     [-69.75608663984585, -30.503684288518304],
     [-69.75316839643764, -30.50471960292548],
     [-69.7504218144064, -30.50471960292548],
     [-69.74475698896694, -30.50516330572602],
     [-69.73874884077358, -30.511670714209632],
     [-69.73531561323452, -30.527050130125357],
     [-69.7291358036642, -30.544792585589782],
     [-69.71952276655483, -30.553071288883803],
     [-69.72158270307827, -30.563123050816436],
     [-69.70990972944546, -30.567261708974087],
     [-69.71540289350796, -30.59327208825607],
     [-69.70922308393764, -30.602728677749273],
     [-69.70922308393764, -30.61277529267891]]],
   [[[-69.81650845024926, -30.353853717278945],
     [-69.65652004692895, -30.349705983802686],
     [-69.69703213188988, -30.242396440513588],
     [-69.72175137017113, -30.175342593277144],
     [-69.7856094023977, -30.188400905819698],
     [-69.8020888945852, -30.219852458344878],
     [-69.82543484185082, -30.21095209527151],
     [-69.83297639019317, -30.21580659546539],
     [-69.8350363267166, -30.219144161290853],
     [-69.83718209392852, -30.21921832813419],
     [-69.8405294907791, -30.220034159720115],
     [-69.84447770244903, -30.21921832813419],
     [-69.8471384537918, -30.217809148548724],
     [-69.84885506756133, -30.217438308460597],
     [-69.85340409405059, -30.218031651930588],
     [-69.85580735332793, -30.217067466974516],
     [-69.8581247819168, -30.214397367008427],
     [-69.86147217876739, -30.215287408382324],
     [-69.86842446453399, -30.214397367008427],
     [-69.88489851697695, -30.220106766075894],
     [-69.88661513074648, -30.221664242800852],
     [-69.88721594556581, -30.224037493244975],
     [-69.88406019834727, -30.23109332142529],
     [-69.88457518247813, -30.236877464379308],
     [-69.88594847349376, -30.241919772863216],
     [-69.88526182798594, -30.244589125568776],
     [-69.88436061916317, -30.246146227028213],
     [-69.88131361631602, -30.245923774731175],
     [-69.88406019834727, -30.24948275053929],
     [-69.87933951048106, -30.257415836772978],
     [-69.8808578565069, -30.261039843946243],
     [-69.8822046403982, -30.26421902344499],
     [-69.8836637621023, -30.266442984155056],
     [-69.88409246004457, -30.2679261691897],
     [-69.87842706938699, -30.26903819628881],
     [-69.87353529127255, -30.27163247751603],
     [-69.86641179371851, -30.274004073753023],
     [-69.85576878834742, -30.27956332689323],
     [-69.8466890137139, -30.26433678057534],
     [-69.85029390262991, -30.27501131974351],
     [-69.85029390262991, -30.28909400481683],
     [-69.8605935852471, -30.30865816922534],
     [-69.84868246310566, -30.329744707093372],
     [-69.83700948947285, -30.346337969934556],
     [-69.82396322482441, -30.351078385566773]]]]);

// ============================================================
// SECTION 3 — INPUT DATA: NATIONAL MAP (06-1) AND REGION 1 (05-4)
// ============================================================
var assetIntegrado = pathIntegrated + 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN;
var imgIntegrado = ee.Image(assetIntegrado);

var assetR1 = pathFilter + 'GLACIER-FINAL-R1-' + ANIO_INICIO + '-' + ANIO_FIN;
var imgR1 = ee.Image(assetR1);

var argentina = ee.FeatureCollection(pathPais);

var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}

// ============================================================
// SECTION 4 — OVERLAP BETWEEN REGIONS 1 AND 2
// ============================================================
// Mask of the overlap polygon (1 inside, 0 outside)
var mascaraParche = ee.Image.constant(1).clip(geomParche).mask();

// Inside the polygon, glacier of region 1 is pasted on the national map
var bandasCorregidas = bandNames.map(function(bn) {
  var integrado = imgIntegrado.select(bn);
  var r1 = imgR1.select(bn);
  var pegarGlaciar = mascaraParche.eq(1).and(r1.eq(GLACIAR));
  return integrado.where(pegarGlaciar, GLACIAR).rename(bn);
});
var imgCorregida = ee.Image(bandasCorregidas);

// ============================================================
// SECTION 5 — REGION 5: 2025 TAKES THE MAP OF 2024
// ============================================================
var geomR5 = ee.FeatureCollection(pathRegiones)
  .filterMetadata('Region', 'equals', 5).geometry();
var mascaraR5 = ee.Image.constant(1).clip(geomR5).mask();

var banda2024 = imgCorregida.select('classification_2024');

var bandasR5 = bandNames.map(function(bn) {
  if (bn === 'classification_2025') {
    var banda2025 = imgCorregida.select(bn);
    // Inside region 5: 2024; outside: 2025 unchanged
    return banda2025.where(mascaraR5.eq(1), banda2024).rename(bn);
  }
  return imgCorregida.select(bn);
});
imgCorregida = ee.Image(bandasR5);

// ============================================================
// SECTION 6 — EXPORT
// ============================================================
if (EXPORTAR) {

  var nombreAsset = 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_OUT;

  var imgExport = imgCorregida.toInt8()
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'INTEGRACION-NACIONAL-CORREGIDO')
    .set('paso', 'INTEGRADO-CORREGIDO')
    .set('correccion_1', 'R1/R2 overlap: glacier of R1 pasted inside the polygon')
    .set('correccion_2', 'R5: band 2025 replaced by 2024')
    .set('description', 'National map with R1/R2 overlap and R5 2025 corrected');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it consistent
    // with the next step).
    assetId: pathIntegrated + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): export region = your study area.
    region: argentina.geometry().bounds()
  });

}
