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
  // Entre H e I (fotos aéreas de 2026-12-08): a ligação tem a cor dos blocos; as escadas ao lado dela, na mesma
  // altura, ficam em cinza claro para não parecerem mais um bloco, assim como a caixa de escada no topo do I.
  'h-i-ligacao': {...blockColors, windows: 'framed'},
  'h-i-escadas': {wall: '#e2e4e0', roof: '#eef0ec', accent: '#c4c7c2'},
  'i-caixa-escada': {wall: '#e2e4e0', roof: '#eef0ec', accent: '#c4c7c2'},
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
function addBlockLetters(group, edges, letter, top, placement) {
  const map = letterTexture(letter, null);
  if (!map) return;
  const surface = new THREE.MeshStandardMaterial({map, transparent: true, roughness: .7});
  const ends = [...edges].sort((a, b) => a.length - b.length).slice(0, 2);
  const width = 1.3 * Math.max(1, letter.length * .75);
  for (const edge of ends) {
    if (edge.length < 8) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.6), surface);
    const alongs = placement?.edge === edge ? placement.alongs : [edge.length / 2];
    for (const along of alongs) {
      const at = atEdge(edge, along, .6);
      const letterMesh = mesh.clone();
      letterMesh.position.set(at.x, top + .1, at.z);
      letterMesh.rotation.y = edge.yaw;
      group.add(letterMesh);
    }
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
  // Diminui a fonte quando o título não cabe na faixa (a da clínica é curta).
  context.font = 'bold 60px Arial, sans-serif';
  const size = Math.min(60, Math.floor(60 * canvas.width * .9 / context.measureText(title).width));
  context.font = `bold ${size}px Arial, sans-serif`;
  context.fillText(title, canvas.width * textAt, 50 + size * .03);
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

// Fachada do Bloco E voltada para o D (foto do usuário): parede bege com frisos finos a cada meio andar, janelas
// estreitas em pares dos dois lados, e no centro uma pele de vidro espelhado em 3 faixas altas entre 4 pilastras
// marrom-rosadas com frisos claros, que sobem acima da platibanda. Sem entrada nessa face.
function addGlassFront(group, edges, {facing}, height) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return null;
  const {length} = edge;
  const details = boxBatches(group);
  const place = (along, y, out, w, h, d, surface, pitch = 0) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, d, x, y, z, edge.yaw, pitch);
  };
  const groove = material('#b8ad92');
  const plinth = material('#c4bba2');
  const pilaster = material('#8c6f69');
  const light = material('#e6dcc8');
  const mirror = material('#8098a6', {roughness: .08, metalness: .45});
  const mullion = material('#353b3c');
  const dark = material('#2e3637', {roughness: .3});
  const sill = material('#e1d8c4');
  const levels = Math.max(1, Math.round((height - .85) / FLOOR_HEIGHT));

  // Pele de vidro central: pilastras largas nas pontas, mais estreitas no meio.
  // Vãos de vidro: 2 painéis nos laterais e 4 no do meio.
  const widths = [2, 1.8, 1.3, 3.4, 1.3, 1.8, 2];
  const panelsIn = {1: 2, 3: 4, 5: 2};
  const total = widths.reduce((a, b) => a + b, 0);
  const glassStart = (length - total) / 2;
  let cursor = glassStart;
  widths.forEach((width, index) => {
    const center = cursor + width / 2;
    cursor += width;
    if (index % 2 === 0) {
      // Sobem do chão até um pouco acima da platibanda, como na foto.
      const top = height + 2.1;
      place(center, top / 2, .45, width, top, .9, pilaster);
      for (let y = 1.75; y < top - .3; y += 1.75) place(center, y, .91, width + .02, .07, .04, light);
    } else {
      // O vidro acompanha as pilastras até acima do topo do bloco.
      const glassTop = height + 1.9;
      place(center, glassTop / 2 + .1, .12, width, glassTop - .2, .1, mirror);
      const panels = panelsIn[index];
      for (let panel = 1; panel < panels; panel++) {
        place(center - width / 2 + panel * width / panels, glassTop / 2 + .1, .19, .06, glassTop - .2, .06, mullion);
      }
      for (let y = .9; y < glassTop - .1; y += 1.15) place(center, y, .19, width, .05, .06, mullion);
      place(center, glassTop, .19, width, .08, .08, mullion);
    }
  });

  // Platibanda dessa face (o resto do bloco a recebe em buildArchitecture),
  // fora da pele de vidro, que passa por cima dela.
  const parapet = material('#d6ceb6');
  place(glassStart / 2, height + .45, .03, glassStart, .9, .38, parapet);
  place(length - glassStart / 2, height + .45, .03, glassStart, .9, .38, parapet);
  // Arremate marrom no topo da platibanda, o mesmo padrão dos outros blocos.
  const cap = material('#6e5250');
  place(glassStart / 2 - .05, height + .93, .03, glassStart + .1, .14, .46, cap);
  place(length - glassStart / 2 + .05, height + .93, .03, glassStart + .1, .14, .46, cap);
  // Frisos horizontais finos e embasamento, fora da pele de vidro.
  for (const [from, to] of [[0, glassStart], [glassStart + total, length]]) {
    const span = to - from;
    if (span < .5) continue;
    const mid = (from + to) / 2;
    place(mid, .3, .04, span, .6, .1, plinth);
    for (let y = 1.75; y < height - .4; y += 1.75) place(mid, y, .03, span, .06, .07, groove);
  }

  // Janelas estreitas em pares: grupo externo (alta no último andar) e grupo interno (altas nos andares de cima).
  const side = glassStart;
  const groups = [
    {at: side * .38, tall: (level) => level === levels - 1},
    {at: side * .78, tall: (level) => level > 0},
  ];
  for (const mirrorSide of [false, true]) {
    for (const {at, tall} of groups) {
      const center = mirrorSide ? length - at : at;
      for (let level = 0; level < levels; level++) {
        const h = tall(level) ? 2.5 : 1.5;
        const y = level * FLOOR_HEIGHT + (tall(level) ? 1.85 : 2.05);
        for (const offset of [-.72, .72]) {
          place(center + offset, y, .03, .85, h, .1, dark);
          place(center + offset, y - h / 2 - .05, .07, 1, .08, .14, sill);
          place(center + offset, y, .08, .04, h, .03, mullion);
        }
      }
    }
  }
  details.flush();
  return edge;
}

