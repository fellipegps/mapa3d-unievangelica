import * as THREE from 'three';

const origin = [-48.944138, -16.294593];
const latitudeMeters = 111319.49;
const longitudeMeters = latitudeMeters * Math.cos(THREE.MathUtils.degToRad(origin[1]));

// Padrão de pavimentos: blocos com `levels` nos dados usam a mesma altura de piso a piso e uma platibanda no topo.
export const FLOOR_HEIGHT = 3.5;
export const PARAPET_HEIGHT = .85;

// Cores das fotos dos blocos: fachada bege-acinzentada, pilastras verticais e arremate da platibanda em
// marrom-arroxeado, letra do bloco em branco no topo. O Ginásio (amarelo) e o CT mantêm cores próprias.
const blockColors = {wall: '#d6ceb6', roof: '#c9c4b5', accent: '#6e5250', base: '#c4bba2', letters: true};
const profiles = {
  biblioteca: {...blockColors, windows: 'ribbon'},
  'bloco-b1': {...blockColors, windows: 'framed'},
  'bloco-b2': {...blockColors, windows: 'framed'},
  'b1-b2-ligacao': {...blockColors, windows: 'framed'},
  'b1-b2-patio-1': {...blockColors, roof: '#a9aca6', windows: 'framed'},
  'b1-b2-patio-2': {...blockColors, roof: '#b4b6ae', windows: 'framed'},
  'bloco-a': {...blockColors, levels: 4, windows: 'vertical'},
  'bloco-c': {...blockColors, levels: 4, windows: 'framed'},
  ginasio: {levels: 1, wall: '#cbb561', roof: '#aab3b2', accent: '#667681', windows: 'hall'},
  tecnologico: {wall: '#2443a8', roof: '#eceee9', accent: '#d8cfa8', windows: 'hall'},
};
const contextProfile = {wall: '#bfc0ae', roof: '#a4ab9c', accent: '#8d9c90'};
const campusProfile = {...blockColors, windows: 'framed'};

export function campusPosition([lng, lat], elevation = 0) {
  return new THREE.Vector3((lng - origin[0]) * longitudeMeters, elevation, (origin[1] - lat) * latitudeMeters);
}

function material(color, properties = {}) {
  return new THREE.MeshStandardMaterial({color, roughness: .84, ...properties});
}

function shapeOf(points) {
  return new THREE.Shape(points.map(({x, z}) => new THREE.Vector2(x, -z)));
}

function polygonMesh(points, surface, y, depth = 0, walls = surface) {
  const shape = shapeOf(points);
  const geometry = depth
    ? new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false})
    : new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, depth ? [surface, walls] : surface);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.castShadow = depth > 0;
  return mesh;
}

function addGymRoof(group, points, base, top, roofMaterial, wallMaterial) {
  const longest = points.reduce((index, point, i) => point.distanceToSquared(points[(i + 1) % 4]) >
    points[index].distanceToSquared(points[(index + 1) % 4]) ? i : index, 0);
  const [a, b, c, d] = points.map((_, i) => points[(longest + i) % 4].clone().setY(base));
  const first = a.clone().lerp(d, .5).setY(top);
  const second = b.clone().lerp(c, .5).setY(top);
  const face = (corners, expectedNormal, surface) => {
    const positions = [];
    for (let i = 1; i < corners.length - 1; i++) {
      const [p0, p1, p2] = [corners[0], corners[i], corners[i + 1]];
      const normal = p1.clone().sub(p0).cross(p2.clone().sub(p0));
      const triangle = normal.dot(expectedNormal) > 0 ? [p0, p1, p2] : [p0, p2, p1];
      positions.push(...triangle.flatMap(({x, y, z}) => [x, y, z]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const up = new THREE.Vector3(0, 1, 0);
  face([a, b, second, first], up, roofMaterial);
  face([first, second, c, d], up, roofMaterial);
  face([a, first, d], first.clone().sub(second), wallMaterial);
  face([b, c, second], second.clone().sub(first), wallMaterial);
}

function signTexture(lines, aspect = 1024 / 168) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(168 * aspect);
  canvas.height = 168;
  const context = canvas.getContext('2d');
  context.fillStyle = '#2a3fb3';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 54px Arial, sans-serif';
  lines.forEach((line, index) => context.fillText(line, canvas.width / 2,
    canvas.height / 2 + (index - (lines.length - 1) / 2) * 64, canvas.width - 30));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Galpão de duas naves lado a lado (Parque Científico e Tecnológico): telhados de duas águas com cumeeiras paralelas
// ao lado maior (perfil em M na fachada), chapa metálica azul ondulada, faixa bege de alvenaria embaixo,
// letreiro azul com moldura vermelha na fachada principal (o lado menor voltado para `access`).
function addTwinHall(group, points, {eave, ridge, access, roofMaterial, wallMaterial}) {
  const longest = points.reduce((index, point, i) => point.distanceToSquared(points[(i + 1) % 4]) >
    points[index].distanceToSquared(points[(index + 1) % 4]) ? i : index, 0);
  const [a, b, c, d] = points.map((_, i) => points[(longest + i) % 4]);
  const m = a.clone().lerp(d, .5);
  const n = b.clone().lerp(c, .5);
  for (const nave of [[a, b, n, m], [m, n, c, d]]) addGymRoof(group, nave, eave, ridge, roofMaterial, wallMaterial);

  const details = boxBatches(group);
  const beige = material('#d8cfa8');
  const rib = material('#1b3590');
  const trim = material('#e9eae4');
  const red = material('#d8432f');
  const edges = edgesOf(points);
  const place = (edge, along, y, out, w, h, depth, surface) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, depth, x, y, z, edge.yaw);
  };
  for (const edge of edges) {
    const {length} = edge;
    place(edge, length / 2, 1.3, .015, length + .03, 2.6, .03, beige);
    place(edge, length / 2, eave - .1, .08, length + .16, .22, .18, trim);
    for (let along = .45; along < length; along += .9) place(edge, along, (2.6 + eave) / 2, .04, .1, eave - 2.6, .1, rib);
  }
  const shortEdges = edges.filter(({length}) => length < edges.reduce((max, edge) => Math.max(max, edge.length), 0) * .9);
  const front = access && shortEdges.length
    ? shortEdges.reduce((best, edge) => atEdge(edge, edge.length / 2).distanceToSquared(access) <
      atEdge(best, best.length / 2).distanceToSquared(access) ? edge : best)
    : null;
  if (front) {
    const middle = front.length / 2;
    const signWidth = Math.min(15, front.length * .4);
    place(front, middle, 5.05, .18, signWidth + .9, 2.9, .22, red);
    place(front, middle, 3.1, .12, signWidth - 1, 1.1, .18, material('#2443a8'));
    const map = signTexture(['Parque Científico e Tecnológico', 'UniEVANGÉLICA']);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, 2.15),
      map ? new THREE.MeshStandardMaterial({map, roughness: .6}) : material('#2a3fb3'));
    const {x, z} = atEdge(front, middle, .31);
    sign.position.set(x, 5.05, z);
    sign.rotation.y = front.yaw;
    group.add(sign);
  }
  details.flush();
  return front && {position: atEdge(front, front.length / 2 - 2.2, .7), outward: front.outward};
}

