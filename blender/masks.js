/* Dessine chaque symbole de app/app.js en noir et blanc : node masks.js <dossier> */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const out = process.argv[2];
  fs.mkdirSync(out, { recursive: true });
  const src = fs.readFileSync(path.join(__dirname, '../app/app.js'), 'utf8');
  const part = src.slice(src.search(/^const rotated|^function rotated/m), src.indexOf('/* Positions des points'));
  const LOGOS = new Function(`${part}; return LOGOS;`)();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  for (const [name, logo] of Object.entries(LOGOS)) {
    // Le symbole occupe 74 % de la face, comme dans l'application.
    await page.setContent(`<style>body{margin:0;background:#000;color:#fff}
      svg{position:absolute;left:13%;top:13%;width:74%;height:74%}
      .cut{fill:#000}.cut-s{fill:none;stroke:#000}</style>
      <svg viewBox="0 0 100 100" fill="currentColor">${logo.svg}</svg>`);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
  }
  fs.writeFileSync(path.join(out, 'names.json'), JSON.stringify(Object.keys(LOGOS)));
  await browser.close();
})();
