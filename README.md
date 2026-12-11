# Campus 3D · UniEVANGÉLICA

Maquete interativa do setor leste da UniEVANGÉLICA em Anápolis (GO), com **14 destinos**. O recorte reúne os blocos A a I, com B1 e B2 separados, a Biblioteca Central no térreo de B1 e B2 e a praça de alimentação no 2º andar do D, o Ginásio Poliesportivo e o Centro Tecnológico.

## Abrir

[Abrir o mapa online](https://mapa3d-unievangelica.vercel.app) e testar **Minha localização** no celular.

Para ver a maquete sem servidor, abra o arquivo `dist/Campus-3D-UniEVANGELICA.html` no Chrome ou Edge. Se você tem apenas o código-fonte, instale as dependências com Node.js 22.12 ou superior e gere o HTML:

```sh
npm install
npm run build:portable
```

Para desenvolvimento, use `npm run dev` e abra [http://localhost:4173](http://localhost:4173). O modo principal usa Three.js com WebGL 2. Quando o navegador estiver sem WebGL 2, o renderizador em Canvas usa os mesmos modelos 3D e controles de câmera. No modo servido, o MapLibre também pode exibir os volumes caso a maquete detalhada não inicie.

## Navegar

- Alterne entre **Maquete 3D** e **Satélite** no topo do mapa. Os dois modos compartilham os balões, a seleção e as informações de acesso. Em Satélite, arraste para mover o mapa e use a roda, a pinça ou os botões para mudar o zoom.
- A vista de satélite carrega imagens do [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) pela internet, inclusive no HTML portátil. Quando a imagem estiver indisponível, a vista exibe os contornos locais. A maquete continua disponível offline.
- Clique em **Minha localização** e autorize o navegador para ver o ponto azul e a área de precisão. O botão também encerra o acompanhamento. **Centralizar** reenquadra o ponto. Fora da área mapeada, **Ver no satélite** mostra a posição no mapa 2D.
- A localização é comparada com os contornos dos blocos no navegador, sem salvar as coordenadas no projeto. O nome do bloco aparece como estimativa quando toda a área de precisão cabe em um único contorno. A identificação do pavimento fica fora do escopo. Para testar no celular, abra o site por HTTPS. Em desenvolvimento, use o localhost do próprio dispositivo.
- Arraste para girar, use a roda ou a pinça para aproximar e arraste com o botão direito ou dois dedos para mover a vista.
- A vista inicial enquadra os contornos dos prédios com a câmera mais baixa. No modo Canvas, a imagem ganha resolução assim que a câmera para de se mover.
- Busque pelo código do bloco ou por nome. A lista mantém todos os destinos acessíveis quando as fichas do mapa se sobrepõem.
- Selecione um destino para aproximar. Use o botão com o ícone de pessoa para baixar a câmera ao nível do campus. O painel **Dados e fontes** informa a precisão do contorno, da identificação e do acesso.

## Fontes e precisão

- **Geometria de base.** Os contornos, vias e áreas verdes foram extraídos do [OpenStreetMap](https://www.openstreetmap.org/#map=17/-16.2940/-48.9450), a partir da exportação de 11 de novembro de 2026, com recorte a leste da Avenida Universitária. O [ginásio](https://www.openstreetmap.org/way/288589263) é identificado no próprio OSM. A cobertura de duas águas do modelo segue a forma observada no guia aéreo institucional.
- **Identificação dos blocos.** O [mapa institucional de 2014](https://www4.unievangelica.edu.br/noticia/4461-confira-os-horarios-de-aula-e-localizacao-de-salas-para-o-inicio-do-semestre) e a [vista aérea do setor leste no Guia Acadêmico de 2017](https://www.unievangelica.edu.br/novo/img/pdf/Guia%20Acad%C3%AAmico.pdf#page=29) foram cruzados com o [PDI revisado em 2023](https://www4.unievangelica.edu.br/storage/9971/UniEVANGE%CC%81LICA---PDI-2019-2023-Rev-28.6.2023-compactado.pdf) e com as fontes individuais disponíveis em cada ficha.
- **Referência visual.** A [vista de satélite do Google Maps](https://www.google.com/maps/@-16.29422,-48.9451,17.7z/data=!3m1!1e3) foi consultada para conferir a disposição do conjunto, os telhados e a posição do ginásio. O [tour 360° institucional](https://www4.unievangelica.edu.br/pagina/tour-360) e a panorâmica de 2019 ficam como referências externas. O HTML contém geometria própria da maquete e dados OSM locais.
- **Associações aproximadas.** B1 e B2 foram redesenhados sobre imagem aérea a partir do contorno compartilhado no OSM: duas lâminas de 4 pavimentos, uma ligação de 2 pavimentos e dois volumes térreos no pátio entre elas. Na fachada oeste, B1, B2, C e D ficam alinhados. As aletas laterais abertas (praça de alimentação no 2º pavimento) estão desativadas por enquanto; as features ficam comentadas em `public/campus-model.js`. C e D foram deslocados alguns metros para esse alinhamento (`geometryStatus: "aligned"`). H/I usam divisões ilustrativas de contornos compartilhados no OSM. A posição do Bloco J precisa de confirmação em campo. Um volume de apoio aparece sem ficha de destino.
- **Acessos e fachadas.** Alturas, materiais e detalhes das fachadas são estimativas para visualização. Os pontos de acesso de A, B1, C e do Ginásio são demonstrativos. Nos demais destinos, a marquise ilustrativa ajuda a posicionar a câmera e a ficha informa que a porta de acesso está pendente de confirmação.

## Dados locais

- `public/data/buildings.geojson` contém contornos e alturas em metros. `osmWayId` liga o contorno ao elemento de origem. `geometryStatus: "subdivision"` identifica subdivisões ilustrativas e `"aerial"` identifica contornos ajustados sobre imagem aérea.
- **Padrão de pavimentos.** Um volume com `levels` usa piso a piso de 3,5 m (`FLOOR_HEIGHT` em `public/campus-model.js`) e platibanda de 0,85 m, então `heightMeters = baseMeters + levels × 3,5 + 0,85`. Um bloco de 4 pavimentos tem 14,85 m. `baseMeters` empilha volumes: a Biblioteca ocupa o térreo de B1, B2 e da ligação entre eles (0 a 3,5 m), e B1 e B2 continuam acima com os pavimentos 2 a 4. A praça de alimentação é o 2º pavimento do Bloco D.
- **Pavimentos por bloco.** A: 2 · B1: 4 · B2: 4 · C: 4 · D: 2 (o 2º é a praça de alimentação) · E: 3 · F: 2 · H: 3 · I: 3 · J: 4 · CT: 1. O Ginásio e o CT são galpões e mantêm altura própria: o CT tem duas naves de duas águas, com beiral a 7,5 m e cumeeira a 10,5 m.
- **Bloco D.** Fica um pouco afastado do C (3 a 4 m) e tem, como na vista aérea, um recorte em L no canto sudeste. As duas entradas do térreo ficam lado a lado na fachada leste, a da frente (`frontEntrances` em `buildings.geojson`): pilar marrom com a letra D no vértice sul, Laboratório de Análises Clínicas, torre de vidro espelhado, Farmácia Escola e outro pilar igual no vértice norte, com letreiros azuis de moldura vermelha. A fachada oeste do 2º andar leva o letreiro da Praça de Alimentação (`sign`).
- **Cores dos blocos.** Exceto o Ginásio (amarelo) e o CT, os blocos usam a paleta das fotos: paredes bege, pilastras marrom-arroxeadas, platibanda com capa marrom, embasamento bege escuro e a letra do bloco em branco nas fachadas das pontas (`blockColors` em `public/campus-model.js`).
- **Entrada da Biblioteca.** A fachada sul do térreo do B1 tem a faixa azul "BIBLIOTECA CENTRAL" sobre a porta de vidro (`libraryFront`). O B1 leva uma faixa rosa entre pavimentos na mesma fachada (`stripe`). Nessa fachada as janelas seguem as fotos: uma faixa larga de vidro espelhado azulado por vão entre pilastras marrons (`bandWindows`).
- **Bloco E.** A fachada leste, do lado do D, segue a foto: parede bege com frisos finos, janelas estreitas em pares dos dois lados e, no centro, uma pele de vidro espelhado em 3 faixas entre 4 pilastras marrom-rosadas que passam da platibanda (`glassFront`). Não há entrada nessa face; a entrada fica na lateral.
- **Clínica Odontológica de Ensino.** Fica entre os blocos C e B2, de frente para a avenida, com 2 pavimentos (`clinicFront`). A fachada bege tem 3 colunas de janelas escuras em grade com painéis claros entre os andares; no topo, a faixa azul com o nome e filete vermelho segue até a ponta em ângulo, que é toda de vidro escuro em grade e tem a entrada com um letreiro pequeno no vidro.
- **Bloco C, lateral junto à Clínica.** A face leste (`stairFront`) é parede creme lisa com duas pilastras marrons largas só nas pontas, platibanda marrom alta com uma fita de vidro espelhado logo abaixo, uma coluna central de janelas pequenas fechadas, no mesmo vidro da fita, e, no térreo, uma porta sob uma marquise fina, tudo no mesmo eixo.
- **Janelas padrão dos blocos.** As fachadas comuns dos blocos usam o mesmo estilo da frente da Biblioteca: uma faixa larga de vidro espelhado azulado com montantes finos em cada vão entre pilastras marrons, com parede bege lisa entre os andares. As fachadas com desenho próprio (Biblioteca, frente do E, Clínica, lateral do C, entradas do D, CT e Ginásio) mantêm o seu.
- **Blocos H e I.** São duas barras paralelas de 3 pavimentos, unidas a oeste na mesma altura delas: a ligação tem a cor dos blocos (`h-i-ligacao`) e as escadas ao lado ficam em cinza claro, para não parecerem outro bloco (`h-i-escadas`); a leste fica um vão entre elas. No topo do I há uma caixa de escada pequena (`i-caixa-escada`).
- **Entrada do Bloco H.** A fachada leste (`signFront`) tem parede creme clara, 5 pilastras grafite formando 4 vãos, faixas grafite entre os andares, janelas escuras quase quadradas nos andares de cima, térreo liso com a porta no centro e o letreiro azul ondulado "UniEVANGÉLICA | EAD" no topo, com "Educação a Distância" em letra menor embaixo do EAD (`caption`), filete vermelho no topo e nas laterais e uma fileira de refletores em hastes curvadas acima. As janelas do último andar têm persianas marrons, a porta de vidro tem a faixa azul e há um banco de concreto de cada lado.
- `public/data/context.geojson` contém vias e áreas verdes recortadas do OSM, além de terreno e árvores ilustrativos.
- `public/data/destinations.json` reúne as fontes, as âncoras de rótulo e o status de cada acesso. As coordenadas usam a ordem `[longitude, latitude]`. `approachCoordinates` enquadra a câmera na fachada. `entry.coordinates` é reservado ao marcador de acesso exibido no mapa.

Os dados cartográficos e suas adaptações são disponibilizados sob a [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). © [Contribuidores do OpenStreetMap](https://www.openstreetmap.org/copyright).
