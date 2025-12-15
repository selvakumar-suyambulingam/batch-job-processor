import { readFile } from 'fs/promises';

let data;

async function init () {
  const file = await readFile('./package.json');
  data = JSON.parse(file.toString());
}

export { init, data as default };