// Letreiro azul do topo do Bloco H: "UniEVANGÉLICA | EAD" em branco, com o "EAD" separado por um traço vertical.
function eadSignTexture(title, subtitle, caption, aspect) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  // Altura limitada para a largura caber em 4096 px sem esticar o texto.
  canvas.height = Math.min(256, Math.floor(4096 / aspect));
  canvas.width = Math.round(canvas.height * aspect);
  const context = canvas.getContext('2d');
  // Chapa azul ondulada: fundo azul com nervuras verticais finas, como na foto.
  // Mesmo azul do letreiro do Bloco D.
  context.fillStyle = '#2a3fb3';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const rib = Math.max(6, canvas.height / 26);
  for (let x = 0; x < canvas.width; x += rib) {
    context.fillStyle = 'rgba(10, 20, 80, .12)';
    context.fillRect(x, 0, rib * .28, canvas.height);
    context.fillStyle = 'rgba(255, 255, 255, .03)';
    context.fillRect(x + rib * .5, 0, rib * .18, canvas.height);
  }
  context.fillStyle = '#ffffff';
  context.textBaseline = 'alphabetic';
  const titleFont = (size) => `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const eadFont = (size) => `900 ${Math.round(size * .62)}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const captionFont = (size) => `600 ${Math.round(size * .2)}px Arial, sans-serif`;
  // Pouco respiro: o texto ocupa quase toda a altura da chapa.
  let size = canvas.height * .82;
  const measure = () => {
    context.font = titleFont(size);
    const a = context.measureText(title).width;
    context.font = eadFont(size);
    const b = context.measureText(subtitle).width;
    context.font = captionFont(size);
    const c = caption ? context.measureText(caption).width : 0;
    return {title: a, right: Math.max(b, c), total: a + size * .5 + Math.max(b, c)};
  };
  while (measure().total > canvas.width * .84 && size > 12) size -= 2;
  const widths = measure();
  // O texto fica um pouco à direita do centro, como no letreiro real.
  let x = canvas.width * .54 - widths.total / 2;
  const base = canvas.height * .8;
  context.font = titleFont(size);
  context.fillText(title, x, base);
  x += widths.title + size * .22;
  // Barra vertical fina entre o nome e o EAD.
  context.fillRect(x, base - size * .78, Math.max(3, size * .03), size * .86);
  x += size * .26;
  context.font = eadFont(size);
  const eadBase = caption ? base - size * .26 : base;
  context.fillText(subtitle, x, eadBase);
  if (caption) {
    context.font = captionFont(size);
    context.fillText(caption, x + size * .02, base + size * .02);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Fachada de entrada do Bloco H (fotos de 2026-12-08): parede creme clara, 5 pilastras grafite do chão ao letreiro
// formando 4 vãos, faixas grafite entre os andares, janelas escuras quase quadradas nos andares de cima, térreo liso
// com a porta no centro e, no topo, o letreiro azul de filete vermelho "UniEVANGÉLICA | EAD" com "Educação a Distância"
// embaixo do EAD (foto de 2026-12-11). Acima do letreiro, uma fileira de refletores em hastes curvadas para a frente.
function addSignFront(group, edges, {facing, title, subtitle, caption, windows: perBay = [1, 2, 1, 1]}, height) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return null;
  const {length} = edge;
  const details = boxBatches(group);
  const place = (along, y, out, w, h, d, surface, pitch = 0) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, d, x, y, z, edge.yaw, pitch);
  };
  // Mesma cor de parede dos outros blocos.
  const cream = material(blockColors.wall);
  const blinds = material('#6d5c4b', {roughness: .7});
  const steel = material('#5d6266', {roughness: .5, metalness: .4});
  const concrete = material('#b9b4a8');
  const doorBlue = material('#2f4fc0');
  // Pilastras e faixas no mesmo marrom padrão dos blocos.
  const graphite = material(blockColors.accent);
  const glass = material('#2d373c', {roughness: .2, metalness: .35});
  const frame = material('#3a3f42');
  const red = material('#d8394a');

  // O letreiro fica justo com o topo do prédio: o filete vermelho de cima termina na altura do arremate marrom da
  // platibanda (0,9 m de platibanda + 0,1 m de arremate acima da parede).
  const trim = .3;
  const signTop = height + 1 - trim;
  const signBottom = signTop - 2.2;
  const levels = Math.max(1, Math.round((height - .85) / FLOOR_HEIGHT));
  // Pele creme da face, do chão até o letreiro.
  place(length / 2, signBottom / 2, .03, length, signBottom, .1, cream);

  // Porta no centro do bloco, com moldura grafite; a pilastra do meio começa logo acima dela.
  const door = length / 2;
  const doorTop = 2.6;
  place(door, doorTop / 2, .12, 2.4, doorTop, .14, frame);
  place(door, (doorTop - .1) / 2, .2, 2, doorTop - .1, .06, glass);
  place(door, (doorTop - .1) / 2, .25, .07, doorTop - .1, .05, frame);
  // Faixa azul na altura do puxador e bancos de concreto dos dois lados da entrada.
  place(door, 1.1, .25, 2, .12, .04, doorBlue);
  for (const side of [-1, 1]) {
    const along = door + side * 4.2;
    place(along, .42, 1.6, 1.9, .1, .5, concrete);
    for (const leg of [-.7, .7]) place(along + leg, .19, 1.6, .18, .38, .42, concrete);
  }

  // Pilastras grafite: 5, igualmente espaçadas, do chão até o letreiro.
  const spacing = length / 4;
  for (let i = 0; i <= 4; i++) {
    const along = Math.min(length - .3, Math.max(.3, i * spacing));
    const bottom = i === 2 ? doorTop : 0;
    place(along, (bottom + signBottom) / 2, .25, .6, signBottom - bottom, .5, graphite);
  }
  // Faixas grafite entre os andares.
  for (let level = 1; level < levels; level++) place(length / 2, level * FLOOR_HEIGHT, .12, length, .35, .22, graphite);

  // Janelas escuras quase quadradas nos andares de cima, em cada vão (térreo liso).
  perBay.forEach((count, bay) => {
    const from = bay * spacing + .3;
    const to = (bay + 1) * spacing - .3;
    const span = to - from;
    const w = count === 1 ? Math.min(2.1, span * .42) : Math.min(1.5, span * .3);
    for (let level = 1; level < levels; level++) {
      const y = level * FLOOR_HEIGHT + 1.85;
      if (y + 1 > signBottom) continue;
      for (let k = 0; k < count; k++) {
        const along = from + span * (k + 1) / (count + 1);
        place(along, y, .08, w + .14, 1.95, .1, frame);
        // No último andar as janelas têm persianas marrons fechadas; no do meio, vidro escuro.
        place(along, y, .12, w, 1.8, .06, level === levels - 1 ? blinds : glass);
        for (const dx of [-w / 4, 0, w / 4]) place(along + dx, y, .16, .035, 1.8, .03, frame);
        place(along, y - 1, .12, w + .2, .07, .18, cream);
      }
    }
  });

  // Letreiro azul com filete vermelho em volta, da largura da fachada.
  const signHeight = signTop - signBottom;
  const width = length + .2;
  const map = eadSignTexture(title, subtitle, caption, width / signHeight);
  const blue = new THREE.MeshStandardMaterial({color: '#2a3fb3', roughness: .6});
  const face = map ? new THREE.MeshStandardMaterial({map, roughness: .55, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .35}) : blue;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(width, signHeight, .3), [blue, blue, blue, blue, face, blue]);
  const at = atEdge(edge, length / 2, .45);
  sign.position.set(at.x, (signBottom + signTop) / 2, at.z);
  sign.rotation.y = edge.yaw;
  sign.castShadow = true;
  group.add(sign);
  place(length / 2, signTop + trim / 2, .45, width + trim * 2, trim, .4, red);
  // O filete vermelho fica no topo e nas laterais; embaixo o letreiro encosta na faixa grafite.
  place(length / 2, signBottom - .1, .2, length, .2, .3, graphite);
  place(-.1 - trim / 2, (signBottom + signTop) / 2, .45, trim, signHeight, .4, red);
  place(length + .1 + trim / 2, (signBottom + signTop) / 2, .45, trim, signHeight, .4, red);

  // Refletores: hastes finas presas atrás do letreiro, subindo e curvando para a frente, com a luminária na ponta.
  const lamps = Math.max(4, Math.round(length / 2));
  const pole = 2.3;
  const lean = .55;
  for (let k = 0; k < lamps; k++) {
    const along = (k + .5) * length / lamps;
    const rise = pole * Math.cos(lean);
    const reach = pole * Math.sin(lean);
    place(along, signTop + .1 + rise / 2, .25 + reach / 2, .06, pole, .06, steel, lean);
    place(along, signTop + .1 + rise + .05, .25 + reach + .12, .22, .12, .34, steel, 1.1);
  }
  details.flush();
  return {edge, entrance: {position: atEdge(edge, door, .9), outward: edge.outward}};
}

