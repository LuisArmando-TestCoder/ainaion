import { recordInBrowser } from './record.mjs';

const [output = 'shore-walk.wav', seconds = '34'] = process.argv.slice(2);
const [stretches] = await recordInBrowser('verify/shore-walk.ts', 'recordShoreWalk', [{ output, args: [Number(seconds)] }]);
const first = (found) => stretches.find(found)?.seconds.toFixed(1);
console.log(`${output}: foam edge at ${first((each) => each.waterDepth > -0.1)} s, in the water at ${first((each) => each.waterDepth > 0)} s, knee deep at ${first((each) => each.waterDepth > 0.4)} s, swimming at ${first((each) => each.swimming)} s`);
