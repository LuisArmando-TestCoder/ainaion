/** @central Which file each technique of the planets lives in, and the marks by which a second copy of one is known. A shader or a planet that writes such a mark outside its home is rejected, so both planets keep getting a technique from one place. */
const TECHNIQUES = {
  clothPull: { marks: [/\bfunction (pullThreads|flattenFolds)\(|\b(pullThreads|flattenFolds) = \(|gives\[\w+\]! \* perSquare/], homes: ['engine/mappings/cloth/pulling.ts'] },
  mountains: { marks: [/\b(softRanges|erodedRanges)\s*=|\bfunction (softRanges|erodedRanges)\b|fn (softly|eroded)Ranged\(/], homes: ['engine/techniques/mountains.ts'] },
  moss: { marks: [/fn moss(Over|ed|iness|Paint)\(/], homes: ['engine/techniques/moss.wgsl.ts'] },
  lightTrails: { marks: [/fn (shiningIn|waterSeen)\(/], homes: ['engine/gpu/shaders/light-trails.wgsl.ts'] },
  nearLamps: { marks: [/fn lampsOn\(/], homes: ['engine/techniques/near-lamps.wgsl.ts'] },
  leafCuts: { marks: [/fn (leafHalf|isOffLeaf|isBetweenNeedles)\(/], homes: ['engine/gpu/shaders/leaf-outline.wgsl.ts', 'engine/gpu/shaders/sprig.wgsl.ts'] },
  copies: { marks: [/fn (unitOf|faceDirection|tangentBasis)\(/], homes: ['engine/gpu/shaders/scatter-helpers.wgsl.ts'] },
  softShadow: { marks: [/fn (terrainShadow|treeShade)\(/], homes: ['engine/gpu/shaders/terrain-field.wgsl.ts', 'engine/gpu/shaders/tree-shade.wgsl.ts'] },
  throughLight: { marks: [/pow\((max|clamp)\((againstSun|dot\(-(view|toEye), sun\))/], homes: ['engine/techniques/through-light.wgsl.ts'] },
  mirror: { marks: [/fn (mirrorPlace|mirroredAlong)\(/], homes: ['engine/gpu/shaders/salt-mirror.wgsl.ts'] },
  stillWater: { marks: [/fn (wetShare|mirrorShare|glancingShare|sunOnWater|throughWater|filmWet|filmShare)\(/, /exp\(-\w+ \* (WATER_ABSORPTION|vec3f\()/], homes: ['engine/techniques/still-water.wgsl.ts'] },
  movingWater: { marks: [/fn (waveSlope|ripplesAt|waveTrain|boiled|caustics|poolWaves)\(/], homes: ['engine/mappings/textures/water-skin.wgsl.ts', 'engine/techniques/falling-water.wgsl.ts'] },
  ringWaves: { marks: [/fn (ringSoftly|ringHeight|ringsPassed|ringWave|swellWave|pushWave|fallWave|wakeWave)\(/, /array<\w+, \$\{RIPPLE_SLOTS\}>/, /\b(sin|cos)\((away|distance|reach|apart|off|behind)\b[^;]*\* exp\(-/], homes: ['engine/techniques/ring-waves.wgsl.ts', 'engine/gpu/shaders/sea-surface.wgsl.ts'] },
  seaSparkle: { marks: [/fn (seaSparkle|sparksOf|stirredByRings|stirredMost|isSparkling)\(/, /struct Stirred \{/], homes: ['engine/techniques/sea-sparkle.wgsl.ts'] },
  froth: { marks: [/fn (bubblesAt|frothed)\(/], homes: ['engine/mappings/textures/froth.wgsl.ts'] },
  rivers: { marks: [/(river|brook|stream|creek|water)\w*\s*=[^;]*\{\s*at:\s*\[[^\]]*\],\s*half:/i, /\b(const|function) \w*(river|brook|stream|creek)(Middle|Half|Speed|Bend|Course)\w*\b/i, /\b(meandering|tubePoint|landingOf|growRiversPatiently)\(/], homes: ['engine/world/rivers/river-land.ts', 'engine/world/rivers/water-course.ts', 'engine/world/rivers/river-net.ts', 'engine/world/woodland/stream.ts', 'engine/world/woodland/waterfall.ts'] },
  mist: { marks: [/mix\(henyeyGreenstein\([^;]*0\.25 \/ PI|fn mistOnWater\(|fn mistLook\(|passed \*= kept/], homes: ['engine/techniques/mist-light.wgsl.ts', 'engine/techniques/golden-mist.wgsl.ts', 'engine/techniques/mist-walk.wgsl.ts'] },
  speedBlur: { marks: [/fn (slidesPast|speedStreaks)\(/], homes: ['engine/techniques/speed-blur.wgsl.ts'] },
  wingVapour: { marks: [/fn (condensed|wetness)\(/], homes: ['engine/techniques/wing-vapour.wgsl.ts'] },
  materials: { marks: [/fn (gleamOf|gleam|glazed|grazingShare)\(/, /facing \* facing \* \(a \* a - 1\.0\)/], homes: ['engine/techniques/materials.wgsl.ts'] },
  crystalOptics: { marks: [/fn (throughCrystal|skinShare|thrownBack|indexFor|wallAhead|edgeSoftened)\(/], homes: ['engine/techniques/crystal-optics.wgsl.ts'] },
  seenFromAfar: { marks: [/fn (stillSeen|pixelAngle|pixelOf)\(/], homes: ['engine/mappings/textures/seen-from-afar.wgsl.ts'] },
  materialGrammar: { marks: [/fn (stranded|creased|furrowed|cutAlong|branching|tippedBy)\(/], homes: ['engine/mappings/textures/material-grammar.wgsl.ts'] },
  lumps: { marks: [/fn (lumped|lumpFrom|clodsAt|clodSlope)\(/], homes: ['engine/mappings/textures/lumps.wgsl.ts', 'engine/gpu/shaders/lump-block.wgsl.ts'] },
  fractal: { marks: [/fn (footprintOf|heapLayer|heapStands)\(/], homes: ['engine/mappings/textures/footprint.wgsl.ts', 'engine/mappings/textures/fractal.wgsl.ts'] },
  places: { marks: [/struct Place \{|fn handedDown\(/, /fn landPlace(At)?\(/], homes: ['engine/mappings/places/place.wgsl.ts', 'engine/world/land-place.ts'] },
  waterside: { marks: [/fn dampAt\(/], homes: ['engine/world/waterside.ts'] },
  strewnThings: { marks: [/fn strewnIn\(/], homes: ['engine/mappings/textures/strewn.wgsl.ts'] },
  groundLayers: { marks: [/fn (groundSpot|reliefLit|earthAt)\(/, /(caveGroundWgsl|groundLayersWgsl|layeredWgsl)\('soilGrown'|fractalWgsl\('soil/], homes: ['engine/gpu/shaders/ground-layers.wgsl.ts', 'engine/techniques/cave-ground.wgsl.ts'] },
  thatch: { marks: [/fn (thatched|sodded)\(/, /strewnWgsl\('thatch/], homes: ['engine/gpu/shaders/thatched.wgsl.ts'] },
  layeredTextures: { marks: [/fn (peltPlace|ringOfStrand)\(/, /const heededWgsl =/], homes: ['engine/mappings/textures/pelt.wgsl.ts', 'engine/mappings/textures/strand-light.wgsl.ts', 'engine/mappings/textures/heeds.ts'] },
  tissue: { marks: [/fn (fanned|branched|ribbed|walled|domed|floreted|mottled|sheetOf)\(/], homes: ['engine/mappings/textures/tissue.wgsl.ts'] },
  livingTree: { marks: [/fn (livingWood|livingLeaf|barkRim|limbSpot|leafPlaceOf|plated|bark(At|Height|Paint|Rough)|leafVeins)\(/], homes: ['engine/mappings/textures/living-wood.wgsl.ts', 'engine/mappings/textures/living-leaf.wgsl.ts', 'engine/mappings/textures/plates.wgsl.ts'] },
  boneThreads: { marks: [/fn threadsAt\(/], homes: ['engine/gpu/bone-threads.ts'] },
  eastOf: { marks: [/fn (eastOf|chancesOf)\(/, /cross\(select\(vec3f\(0\.0, 1\.0, 0\.0\), vec3f\(1\.0, 0\.0, 0\.0\)/, /vec3f\(12\.9898, 39\.346, 73\.156\)/], homes: ['engine/techniques/east-of.wgsl.ts'] },
  sunCast: { marks: [/fn seenBySun\(/, /dot\(away, lens\.right\.xyz\) \/ REACH/], homes: ['engine/gpu/shaders/sun-cast.wgsl.ts'] },
  sownCells: { marks: [/fn sownCell\(/, /let perPatch =|tile\.y + i32\(/], homes: ['engine/techniques/sown-cell.wgsl.ts'] },
  spores: { marks: [/fn (sporeFromEye|sporeFades|sporeSize)\(/], homes: ['engine/techniques/spores.wgsl.ts'] },
  floatingLights: { marks: [/fn facingEye\(/, /(across|right) \* corner\.x \+ (cross\((toEye|facing), (across|right)\)|over|upward) \* corner\.y\)/], homes: ['engine/techniques/floating-lights.wgsl.ts'] },
  smallLights: { marks: [/fn (wokenShare|glimmerOf|climbOf|lightAfar|lessFaintest|keptWithin)\(/], homes: ['engine/mappings/lights/nightfall.wgsl.ts', 'engine/mappings/lights/light-afar.wgsl.ts'] },
  nearLens: { marks: [/fn clearOfLens\(/], homes: ['engine/mappings/lens/near-lens.wgsl.ts'] },
  turning: { marks: [/fn turnedBy\(/, /q\.w \* t \+ cross\(q\.xyz, t\)/], homes: ['engine/techniques/turned-by.wgsl.ts'] },
  writtenLines: { marks: [/fn written(At|Line)\(/, /textureSample\(signs, signSampler/], homes: ['engine/techniques/written-lines.wgsl.ts'] },
  flameLight: { marks: [/fn flame(Wavers|Reaches)\(/, /1\.0 \+ [^;=\n]* \* sin\((seconds|frame\.camera\.w)[^;\n]*\) \* sin\((seconds|frame\.camera\.w)/], homes: ['engine/techniques/flame-light.wgsl.ts'] },
  fire: { marks: [/fn (flame|fire)(Seen|Light|Bend|Shape|Body|Tongues?|Skin|Frame)\(/, /\bfunction (flame|flames|tongue|tongues)\(/, /'(flame|flames|tongue)'/, /\bFIRE_COLOURS\s*=/], homes: ['engine/mappings/fire/flame.wgsl.ts', 'engine/mappings/fire/fire-grammar.ts'] },
  ringShare: { marks: [/fn ringShare\(/, /abs\(log\(/], homes: ['engine/techniques/ring-share.wgsl.ts'] },
  partCoats: { marks: [/fn (mendedOn|faceOn|finedBy|leant)\(/], homes: ['engine/gpu/shaders/part-coat.wgsl.ts'] },
  landGrowth: { marks: [/fn (growthOn|growthShown|growthLight|scrubOn|woven)\(/], homes: ['engine/techniques/land-growth.wgsl.ts'] },
  night: { marks: [/fn (nightHeaven|atMidnight)\(/, /frame\.nightLight\b/, /\b(const|let|var) \w*night_?(light|ambient|fill|glow|inks?|dust|sky)\b/i, /\bnight(Light|Ambient|Fill|Glow|Dust):/, /mix\(\s*(vec3f\([\d., ]+\)|\$\{vec3\([^}]*\)\}),[^;]*\b(byD|d)ay(light)?\)/], homes: ['engine/world/night-light.ts', 'engine/gpu/shaders/common.wgsl.ts'] },
  distanceAir: { marks: [/fn (marchAtmosphere|airAcross)\(/, /= marchAtmosphere\(/], homes: ['engine/gpu/shaders/air-march.wgsl.ts'] },
  film: { marks: [/fn filmic\(/], homes: ['engine/gpu/shaders/finish.wgsl.ts'] },
  density: { marks: [/\bfunction (smoothMin|smoothMax|surfaceNet|densityField)\b|\b(smoothMin|smoothMax)\s*=[^=]|fn smooth(Min|Max)\(/], homes: ['engine/world/noise.ts', 'engine/mesh/cave/surface-net.ts', 'engine/world/density/density-field.ts', 'engine/world/world.wgsl.ts'] },
  boxFluid: { marks: [/fn (advect|squeeze|relieve|whirlForce)\(/], homes: ['engine/gpu/shaders/box-fluid.wgsl.ts'] },
  rigidBodies: { marks: [/\bspunBy\(/, /\byawInertia\b/, /\bcreateRigidWorld\s*[<(]/], homes: ['engine/physics/rigid/body.ts', 'engine/physics/rigid/world.ts', 'engine/physics/rigid-bodies.ts', 'engine/math/quaternion.ts', 'engine/physics/free-fall.ts', 'engine/physics/thin-plate.ts', 'engine/physics/rowboat.ts'] },
  bakedMotion: { marks: [/fn (movedCorner|movedPlace|movedIn)\(/, /textureLoad\(motions,/], homes: ['engine/techniques/baked-motion.wgsl.ts'] },
  waysRound: { marks: [/\b(createKnownGround|obstacleAt|findPath)\s*=|\bfunction (createKnownGround|obstacleAt|findPath)\b|\b(aStar|dijkstra)\w*\b/i], homes: ['engine/life/ways/known-ground.ts', 'engine/life/ways/obstacle.ts', 'engine/life/pathfinding.ts'] },
  latticeLight: { marks: [/fn (lathsOpen|lathShade|lathsPassed)\(/, /\b(const|function) (latticeFaces|fitsThrough)\b/], homes: ['engine/mappings/geometry/lattice.ts'] },
  lathe: { marks: [/\bfunction latheFaces\b/], homes: ['engine/mappings/geometry/lathe.ts'] },
  ribbonSmoke: { marks: [/fn (smokeAt|smokeThick|stirredBy|sheetSeen)\(/], homes: ['engine/techniques/smoke-ribbon.wgsl.ts'] },
  laserFigures: { marks: [/fn (laserOn|laserReach|beamCorner)\(/], homes: ['engine/techniques/laser-figure.wgsl.ts'] },
  lavaWax: { marks: [/fn (waxOutside|waxSeen)\(/], homes: ['engine/techniques/lava-wax.wgsl.ts'] },
  layeredGeometry: { marks: [/fn (sunkInto|standsBefore|sinksIn)\(/, /\b(const|function) (layLimb|stillStands|cornersPerBow|limbLine)\b/], homes: ['engine/mappings/geometry/settles.wgsl.ts', 'engine/mappings/geometry/limb-skin.ts', 'engine/mappings/geometry/limb-line.ts', 'engine/mappings/geometry/stands-out.ts', 'engine/mappings/geometry/corners-for.ts'] },
  rigging: { marks: [/\bfunction (sharedTurn|steppedChain|sprungTo|sprungToward|steppedCarriage|weightCentre|outsideOf|pushedFrom|caughtAt|catchingFoot|stillMoves|halvingsFor)\b/, /2 \* damping \* rate/], homes: ['turn-chain', 'springs', 'carriage', 'balance', 'still-moves'].map((part) => `engine/mappings/rigging/${part}.ts`) },
  glow: { marks: [/fn (bright\(uv|lampsWithin\()/], homes: ['engine/gpu/shaders/finish.wgsl.ts', 'engine/techniques/lit-windows.wgsl.ts'] },
};

const inside = (filename, homes = []) => homes.some((home) => filename.replaceAll('\\', '/').endsWith(home));

export const oneTechnique = {
  meta: {
    type: 'problem',
    docs: { description: 'Every technique of the planets is written once and shared by all of them.' },
    messages: { second: 'This writes the technique "{{name}}" a second time. Take it from {{home}}, and give it a measure there if a planet needs it to look different.' },
    schema: [],
  },
  create(context) {
    const written = context.sourceCode.getText();
    return {
      Program(node) {
        for (const [name, { marks, homes }] of Object.entries(TECHNIQUES)) {
          if (inside(context.filename, homes)) continue;
          if (marks.some((mark) => mark.test(written))) context.report({ node, messageId: 'second', data: { name, home: homes.join(' or ') } });
        }
      },
    };
  },
};

export { TECHNIQUES };