// Lateral do Bloco C junto à Clínica (fotos de 2026-12-08): parede creme lisa entre duas pilastras marrons largas só
// nas pontas, platibanda marrom alta no topo com uma fita contínua de vidro espelhado logo abaixo, uma coluna central de
// janelas fechadas pequenas (uma por lance da escada) e, no térreo, uma porta sob uma marquise fina de concreto.
function addStairFront(group, edges, {facing}, height) {
  const edge = outermostEdge(edges, facing);
  if (!edge) return null;
  const {length} = edge;
  const index = edges.indexOf(edge);
  const previous = edges[(index - 1 + edges.length) % edges.length];
  const next = edges[(index + 1) % edges.length];
  const details = boxBatches(group);
  const place = (target, along, y, out, w, h, d, surface, pitch = 0) => {
    const {x, z} = atEdge(target, along, out);
    details.add(surface, w, h, d, x, y, z, target.yaw, pitch);
  };
  const brown = material('#6e5250');
  const cream = material('#e4dcc8');
  const mirror = material('#8fa9bc', {roughness: .08, metalness: .45});
  const frame = material('#2b3132');
  const dark = material('#2a3436', {roughness: .25, metalness: .3});
  const slab = material('#ebe5d6');
  const plinth = material('#c4bba2');

  const bandBottom = height - 1.5;
  const bandTop = height + 1;
  const ribbonBottom = bandBottom - 1.4;
  const pier = 1.8;

  // Pilastras largas nas duas pontas, dobrando a quina para as faces compridas.
  for (const along of [pier / 2, length - pier / 2]) place(edge, along, bandTop / 2, .28, pier, bandTop, .56, brown);
  const wrap = .8;
  if (previous.length > pier * 2) place(previous, previous.length - wrap / 2, bandTop / 2, .28, wrap, bandTop, .56, brown);
  if (next.length > pier * 2) place(next, wrap / 2, bandTop / 2, .28, wrap, bandTop, .56, brown);

  // Platibanda marrom alta e, embaixo dela, a fita de vidro espelhado de ponta a ponta.
  const inner = length - pier * 2;
  place(edge, length / 2, (bandBottom + bandTop) / 2, .2, inner, bandTop - bandBottom, .4, brown);
  place(edge, length / 2, (ribbonBottom + bandBottom) / 2, .08, inner, bandBottom - ribbonBottom, .1, mirror);
  const panes = Math.max(4, Math.round(inner / 1.25));
  for (let pane = 1; pane < panes; pane++) {
    place(edge, pier + pane * inner / panes, (ribbonBottom + bandBottom) / 2, .15, .06, bandBottom - ribbonBottom, .06, frame);
  }
  place(edge, length / 2, (ribbonBottom + bandBottom) / 2, .15, inner, .05, .06, frame);
  place(edge, length / 2, ribbonBottom - .04, .12, inner, .08, .14, frame);
  place(edge, length / 2, .3, .04, inner, .6, .1, plinth);

  // Coluna de janelas no centro da face, uma por lance da escada: fechadas, no mesmo vidro espelhado em grade da fita
  // do topo.
  const column = length / 2;
  const w = 1.5;
  const h = 1.35;
  for (const y of [4.3, 7.15, 10]) {
    if (y + h / 2 > ribbonBottom - .4) continue;
    place(edge, column, y, .04, w + .12, h + .12, .1, frame);
    place(edge, column, y, .08, w, h, .1, mirror);
    place(edge, column, y, .15, .06, h, .06, frame);
    place(edge, column, y, .15, w, .05, .06, frame);
    place(edge, column, y - h / 2 - .06, .1, w + .25, .07, .2, slab);
  }

  // Porta estreita no térreo, no mesmo eixo das janelas, com a marquise fina centrada sobre ela.
  const door = column;
  place(edge, door, 1.1, .05, 1.1, 2.2, .1, frame);
  place(edge, door, 1.05, .09, .9, 2.05, .05, dark);
  const canopy = 4.2;
  place(edge, door, 2.75, .7, canopy, .16, 1.4, slab);
  place(edge, door, 2.83, 1.4, canopy, .32, .06, slab);
  details.flush();
  return {edge, entrance: {position: atEdge(edge, door, .9), outward: edge.outward}};
}