function letterTexture(letter, background = '#8a5546') {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128 * Math.max(1, letter.length * .75);
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.fillStyle = '#f4f1ea';
  if (!background) {
    context.shadowColor = 'rgba(60, 45, 40, .45)';
    context.shadowBlur = 6;
  }
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 118px Arial, sans-serif';
  context.fillText(letter, canvas.width / 2, 84);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Letra do bloco em branco no alto das duas fachadas menores (cabeceiras), como o "J" e o "D" das fotos.
function addBlockLetters(group, edges, letter, top) {
  const map = letterTexture(letter, null);
  if (!map) return;
  const surface = new THREE.MeshStandardMaterial({map, transparent: true, roughness: .7});
  const ends = [...edges].sort((a, b) => a.length - b.length).slice(0, 2);
  const width = 1.3 * Math.max(1, letter.length * .75);
  for (const edge of ends) {
    if (edge.length < 8) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.6), surface);
    const at = atEdge(edge, edge.length / 2, .6);
    mesh.position.set(at.x, top + .1, at.z);
    mesh.rotation.y = edge.yaw;
    group.add(mesh);
  }
}

// Faixa comprida de cor com um título em branco (como a faixa azul da Biblioteca Central). O título fica centrado em
// `textAt`, a fração do comprimento da faixa onde está a porta.
function bandTexture(title, aspect, textAt = .5, color = '#2638a8') {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.min(8192, Math.round(96 * aspect));
  const context = canvas.getContext('2d');
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 60px Arial, sans-serif';
  context.fillText(title, canvas.width * textAt, 52);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const BAND_BAY = 8.4;

// A porta da Biblioteca fica centrada no vão entre duas pilastras mais próximo do acesso (como na foto).
function libraryDoorAlong(edge, access, shift = 0) {
  const wanted = access ? access.clone().sub(edge.start).dot(edge.along) : edge.length / 2;
  const spacing = edge.length / Math.max(1, Math.round(edge.length / BAND_BAY));
  const bay = THREE.MathUtils.clamp(Math.floor(wanted / spacing) + shift, 0, Math.round(edge.length / spacing) - 1);
  return (bay + .5) * spacing;
}

// Frente da Biblioteca Central (térreo do B1): faixa azul com o nome ao longo de toda a fachada, porta de vidro
// sob o nome.
function addLibraryFront(group, edges, {facing, title, doorShift}, access) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return null;
  const door = libraryDoorAlong(edge, access, doorShift);
  const details = boxBatches(group);
  const place = (along, y, out, w, h, depth, surface) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, depth, x, y, z, edge.yaw);
  };
  const frames = material('#3d4442');
  const glass = material('#3f5553', {roughness: .15, metalness: .3});
  // Porta de vidro com caixilhos.
  place(door, 1.45, .3, 5.2, 2.9, .2, glass);
  for (const d of [-2.6, -1.3, 0, 1.3, 2.6]) place(door + d, 1.45, .42, .1, 2.9, .1, frames);
  place(door, 2.92, .42, 5.3, .1, .12, frames);
  // Faixa azul contínua com o nome centrado sobre a porta.
  const length = edge.length + .2;
  const map = bandTexture(title, length / .95, (door + .1) / length);
  const band = new THREE.Mesh(new THREE.BoxGeometry(length, .95, .3), [
    ...Array(4).fill(material('#2638a8')),
    map ? new THREE.MeshStandardMaterial({map, roughness: .6}) : material('#2638a8'),
    material('#2638a8'),
  ]);
  const bandAt = atEdge(edge, edge.length / 2, .72);
  band.position.set(bandAt.x, 3.55, bandAt.z);
  band.rotation.y = edge.yaw;
  band.castShadow = true;
  group.add(band);
  details.flush();
  return {position: atEdge(edge, door, .9), outward: edge.outward};
}

