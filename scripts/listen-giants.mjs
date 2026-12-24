import { recordInBrowser } from './record.mjs';

const [output = 'giant-walk.wav', seconds = '34'] = process.argv.slice(2);
const [steps] = await recordInBrowser('verify/giant-walk.ts', 'recordGiantWalk', [{ output, args: [Number(seconds)] }]);
console.log(steps.join('\n'));