// Texto branco sobre fundo transparente (letreiro pequeno colado no vidro).
function glassTextTexture(text, aspect) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = Math.round(96 * aspect);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 58px Arial, sans-serif';
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 20);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// As faces da frente da Clínica Odontológica: a fachada principal voltada para `facing` e as faces da ponta em
// ângulo ("proa") que saem dela.
function clinicEdges(edges, facing) {
  const front = edges.filter((edge) => edge.outward.dot(facings[facing]) > .3);
  const main = front.reduce((best, edge) => !best || edge.length > best.length ? edge : best, null);
  return {main, front};
}

// Clínica Odontológica de Ensino (fotos do usuário): fachada bege com 3 colunas de janelas escuras em grade e painéis
// claros entre os andares; no topo, uma faixa azul larga com o nome em branco e filete vermelho em cima, que segue
// pela ponta em ângulo. A ponta é toda de vidro escuro em grade, com a entrada e um letreiro pequeno no vidro.
// Caixa ao longo de uma face com as pontas em meia-esquadria: `turns` dá o ângulo de giro (com sinal, positivo
// numa quina convexa) para a face anterior e a seguinte, e cada vértice avança/recua conforme a distância à parede.
function miteredBox(edge, {y, height, from, to, turns: [before, after]}, materials) {
  const depth = to - from;
  const geometry = new THREE.BoxGeometry(edge.length, height, depth);
  const position = geometry.attributes.position;
  const center = (from + to) / 2;
  for (let i = 0; i < position.count; i++) {
    const distance = center + position.getZ(i);
    const x = position.getX(i) < 0
      ? -edge.length / 2 - distance * Math.tan(before / 2)
      : edge.length / 2 + distance * Math.tan(after / 2);
    position.setX(i, x);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, materials);
  const at = atEdge(edge, edge.length / 2, center);
  mesh.position.set(at.x, y, at.z);
  mesh.rotation.y = edge.yaw;
  mesh.castShadow = true;
  return mesh;
}

