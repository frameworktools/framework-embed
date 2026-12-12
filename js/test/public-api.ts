import { DATA_PLACES, RESULT_PLACES, matchArtifactUrl } from '@framework-cloud/embed';

const data: 3 = DATA_PLACES;
const results: 2 = RESULT_PLACES;
const match = matchArtifactUrl('https://framework.pub/go/abcd');
if (match?.type === 'go') {
    const url: string = match.url;
}