// Faixa colorida contínua numa fachada (a faixa rosa entre andares do B1).
function addStripe(group, edges, {facing, y, color, height = .9}) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(edge.length + .2, height, .5), material(color));
  const at = atEdge(edge, edge.length / 2, .3);
  stripe.position.set(at.x, y, at.z);
  stripe.rotation.y = edge.yaw;
  stripe.castShadow = true;
  group.add(stripe);
}

// Frente do Bloco D: na fachada leste, entre os dois vértices, ficam lado a lado um pilar marrom alto com a letra do
// bloco, a entrada do primeiro letreiro, a torre de vidro espelhado, a entrada do segundo letreiro e outro pilar igual.
// A face é a mais externa voltada para `facing`; a sequência começa na ponta `from`.
const facings = {south: new THREE.Vector3(0, 0, 1), north: new THREE.Vector3(0, 0, -1),
  east: new THREE.Vector3(1, 0, 0), west: new THREE.Vector3(-1, 0, 0)};
// A face mais externa voltada para `facing` (num recorte em L há mais de uma face com a mesma orientação).
function outermostEdge(edges, facing) {
  const reach = (edge) => atEdge(edge, edge.length / 2).dot(facings[facing]);
  return edges.filter((candidate) => candidate.outward.dot(facings[facing]) > .8)
    .reduce((best, candidate) => !best || reach(candidate) > reach(best) ? candidate : best, null);
}

function addFrontEntrances(group, edges, {facing, from, entrances, label}) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return null;
  const fromStart = edge.start.dot(facings[from]) >= atEdge(edge, edge.length).dot(facings[from]);
  const along = (distance) => fromStart ? distance : edge.length - distance;
  const details = boxBatches(group);
  const brick = material('#8a5546');
  const glass = material('#8fb0bb', {roughness: .1, metalness: .35});
  const darkGlass = material('#3e5359', {roughness: .2, metalness: .3});
  const mullion = material('#5d6a6c', {roughness: .5});
  const doorway = material('#2b3436', {roughness: .4});
  const red = material('#cf3a2c');
  const place = (distance, y, out, w, h, depth, surface) => {
    const {x, z} = atEdge(edge, along(distance), out);
    details.add(surface, w, h, depth, x, y, z, edge.yaw);
  };
  const plane = (distance, y, out, w, h, map, fallback) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      map ? new THREE.MeshStandardMaterial({map, roughness: .6}) : fallback);
    const at = atEdge(edge, along(distance), out);
    mesh.position.set(at.x, y, at.z);
    mesh.rotation.y = edge.yaw;
    group.add(mesh);
  };
  const pillarWidth = 1.6;
  const pillarTop = 13.4;
  const tower = Math.min(3.2, edge.length * .22);
  const width = (edge.length - 2 * pillarWidth - tower - 1.2) / 2;
  // Pilares iguais nos dois vértices da fachada, no mesmo alinhamento, com a letra do bloco no topo.
  for (const distance of [pillarWidth / 2, edge.length - pillarWidth / 2]) {
    place(distance, pillarTop / 2, .6, pillarWidth, pillarTop, 1.2, brick);
    if (label) plane(distance, pillarTop - 1.3, 1.21, 1.15, 1.45, letterTexture(label), brick);
  }
  // Entradas lado a lado: vão escuro da porta, letreiro azul de moldura vermelha e pano de vidro escuro acima.
  const doors = [pillarWidth + .3 + width / 2, edge.length - pillarWidth - .3 - width / 2];
  doors.forEach((middle, index) => {
    place(middle, 1.6, .4, width, 3.2, .24, doorway);
    place(middle, 6.85, .45, width, 4.7, .2, darkGlass);
    for (let d = -width / 2; d <= width / 2 + .01; d += width / 3) place(middle + d, 6.85, .58, .08, 4.7, .08, mullion);
    place(middle, 4.05, .7, width + .2, 1.5, .25, red);
    plane(middle, 4.05, .84, width - .15, 1.2, signTexture(entrances[index], (width - .15) / 1.2), material('#2a3fb3'));
  });
  // Torre de vidro espelhado entre as duas entradas, com pilares marrons nas laterais.
  const towerMiddle = edge.length / 2;
  const towerTop = 11.2;
  const jut = 1.1;
  place(towerMiddle, towerTop / 2, jut / 2, tower, towerTop, jut + .1, glass);
  for (let d = -tower / 2; d <= tower / 2 + .01; d += tower / 3) place(towerMiddle + d, towerTop / 2, jut + .02, .09, towerTop, .09, mullion);
  for (let y = 1.4; y < towerTop; y += 1.4) place(towerMiddle, y, jut + .02, tower, .07, .09, mullion);
  for (const side of [-1, 1]) place(towerMiddle + side * (tower / 2 + .1), towerTop / 2, jut / 2 + .1, .3, towerTop, jut + .3, brick);
  place(towerMiddle, towerTop + .1, jut / 2, tower + .5, .2, jut + .3, brick);
  details.flush();
  return {position: atEdge(edge, along(doors[1]), .9), outward: edge.outward};
}