// Giro com sinal entre duas faces seguidas (positivo quando a quina é convexa, para fora).
function cornerTurn(previous, next) {
  if (!previous || !next) return 0;
  const angle = Math.acos(THREE.MathUtils.clamp(previous.along.dot(next.along), -1, 1));
  return next.along.dot(previous.outward) < 0 ? angle : -angle;
}

function addClinicFront(group, edges, {facing, title, doorSign}, height) {
  const {main, front} = clinicEdges(edges, facing);
  if (!main) return null;
  const details = boxBatches(group);
  const place = (edge, along, y, out, w, h, d, surface) => {
    const {x, z} = atEdge(edge, along, out);
    details.add(surface, w, h, d, x, y, z, edge.yaw);
  };
  const blue = material('#2340b0');
  const red = material('#e2445a');
  const glass = material('#3d4c52', {roughness: .1, metalness: .45});
  const frame = material('#151a1b');
  const steel = material('#9aa3a3', {metalness: .3});
  const panel = material('#ece7da');
  const groove = material('#cfc8b6');
  const plinth = material('#c4bba2');
  const bandBottom = height - 1.05;
  const bandTop = height + .75;
  const bandMid = (bandBottom + bandTop) / 2;
  const bandHeight = bandTop - bandBottom;

  // Coluna de janelas escuras (térreo e 1º andar) com painel claro frisado entre elas.
  const windowColumn = (edge, along, width, double) => {
    for (const level of [0, 1]) {
      const y = level * FLOOR_HEIGHT + 1.85;
      place(edge, along, y, .05, width + .16, 2.4 + .16, .1, frame);
      place(edge, along, y, .11, width, 2.4, .04, glass);
      if (double) place(edge, along, y, .15, .07, 2.4, .05, frame);
      place(edge, along, y + .25, .15, width, .07, .05, frame);
    }
    place(edge, along, 3.55, .07, width + .16, 1.1, .08, panel);
    for (const dy of [-.3, 0, .3]) place(edge, along, 3.55 + dy, .12, width + .16, .03, .03, groove);
  };

  const inFront = new Set(front);
  const neighbour = (edge, step) => {
    const other = edges[(edges.indexOf(edge) + step + edges.length) % edges.length];
    return inFront.has(other) ? other : null;
  };
  for (const edge of front) {
    const {length} = edge;
    const isMain = edge === main;
    // Lateral reta da ponta (junto ao B2): parede normal do bloco, sem vidro.
    const isSide = !isMain && edge.outward.dot(facings[facing]) > .95;
    // Faixa azul e filete vermelho em cima, com as quinas em meia-esquadria.
    const turns = [cornerTurn(neighbour(edge, -1), edge), cornerTurn(edge, neighbour(edge, 1))];
    const map = isMain ? bandTexture(title, length / bandHeight, .5, '#2340b0') : null;
    group.add(miteredBox(edge, {y: bandMid, height: bandHeight, from: .15, to: .55, turns}, [
      ...Array(4).fill(blue),
      map ? new THREE.MeshStandardMaterial({map, roughness: .6}) : blue,
      blue,
    ]));
    group.add(miteredBox(edge, {y: bandTop + .11, height: .22, from: .15, to: .65, turns}, red));
    // Filete vermelho descendo na ponta da faixa, junto ao bloco vizinho.
    if (isMain) place(edge, length - .15, bandMid, .45, .3, bandHeight + .2, .5, red);

    if (isMain) {
      // Três colunas de janelas escuras em grade, com painel claro entre os andares: a da esquerda (junto à
      // ponta de vidro) é estreita, de uma folha; a do meio e a da direita são duplas.
      place(edge, length / 2, .3, .04, length, .6, .1, plinth);
      for (const [fraction, double] of [[.2, false], [.5, true], [.8, true]]) {
        const along = length * fraction;
        const width = double ? Math.min(2.8, length * .23) : Math.min(1.35, length * .12);
        windowColumn(edge, along, width, double);
      }
    } else if (isSide) {
      // Lateral à esquerda da ponta de vidro: uma janela dupla por andar, centralizada.
      place(edge, length / 2, .3, .04, length, .6, .1, plinth);
      windowColumn(edge, length / 2, Math.min(2.2, length - .6), true);
    } else {
      // Ponta de vidro escuro em grade, do chão até a faixa azul.
      const top = bandBottom;
      place(edge, length / 2, top / 2, .08, length + .2, top, .12, glass);
      const columns = Math.max(1, Math.round(length / 1.25));
      for (let c = 0; c <= columns; c++) place(edge, c * length / columns, top / 2, .16, .07, top, .06, frame);
      for (let y = 1.4; y < top; y += 1.4) place(edge, length / 2, y, .16, length, .06, .06, frame);
      // Coluna metálica na quina da ponta.
      place(edge, length, top / 2, .2, .22, top, .22, steel);
    }
  }

  // Entrada: na face da ponta encostada na fachada principal (a que termina onde ela começa).
  const doorEdge = front.find((edge) => edge !== main && edge.start.clone().addScaledVector(edge.along, edge.length)
    .distanceTo(main.start) < .5) ?? front.find((edge) => edge !== main);
  let entrance = null;
  if (doorEdge) {
    const along = doorEdge.length / 2;
    place(doorEdge, along, 1.3, .2, 2.2, 2.6, .08, material('#1d2526', {roughness: .1, metalness: .4}));
    place(doorEdge, along, 2.65, .26, 2.5, .12, .12, steel);
    for (const side of [-1.18, 0, 1.18]) place(doorEdge, along + side, 1.3, .26, .09, 2.6, .09, steel);
    const map = glassTextTexture(doorSign, 9);
    if (map) {
      const signWidth = Math.min(doorEdge.length - .2, 3.4);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, signWidth / 9),
        new THREE.MeshStandardMaterial({map, transparent: true, roughness: .5}));
      const at = atEdge(doorEdge, along, .25);
      sign.position.set(at.x, 3.1, at.z);
      sign.rotation.y = doorEdge.yaw;
      group.add(sign);
    }
    entrance = {position: atEdge(doorEdge, along, .9), outward: doorEdge.outward};
  }
  details.flush();
  return entrance;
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

