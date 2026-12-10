import { ensureDemoUserAndSeed } from './seedDemo.js';

const info = await ensureDemoUserAndSeed();
console.log('Seeded Vamsha demo tree:', info);