// Letreiro de faixa comprida (como o da Praça de alimentação): painéis brancos iguais nas duas pontas com a marca
// da mantenedora ("Associação Educativa EVANGÉLICA", sem símbolo), faixa azul com corte diagonal e o título em branco.
const BANNER_RATIO = 7;
function bannerTexture(title) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2100;
  canvas.height = 300;
  const {width, height} = canvas;
  const context = canvas.getContext('2d');
  const blue = '#2f3b9f';
  const panel = 500;
  const slant = 70;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = blue;
  context.beginPath();
  context.moveTo(panel, 0);
  context.lineTo(width - panel, 0);
  context.lineTo(width - panel - slant, height);
  context.lineTo(panel + slant, height);
  context.closePath();
  context.fill();
  const logo = (left) => {
    const middle = left ? width - panel / 2 - slant / 4 : panel / 2 + slant / 4;
    const room = panel - 70;
    context.fillStyle = blue;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '600 36px Arial, sans-serif';
    context.fillText('ASSOCIAÇÃO EDUCATIVA', middle, 116, room);
    context.font = 'bold 74px Arial, sans-serif';
    context.fillText('EVANGÉLICA', middle, 180, room);
  };
  logo(0);
  logo(width - panel);
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 128px Arial, sans-serif';
  context.fillText(title, width / 2, 156, width - 2 * panel - 2 * slant - 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// O letreiro fica à frente das pilastras e passa um pouco acima da platibanda, como na foto.
function addBanner(group, edge, {title, top, along = edge.length / 2}) {
  const width = Math.min(15, edge.length * .6);
  const height = width / BANNER_RATIO;
  const map = bannerTexture(title);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(width, height, .12), [
    ...Array(4).fill(material('#e9eae4')),
    map ? new THREE.MeshStandardMaterial({map, roughness: .55}) : material('#2f3b9f'),
    material('#e9eae4'),
  ]);
  const {x, z} = atEdge(edge, along, .66);
  banner.position.set(x, top - height / 2, z);
  banner.rotation.y = edge.yaw;
  banner.castShadow = true;
  group.add(banner);
}

function boxBatches(group) {
  const batches = new Map();
  const transform = new THREE.Object3D();
  return {
    add(surface, width, height, depth, x, y, z, yaw = 0, pitch = 0) {
      const matrices = batches.get(surface) ?? [];
      if (!batches.has(surface)) batches.set(surface, matrices);
      transform.position.set(x, y, z);
      transform.rotation.set(pitch, yaw, 0, 'YXZ');
      transform.scale.set(width, height, depth);
      transform.updateMatrix();
      matrices.push(transform.matrix.clone());
    },
    flush() {
      const geometry = new THREE.BoxGeometry();
      for (const [surface, matrices] of batches) {
        const mesh = new THREE.InstancedMesh(geometry, surface, matrices.length);
        matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    },
  };
}

function edgesOf(points) {
  const winding = points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length];
    return area + point.x * next.z - next.x * point.z;
  }, 0);
  return points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const [start, end] = winding > 0 ? [next, point] : [point, next];
    const along = end.clone().sub(start);
    const length = along.length();
    along.divideScalar(length);
    const outward = new THREE.Vector3(-along.z, 0, along.x);
    return {start, along, outward, length, yaw: -Math.atan2(along.z, along.x)};
  });
}

function subdivisionEdgeKey(osmWayId, ring, index) {
  const endpoints = [ring[index].join(','), ring[index + 1].join(',')].sort();
  return `${osmWayId}:${endpoints.join('|')}`;
}

function sharedSubdivisionEdges(features) {
  const seen = new Set();
  const shared = new Set();
  for (const {geometry, properties} of features) {
    if (properties.geometryStatus !== 'subdivision') continue;
    const ring = geometry.coordinates[0];
    for (let index = 0; index < ring.length - 1; index++) {
      const key = subdivisionEdgeKey(properties.osmWayId, ring, index);
      if (seen.has(key)) shared.add(key);
      seen.add(key);
    }
  }
  return shared;
}

function atEdge(edge, along, outward = 0) {
  return edge.start.clone().addScaledVector(edge.along, along).addScaledVector(edge.outward, outward);
}