// Escadaria entre os blocos H e I (pedido de 2026-12-11, com a vista aérea): no lugar do volume cheio, uma escada
// em "U" que sobe do térreo a todos os andares, com patamares ligando H e I em cada andar e uma cobertura contra
// chuva no topo. A face voltada para fora dos blocos (`open`) fica aberta, só com guarda-corpos.
function addOpenStair(group, points, height, {open = 'west', levels: dataLevels} = {}) {
  const edges = edgesOf(points);
  const edge = outermostEdge(edges, open);
  const concrete = material('#e2e4e0');
  // Lances em cinza, para destacar a escada dos pisos e da cobertura.
  const step = material('#8f9492');
  const flightBody = material('#a2a6a4');
  const rail = material('#7d8380', {roughness: .5, metalness: .3});
  const roof = material('#eef0ec');
  // Cobertura: laje fina no topo, do tamanho do vão entre H e I.
  const canopy = polygonMesh(points, roof, height - .3, .3, concrete);
  canopy.castShadow = true;
  group.add(canopy);
  if (!edge) return canopy;
  const width = edge.length;
  // Profundidade: até o ponto mais para dentro do contorno, a partir da face aberta.
  const depth = Math.max(...points.map((point) => -point.clone().sub(edge.start).dot(edge.outward)));
  const details = boxBatches(group);
  // `inward` mede a distância para dentro a partir da face aberta.
  const place = (along, y, inward, w, h, d, surface) => {
    const {x, z} = atEdge(edge, along, -inward);
    details.add(surface, w, h, d, x, y, z, edge.yaw);
  };
  const floors = dataLevels ?? Math.max(1, Math.round((height - .85) / FLOOR_HEIGHT));
  const half = FLOOR_HEIGHT / 2;
  const risers = 10;
  const rise = half / risers;
  const tread = .3;
  const run = risers * tread;
  const landing = 1.6;
  const well = landing + run;
  const flight = width / 2 - .15;
  const railHeight = 1.05;
  // Guarda-corpo vazado: corrimão no topo, uma barra no meio e montantes a cada 1,2 m.
  const railing = (center, y, inward, length) => {
    place(center, y + railHeight, inward, length, .06, .06, rail);
    place(center, y + railHeight / 2, inward, length, .04, .04, rail);
    const posts = Math.max(1, Math.round(length / 1.2));
    for (let k = 0; k <= posts; k++) place(center - length / 2 + k * length / posts, y + railHeight / 2, inward, .05, railHeight, .05, rail);
  };

  // Pisos de cada andar, do fundo da escada até o fundo do vão, ligando H e I.
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * FLOOR_HEIGHT;
    place(width / 2, y - .15, (well + depth) / 2, width, .3, depth - well, concrete);
  }
  // Lances em "U": o primeiro sobe em direção à face aberta até o patamar intermediário; o segundo volta até o andar.
  for (let floor = 0; floor < floors - 1; floor++) {
    const y0 = floor * FLOOR_HEIGHT;
    for (let i = 0; i < risers; i++) {
      // Lance 1, metade esquerda: sobe de `well` para a face aberta.
      const top1 = y0 + (i + 1) * rise;
      place(width / 4, top1 - rise / 2, well - (i + .5) * tread, flight, rise, tread, step);
      place(width / 4, (y0 + top1 - rise) / 2, well - (i + .5) * tread, flight, Math.max(.01, top1 - rise - y0), tread, flightBody);
      // Lance 2, metade direita: sobe do patamar para dentro, até o andar de cima.
      const top2 = y0 + half + (i + 1) * rise;
      place(width * .75, top2 - rise / 2, landing + (i + .5) * tread, flight, rise, tread, step);
      place(width * .75, (y0 + half + top2 - rise) / 2, landing + (i + .5) * tread, flight, Math.max(.01, top2 - rise - y0 - half), tread, flightBody);
    }
    // Patamar intermediário junto à face aberta, com guarda-corpo para fora.
    place(width / 2, y0 + half - .1, landing / 2, width, .2, landing, concrete);
    railing(width / 2, y0 + half, .05, width - .3);
  }
  // Parede baixa entre os lances, do chão até o último andar.
  const coreTop = (floors - 1) * FLOOR_HEIGHT;
  // No último andar não há lance subindo: guarda-corpo na borda do piso sobre o vão do lance de baixo.
  railing(width / 4, coreTop, well + .03, width / 2 - .3);
  place(width / 2, coreTop / 2, landing + run / 2, .12, coreTop, run, concrete);
  // Beiral da cobertura na face aberta e pilares nas quinas.
  place(width / 2, height - .45, .05, width + .2, .3, .3, concrete);
  for (const along of [.15, width - .15]) place(along, (height - .3) / 2, .15, .3, height - .3, .3, concrete);
  details.flush();
  return canopy;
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

