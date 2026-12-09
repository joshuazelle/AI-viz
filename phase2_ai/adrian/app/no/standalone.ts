import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const output = new URL('./dist/', import.meta.url)
const page = readFileSync(new URL('index.html', output), 'utf8')
const assets = readdirSync(new URL('assets/', output))
const scripts = assets.filter(name => name.endsWith('.js'))
const styles = assets.filter(name => name.endsWith('.css'))
if (scripts.length !== 1 || styles.length !== 1) throw new Error('Expected one script and one stylesheet')
const scriptPath = scripts[0]!
const stylePath = styles[0]!
const scriptTag = `<script type="module" crossorigin src="./assets/${scriptPath}"></script>`
const styleTag = `<link rel="stylesheet" crossorigin href="./assets/${stylePath}">`
if (!page.includes(scriptTag) || !page.includes(styleTag)) throw new Error('Unexpected Vite HTML entry')
const script = readFileSync(new URL('assets/' + scriptPath, output), 'utf8')
const stylesText = readFileSync(new URL('assets/' + stylePath, output), 'utf8')
const licenses = ["archivo-license.txt", "space-license.txt"].map(name =>
  readFileSync(new URL('./src/fonts/' + name, import.meta.url), 'utf8'))
licenses.push(readFileSync(new URL("../node_modules/three/LICENSE", import.meta.url), "utf8"))
let standalone = page
  .replace(scriptTag, () => `<script type="module">\n${script.replaceAll(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace(styleTag, () => `<style>\n${stylesText}\n</style>`)
  .replace('</html>', () => `<!--\n${licenses.join('\n')}\n-->\n</html>`)
for (const name of assets.filter(name => name.endsWith('.svg'))) {
  const icon = readFileSync(new URL('assets/' + name, output)).toString('base64')
  standalone = standalone.replace(`href="./assets/${name}"`, `href="data:image/svg+xml;base64,${icon}"`)
}
if (standalone.includes('./assets/') || /url\(\s*["']?\.?\//i.test(stylesText)) {
  throw new Error('Standalone page still depends on a separate asset')
}
writeFileSync(new URL('Before no.html', output), standalone)