function accessEdge(edges, point) {
  if (!point) return null;
  let closest = null;
  for (const edge of edges) {
    if (edge.length < 6) continue;
    const offset = point.clone().sub(edge.start).dot(edge.along);
    const along = THREE.MathUtils.clamp(offset, 2.6, edge.length - 2.6);
    const distance = atEdge(edge, along).distanceToSquared(point);
    if (!closest || distance < closest.distance) closest = {edge, along, distance};
  }
  return closest;
}

function buildArchitecture(group, {points, edges, profile, height, base = 0, levels: dataLevels, access, roofDetails, band}) {
  const details = boxBatches(group);
  const frames = material('#293c39');
  const glass = material('#547878', {roughness: .25, metalness: .17});
  const darkGlass = material('#365958', {roughness: .29, metalness: .1});
  const warmGlass = material('#a38b67', {roughness: .33, metalness: .05});
  const accent = material(profile.accent);
  const coping = material(profile.wall);
  const plinth = material(profile.base ?? profile.accent);
  const metal = material('#a9b1a7');
  // Vidro espelhado azulado das faixas de janela da frente da Biblioteca (fotos da fachada sul do B1).
  const mirror = material('#93abbb', {roughness: .1, metalness: .4});
  const entrance = accessEdge(edges, access);
  const hall = profile.windows === 'hall';
  const levels = dataLevels ?? profile.levels ?? THREE.MathUtils.clamp(Math.round(height / 3.7), 1, 5);
  const floorHeight = dataLevels ? FLOOR_HEIGHT : (height - .85) / levels;
  const ground = base < 1;
  const capped = height - levels * floorHeight > .3;
  const place = (edge, along, y, out, w, h, d, surface) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, d, x, y + base, z, edge.yaw);
  };

  for (const [side, edge] of edges.entries()) {
    const {length} = edge;
    if (!hall && capped) {
      place(edge, length / 2, height + .45, .03, length, .9, .38, coping);
      // Arremate marrom no topo da platibanda e nas quinas, como nas fotos.
      if (profile.letters) place(edge, length / 2, height + .93, .03, length + .2, .14, .46, accent);
    }
    if (profile.letters) place(edge, .15, height / 2 + .2, .23, .38, height + .4, .56, accent);
    if (ground) place(edge, length / 2, .34, .05, length, .68, .32, plinth);
    else place(edge, length / 2, .1, .12, length, .2, .37, coping);
    if (length < 3.5) continue;
    if (band?.edge === edge) {
      addBandWindows(edge, band.door);
      continue;
    }

    const bayWidth = hall ? 11 : profile.windows === 'framed' ? 4.2 : 5.2;
    const bays = Math.max(1, Math.round(length / bayWidth));
    const spacing = length / bays;
    const span = spacing * (profile.windows === 'ribbon' ? .88 : profile.windows === 'vertical' ? .56 : .67);
    for (let level = 0; level < levels; level++) {
      const y = (ground ? .72 : 0) + (level + (hall ? .76 : .5)) * floorHeight;
      if (level && profile.windows !== 'vertical') {
        place(edge, length / 2, .57 + level * floorHeight, .12, length, .19, .37, coping);
      }
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay + .5) * spacing;
        if (!level && ground && entrance?.edge === edge && Math.abs(along - entrance.along) < 2.8 + span / 2) continue;
        const opening = floorHeight * (hall ? .16 : profile.windows === 'vertical' ? .69 : .53);
        const shade = (side * 3 + level * 7 + bay) % 13;
        place(edge, along, y, .10, span + .22, opening + .19, .28, frames);
        place(edge, along, y, .27, span, opening, .10, shade === 5 ? warmGlass : shade < 4 ? darkGlass : glass);
        place(edge, along, y, .34, .09, opening, .09, frames);
        place(edge, along, y - opening / 2 - .09, .24, span + .42, .14, .39, coping);
      }
    }
    for (let bay = 1; bay < bays; bay += profile.windows === 'ribbon' || profile.letters ? 2 : 3) {
      place(edge, bay * spacing, height / 2, .23, profile.windows === 'vertical' ? .72 : .38, height, .56, accent);
    }
  }

  // Fachada da frente da Biblioteca/B1: em cada vão entre pilastras marrons, uma faixa larga de vidro espelhado
  // com montantes finos, e parede bege lisa entre um andar e outro.
  function addBandWindows(edge, door) {
    const {length} = edge;
    const bays = Math.max(1, Math.round(length / BAND_BAY));
    const spacing = length / bays;
    const span = spacing - 1.15;
    const opening = floorHeight * .42;
    for (let bay = 0; bay <= bays; bay++) {
      place(edge, bay * spacing, height / 2, .23, .62, height, .56, accent);
    }
    for (let level = 0; level < levels; level++) {
      const y = (ground ? .72 : 0) + (level + .55) * floorHeight;
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay + .5) * spacing;
        if (!level && ground && door !== undefined && Math.abs(along - door) < spacing / 2) continue;
        place(edge, along, y, .1, span + .12, opening + .12, .26, frames);
        place(edge, along, y, .26, span, opening, .08, mirror);
        const panes = Math.max(3, Math.round(span / 1.6));
        for (let pane = 1; pane < panes; pane++) place(edge, along - span / 2 + pane * span / panes, y, .32, .07, opening, .07, frames);
        place(edge, along, y - opening / 2 - .08, .24, span + .2, .1, .34, coping);
      }
    }
  }

  if (entrance && ground) {
    const {edge, along} = entrance;
    place(edge, along, 1.62, .14, 4.7, 3.24, .52, frames);
    place(edge, along, 1.57, .48, 4.25, 2.98, .18, darkGlass);
    place(edge, along, 1.57, .62, .16, 2.98, .12, metal);
    place(edge, along, 3.45, 1.42, 6.4, .34, 3.1, accent);
    place(edge, along, .12, 1.75, 6.6, .24, 3.75, coping);
    for (const direction of [-1, 1]) {
      place(edge, along + direction * 2.74, 1.71, 2.72, .32, 3.17, .36, frames);
    }
  }

  if (roofDetails && !hall) {
    const center = points.reduce((total, point) => total.add(point), new THREE.Vector3()).divideScalar(points.length);
    details.add(coping, 5.4, 1.65, 4.7, center.x + 2, base + height + .82, center.z - 2);
    details.add(metal, 2.9, .62, 1.7, center.x - 3, base + height + .31, center.z + 1.7);
    details.add(frames, 2.6, .21, 1.4, center.x - 3, base + height + .70, center.z + 1.7);
  }
  details.flush();

  return entrance && ground && {position: atEdge(entrance.edge, entrance.along, .7), outward: entrance.edge.outward};
}