// Ponto (x, z) dentro de um polígono de pontos do campus.
function insidePolygon({x, z}, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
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

// Trechos [de, até] de uma aresta de comprimento `length` onde `blocked(along)` é falso, amostrados a cada ~0,5 m.
function freeSpans(length, blocked) {
  const steps = Math.max(1, Math.ceil(length / .5));
  const spans = [];
  let start = null;
  for (let i = 0; i <= steps; i++) {
    const along = i * length / steps;
    const free = !blocked(Math.min(length - .05, Math.max(.05, along)));
    if (free && start === null) start = along;
    if ((!free || i === steps) && start !== null) {
      const end = free ? along : Math.max(start, along - length / steps / 2);
      if (end - start > 1) spans.push([start, end]);
      start = null;
    }
  }
  return spans;
}

function buildArchitecture(group, {points, edges, profile, height, base = 0, levels: dataLevels, access, roofDetails, band, plainCorners, covered}) {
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
    // Onde o topo encosta em outro volume da mesma altura (ligação entre H e I), a platibanda e o arremate marrom
    // param: eles seguem só o contorno de fora do conjunto, sem cruzar o telhado nas emendas.
    const roofTouch = (along) => covered?.(atEdge(edge, along, 1.2), height + base - .3);
    if (!hall && capped) {
      for (const [from, to] of freeSpans(length, roofTouch)) {
        const span = to - from;
        const grow = (from < .01 ? .1 : 0) + (to > length - .01 ? .1 : 0);
        const mid = (from + to) / 2 + ((to > length - .01 ? .1 : 0) - (from < .01 ? .1 : 0)) / 2;
        place(edge, (from + to) / 2, height + .45, .03, span, .9, .38, coping);
        // Arremate marrom no topo da platibanda e nas quinas, como nas fotos.
        if (profile.letters) place(edge, mid, height + .93, .03, span + grow, .14, .46, accent);
      }
    }
    // Sem pilastra de quina onde a aresta começa encostada em outro volume (quina interna ou emenda).
    if (profile.letters && !plainCorners?.has(edge) && !roofTouch(.6) && !roofTouch(-.6)) {
      place(edge, .15, height / 2 + .2, .23, .38, height + .4, .56, accent);
    }
    if (ground) place(edge, length / 2, .34, .05, length, .68, .32, plinth);
    else place(edge, length / 2, .1, .12, length, .2, .37, coping);
    if (length < 3.5 || profile.windows === 'none') continue;
    if (band?.edge === edge) {
      addBandWindows(edge, band.door);
      continue;
    }
    // Padrão dos blocos (pedido de 2026-12-08): as mesmas faixas de vidro espelhado da frente da Biblioteca, uma por
    // vão entre pilastras, no lugar das janelas recortadas antigas. As quinas continuam com a pilastra de cima.
    if (profile.letters && !hall) {
      addBandWindows(edge, entrance?.edge === edge ? entrance.along : undefined, false);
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
        if (covered?.(atEdge(edge, along, 1.2), y + base)) continue;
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
  function addBandWindows(edge, door, corners = true) {
    const {length} = edge;
    const bays = Math.max(1, Math.round(length / BAND_BAY));
    const spacing = length / bays;
    const span = spacing - 1.15;
    const opening = floorHeight * .42;
    for (let bay = corners ? 0 : 1; bay <= (corners ? bays : bays - 1); bay++) {
      // Pilastra escondida dentro de um volume encostado só apareceria como mancha no telhado dele.
      if (covered?.(atEdge(edge, bay * spacing, 1.2), height + base - .3)) continue;
      place(edge, bay * spacing, height / 2, .23, .62, height, .56, accent);
    }
    for (let level = 0; level < levels; level++) {
      const y = (ground ? .72 : 0) + (level + .55) * floorHeight;
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay + .5) * spacing;
        if (!level && ground && door !== undefined && Math.abs(along - door) < spacing / 2) continue;
        // Sem janela onde a faixa encosta em outro prédio.
        if (covered && [-.5, 0, .5].some((f) => covered(atEdge(edge, along + f * (span - .6), 1.2), y + base))) continue;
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
  // Volumes de todos os prédios, para tirar as janelas das faces encostadas em outro prédio (ex.: B2 e C
  // junto à Clínica Odontológica).
  const volumes = buildings.features.map(({id, geometry, properties}) => ({
    id,
    points: geometry.coordinates[0].slice(0, -1).map((point) => campusPosition(point)),
    bottom: properties.baseMeters ?? 0,
    top: properties.heightMeters + .5,
  }));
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
    if (properties.style === 'open-stair') {
      const body = addOpenStair(group, points, height, {open: properties.openFacing, levels: properties.levels});
      scene.add(group);
      blockers.push(body);
      continue;
    }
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
    const glassFront = properties.glassFront;
    const stairFront = properties.stairFront;
    const signFront = properties.signFront;
    const blankFacing = properties.blankFacade ?? frontEntrances?.facing ?? glassFront?.facing ?? stairFront?.facing
      ?? signFront?.facing;
    const blankEdge = blankFacing && outermostEdge(edges, blankFacing);
    const neighbours = volumes.filter((volume) => volume.id !== id);
    // Um ponto logo à frente da fachada que cai dentro de outro prédio, nessa altura, está encostado nele.
    const touching = (point, y) => neighbours.some(({points: other, bottom, top}) =>
      y >= bottom && y <= top && insidePolygon(point, other));
    const clinicFront = properties.clinicFront;
    const clinicSet = clinicFront ? new Set(clinicEdges(edges, clinicFront.facing).front) : null;
    const bandEdge = properties.bandWindows && outermostEdge(edges, properties.bandWindows);
    const band = bandEdge && {edge: bandEdge, door: libraryFront ? libraryDoorAlong(bandEdge, access ?? approach, libraryFront.doorShift) : undefined};
    // A fachada de vidro do E não tem pilastra marrom nas quinas: tira a da face seguinte, que começa na quina dela.
    // A face seguinte é a que começa onde a fachada termina (a ordem do array não segue o sentido das arestas quando o
    // contorno vem no sentido inverso, então ela é procurada pelo ponto da quina).
    const blankEnd = blankEdge && blankEdge.start.clone().addScaledVector(blankEdge.along, blankEdge.length);
    const nextEdge = blankEnd && edges.find((edge) => edge !== blankEdge && edge.start.distanceTo(blankEnd) < .05);
    const plainCorners = (glassFront || signFront) && nextEdge ? new Set([nextEdge]) : undefined;
    let entrance = twinHall ? hallEntrance : buildArchitecture(group, {
      points, edges: edges.filter((edge) => edge !== blankEdge && !clinicSet?.has(edge)), profile, height: wallHeight - (stacked ? base : 0), base: stacked ? base : 0,
      levels: properties.levels, access: frontEntrances || libraryFront || clinicFront || stairFront || signFront ? null : approach,
      roofDetails: Boolean(destination) && !isSubdivision && properties.levels !== 1 && properties.roofDetails !== false, band, plainCorners, covered: touching,
    });
    if (frontEntrances) entrance = addFrontEntrances(group, edges, frontEntrances) ?? entrance;
    if (libraryFront) entrance = addLibraryFront(group, edges, libraryFront, access ?? approach) ?? entrance;
    if (properties.stripe) addStripe(group, edges, properties.stripe);
    if (clinicFront) entrance = addClinicFront(group, edges, clinicFront, wallHeight) ?? entrance;
    const glassEdge = glassFront && addGlassFront(group, edges, glassFront, wallHeight);
    // A lateral do C junto à Clínica não tem a letra do bloco nas fotos.
    const stair = stairFront && addStairFront(group, edges, stairFront, wallHeight);
    const signed = signFront && addSignFront(group, edges, signFront, wallHeight);
    if (signed) entrance = signed.entrance;
    const stairEdge = stair?.edge ?? signed?.edge;
    if (stair) entrance = stair.entrance;
    if (profile.letters && /^[A-Z]\d?$/.test(destination?.shortName ?? '') && !frontEntrances) {
      addBlockLetters(group, edges, destination.shortName, wallHeight, glassEdge ? {edge: glassEdge, alongs: [2.5, glassEdge.length - 2.5]}
        : stairEdge ? {edge: stairEdge, alongs: []} : undefined);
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
