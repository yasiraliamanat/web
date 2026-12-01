import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const rootDir = import.meta.dirname || path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(rootDir, 'dist');
const publicDir = path.resolve(rootDir, 'public');

app.get('/ads.txt', (_req, res) => {
  const distAds = path.join(distDir, 'ads.txt');
  const publicAds = path.join(publicDir, 'ads.txt');
  const filePath = fs.existsSync(distAds) ? distAds : publicAds;
  const content = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf-8')
    : 'google.com, pub-2859182728126467, DIRECT, f08c47fec0942fa0';

  res.status(200).type('text/plain; charset=utf-8').send(content);
});

app.get(['/health', '/healthz', '/_ah/health'], (_req, res) => {
  res.status(200).send('ok');
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}
app.use(express.static(publicDir));

app.use((_req, res) => {
  const indexHtml = fs.existsSync(path.join(distDir, 'index.html'))
    ? path.join(distDir, 'index.html')
    : path.join(rootDir, 'index.html');
  res.sendFile(indexHtml);
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