// Pilares sob volumes elevados (`pilotis` nos dados), a cada ~6 m ao longo do contorno.
function addPilotis(group, points, base, surface) {
  const columns = boxBatches(group);
  const center = points.reduce((total, point) => total.add(point), new THREE.Vector3()).divideScalar(points.length);
  const inset = (point) => point.clone().add(center.clone().sub(point).setY(0).setLength(.45));
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    const count = Math.max(1, Math.round(point.distanceTo(next) / 6));
    for (let step = 0; step < count; step++) {
      const {x, z} = inset(point.clone().lerp(next, step / count));
      columns.add(surface, .42, base, .42, x, base / 2, z);
    }
  });
  columns.flush();
}

function insetPolygon(points, edges, distance) {
  const lines = edges.map(({start, along, outward}) => ({origin: start.clone().addScaledVector(outward, -distance), along}));
  return points.map((point, index) => {
    const [a, b] = [lines[(index + lines.length - 1) % lines.length], lines[index]];
    const cross = a.along.x * b.along.z - a.along.z * b.along.x;
    if (Math.abs(cross) < 1e-6) return b.origin.clone();
    const t = ((b.origin.x - a.origin.x) * b.along.z - (b.origin.z - a.origin.z) * b.along.x) / cross;
    return a.origin.clone().addScaledVector(a.along, t);
  });
}

// ALETAS DESATIVADAS POR ENQUANTO. O código abaixo (addAleta e o ramo `style === 'aleta'` em createCampusModel)
// continua pronto. Para reativar, devolva estas duas features a public/data/buildings.geojson, logo após "bloco-b2":
//   {"type":"Feature","id":"aleta-oeste","properties":{"kind":"context","levels":3,"baseMeters":3.5,"pilotis":true,"style":"aleta","heightMeters":14.85,"heightStatus":"estimated","geometryStatus":"aerial","osmWayId":1193860334,"reference":"osm"},"geometry":{"type":"Polygon","coordinates":[[[-48.9441731,-16.294673],[-48.9441144,-16.2946845],[-48.944276,-16.2954556],[-48.9443347,-16.2954441],[-48.9441731,-16.294673]]]}},
//   {"type":"Feature","id":"aleta-oeste-bloco-d","properties":{"kind":"context","levels":1,"baseMeters":3.5,"pilotis":true,"style":"aleta","heightMeters":7.85,"heightStatus":"estimated","geometryStatus":"aerial","osmWayId":1193860334,"reference":"osm"},"geometry":{"type":"Polygon","coordinates":[[[-48.9441283,-16.2944594],[-48.9440696,-16.2944708],[-48.9441144,-16.2946845],[-48.9441731,-16.294673],[-48.9441283,-16.2944594]]]}},

