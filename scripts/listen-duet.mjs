import { recordInBrowser } from './record.mjs';

const SECONDS = 96;
const [output = 'duet.wav'] = process.argv.slice(2);
await recordInBrowser('verify/duet-meeting.ts', 'recordDuet', [{ output, args: [SECONDS] }]);
console.log(output);
