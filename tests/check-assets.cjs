const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
for (const dir of ["extension", "extension-mi-phone"]) {
  const base = path.join(root, dir);
  for (const file of fs.readdirSync(base).filter(name => name.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(base, file), "utf8");
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    const duplicate = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)"/g)]
      .map(match => match[1]).filter(ref => !/^(?:https?:|mailto:|javascript:|data:)/.test(ref));
    const missing = refs.filter(ref => !fs.existsSync(path.join(base, ref)));
    console.log(`${dir}/${file} ids=${ids.length} dup=${duplicate.join(",") || "-"} missing=${missing.join(",") || "-"}`);
  }
}