// Aleta lateral aberta (fachada oeste de B1 a D): lajes, pilastras marrons, peitoris e brises de ripas inclinados,
// com um núcleo recuado. Segue a foto da fachada, com pilotis no térreo.
function addAleta(group, points, {base, levels, top}) {
  const wall = material('#e2d2a6');
  const pilaster = material('#8f6b5b');
  const louver = material('#c8a77d');
  const core = material('#b9ab88');
  const edges = edgesOf(points);
  const roofLevel = base + levels * FLOOR_HEIGHT;
  const body = polygonMesh(insetPolygon(points, edges, 1.7), core, base, roofLevel - base);
  group.add(body);
  for (let level = 0; level <= levels; level++) {
    group.add(polygonMesh(points, wall, base + level * FLOOR_HEIGHT - .3, .3));
  }
  const details = boxBatches(group);
  const place = (edge, along, y, out, w, h, d, surface, pitch = 0) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, d, x, y, z, edge.yaw, pitch);
  };
  for (const edge of edges) {
    const {length} = edge;
    place(edge, length / 2, roofLevel + (top - roofLevel) / 2, .05, length + .1, top - roofLevel, .25, wall);
    const bays = Math.max(1, Math.round(length / 3.4));
    const spacing = length / bays;
    for (let bay = 0; bay <= bays; bay++) {
      place(edge, bay * spacing, (base - .3 + top) / 2, .12, .46, top - base + .3, .5, pilaster);
    }
    if (length < 8) {
      place(edge, length / 2, (base + roofLevel) / 2, -.1, length - .2, roofLevel - base, .2, wall);
      continue;
    }
    for (let level = 0; level < levels; level++) {
      const ceiling = base + (level + 1) * FLOOR_HEIGHT - .3;
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay + .5) * spacing;
        place(edge, along, ceiling - .32, .38, spacing - .6, .05, .95, louver, .72);
        place(edge, along, base + level * FLOOR_HEIGHT + .6, .02, spacing - .46, 1.2, .14, wall);
      }
    }
  }
  details.flush();
  return body;
}

function addGround(scene, context) {
  const terrain = new THREE.Group();
  terrain.userData.ground = true;
  scene.add(terrain);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2100, 2100), material('#aab69d'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.15;
  ground.receiveShadow = true;
  terrain.add(ground);
  const areas = {
    campus: {color: '#c5c8ad', y: -.08},
    green: {color: '#8f9e78', y: -.03},
    court: {color: '#798f79', y: .012},
    paving: {color: '#e0d5bc', y: .015},
    parking: {color: '#9ca39a', y: .02},
  };
  const lines = {
    avenue: {color: '#747d73', width: 9, y: .04},
    road: {color: '#a1a494', width: 4, y: .07},
    walk: {color: '#e1d6bd', width: 2.5, y: .09},
    track: {color: '#ac795e', width: 5, y: .095},
    'parking-line': {color: '#dcdcc9', width: .13, y: .11},
  };
  const surfaces = new Map(Object.entries({...areas, ...lines}).map(([kind, {color}]) => [kind, material(color)]));
  const roads = boxBatches(terrain);
  for (const {geometry, properties: {kind}} of context.features) {
    if (areas[kind]) {
      terrain.add(polygonMesh(geometry.coordinates[0].map((point) => campusPosition(point)), surfaces.get(kind), areas[kind].y));
    }
    if (!lines[kind]) continue;
    const {width, y} = lines[kind];
    const points = geometry.coordinates.map((point) => campusPosition(point));
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
      roads.add(surfaces.get(kind), a.distanceTo(b) + width / 3, .025, width, (a.x + b.x) / 2, y, (a.z + b.z) / 2, yaw);
    }
  }
  roads.flush();
}

function addTrees(scene, context) {
  const trees = context.features.filter(({properties}) => properties.kind === 'tree');
  if (!trees.length) return;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .22, 1, 6), material('#645c46'), trees.length);
  const foliage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), material('#ffffff'), trees.length * 2);
  const shades = ['#5b7755', '#718863', '#7f9264'].map((color) => new THREE.Color(color));
  const dummy = new THREE.Object3D();
  trees.forEach(({geometry, properties}, i) => {
    const ring = geometry.coordinates[0].slice(0, -1);
    const center = ring.reduce((sum, coordinates) => sum.add(campusPosition(coordinates)), new THREE.Vector3()).divideScalar(ring.length);
    const height = properties.heightMeters;
    dummy.position.set(center.x, height * .25, center.z);
    dummy.scale.set(1, height * .5, 1);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
    for (const crown of [0, 1]) {
      dummy.position.set(center.x + (crown - .5) * height * .33, height * (.7 + crown * .15), center.z);
      dummy.rotation.y = i * .7;
      dummy.scale.set(height * .46, height * .46, height * .41).multiplyScalar(crown ? .74 : 1);
      dummy.updateMatrix();
      foliage.setMatrixAt(i * 2 + crown, dummy.matrix);
      foliage.setColorAt(i * 2 + crown, shades[(properties.shade + crown) % shades.length]);
    }
  });
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  scene.add(trunk, foliage);
}

