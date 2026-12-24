import { packSurvey, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { hurried } from '../src/engine/math/index.ts';
import { buildPlanet, rockModels, WORLD_SEED } from '../src/engine/world/index.ts';

export function surveyBytes() {
  const planet = buildPlanet(WORLD_SEED);
  return packSurvey(hurried(surveyPatiently(planet, sitesOn(planet), rockModels(WORLD_SEED))));
}