export function createCampusModel({buildings, context, destinations}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9c7b6');
  scene.fog = new THREE.FogExp2('#b9c7b6', .0016);
  scene.add(new THREE.HemisphereLight('#e4f4ff', '#9c896b', 2.1));
  const sun = new THREE.DirectionalLight('#fff1da', 2.7);
  sun.position.set(-125, 180, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -370;
  sun.shadow.camera.right = 370;
  sun.shadow.camera.top = 370;
  sun.shadow.camera.bottom = -370;
  sun.shadow.camera.far = 650;
  sun.shadow.normalBias = .23;
  sun.shadow.bias = -.00028;
  scene.add(sun);

  addGround(scene, context);
  const models = new Map();
  const pickMeshes = [];
  const blockers = [];
  const destinationsById = new Map(destinations.map((destination) => [destination.id, destination]));
  const sharedEdges = sharedSubdivisionEdges(buildings.features);
  for (const {id, geometry, properties} of buildings.features) {
    const ring = geometry.coordinates[0];
    const points = ring.slice(0, -1).map((point) => campusPosition(point));
    const {heightMeters: height, kind} = properties;
    const destination = destinationsById.get(id);
    const profile = profiles[id] ?? (destination ? campusProfile : contextProfile);
    const access = destination?.entry.coordinates ? campusPosition(destination.entry.coordinates) : null;
    const approach = destination?.approachCoordinates ? campusPosition(destination.approachCoordinates) : access;
    const base = properties.baseMeters ?? (kind === 'bridge' ? 3 : .11);
    const group = new THREE.Group();
    group.name = destination?.name ?? id;
    if (properties.style === 'aleta') {
      const body = addAleta(group, points, {base, levels: properties.levels, top: height});
      if (properties.pilotis) addPilotis(group, points, base - .3, material('#d8cdb0'));
      scene.add(group);
      blockers.push(body);
      continue;
    }
    const twinHall = properties.roof === 'twin-gable';
    const wallHeight = id === 'ginasio' ? height - 6 : twinHall ? properties.eaveMeters : height;
    const roofMaterial = material(profile.roof);
    const wallMaterial = material(profile.wall);
    const body = polygonMesh(points, roofMaterial, base, wallHeight - base, wallMaterial);
    group.add(body);
    if (id === 'ginasio') addGymRoof(group, points, wallHeight, height, roofMaterial, wallMaterial);
    const hallEntrance = twinHall
      ? addTwinHall(group, points, {eave: wallHeight, ridge: height, access: approach, roofMaterial, wallMaterial})
      : null;
    if (properties.pilotis) addPilotis(group, points, base, wallMaterial);
    scene.add(group);
    blockers.push(body);
    // Volumes de apoio com `levels` (ligação e pátio entre B1 e B2) ganham fachada, mas não viram destino.
    if (!destination && !properties.levels) continue;
    const isSubdivision = properties.geometryStatus === 'subdivision';
    const edges = edgesOf(points).filter((_, index) =>
      !isSubdivision || !sharedEdges.has(subdivisionEdgeKey(properties.osmWayId, ring, index)));
    const stacked = base > 1;
    const frontEntrances = properties.frontEntrances;
    // A fachada coberta pelas entradas (Bloco D e a praça acima dele) fica sem as janelas padrão.
    const libraryFront = properties.libraryFront;
    const blankFacing = properties.blankFacade ?? frontEntrances?.facing;
    const blankEdge = blankFacing && outermostEdge(edges, blankFacing);
    const bandEdge = properties.bandWindows && outermostEdge(edges, properties.bandWindows);
    const band = bandEdge && {edge: bandEdge, door: libraryFront ? libraryDoorAlong(bandEdge, access ?? approach, libraryFront.doorShift) : undefined};
    let entrance = twinHall ? hallEntrance : buildArchitecture(group, {
      points, edges: edges.filter((edge) => edge !== blankEdge), profile, height: wallHeight - (stacked ? base : 0), base: stacked ? base : 0,
      levels: properties.levels, access: frontEntrances || libraryFront ? null : approach,
      roofDetails: Boolean(destination) && !isSubdivision && properties.levels !== 1, band,
    });
    if (frontEntrances) entrance = addFrontEntrances(group, edges, frontEntrances) ?? entrance;
    if (libraryFront) entrance = addLibraryFront(group, edges, libraryFront, access ?? approach) ?? entrance;
    if (properties.stripe) addStripe(group, edges, properties.stripe);
    if (profile.letters && /^[A-Z]\d?$/.test(destination?.shortName ?? '') && !frontEntrances) {
      addBlockLetters(group, edges, destination.shortName, wallHeight);
    }
    if (!destination) continue;
    if (properties.sign) {
      const signEdge = accessEdge(edges, approach)?.edge ?? edges[0];
      addBanner(group, signEdge, {title: properties.sign, top: height + 1.35});
    }
    // Um volume coberto por outro (a Biblioteca sob o B1) recebe o contorno rente ao próprio topo, por fora das paredes.
    const covered = properties.levels && height - (stacked ? base : 0) - properties.levels * FLOOR_HEIGHT < .3;
    const center = points.reduce((total, point) => total.add(point), new THREE.Vector3()).divideScalar(points.length);
    const outlinePoints = points.map((point) => covered
      ? point.clone().add(point.clone().sub(center).setY(0).setLength(.6)).setY(height + .08)
      : new THREE.Vector3(point.x, height + 1.18, point.z));
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(outlinePoints),
      new THREE.LineBasicMaterial({color: '#92f8ad'}),
    );
    outline.visible = false;
    group.add(outline);
    body.userData.destinationId = id;
    pickMeshes.push(body);
    models.set(id, {body, outline, entrance, height, access});
  }
  addTrees(scene, context);

  const accessRing = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.3, 32), new THREE.MeshBasicMaterial({
    color: '#ffd36f', side: THREE.DoubleSide, depthWrite: false,
  }));
  accessRing.rotation.x = -Math.PI / 2;
  accessRing.visible = false;
  scene.add(accessRing);
  scene.updateMatrixWorld(true);
  return {scene, models, pickMeshes, blockers, accessRing};
}
