# Baseline fixtures

Copias congeladas de archivos de commits históricos usadas por `scripts/verify.js`, `scripts/test-adapter.js` y `scripts/test-api.js` para comparar contra un baseline aunque el historial Git no esté disponible (clones shallow, rebases, archivos movidos, etc.).

| Fixture | Origen | Usado por |
| --- | --- | --- |
| `397385c/src-i18n.js` | `git show 397385c:src/i18n.js` | `scripts/verify.js` (`checkI18n`) |
| `397385c/src-adapter.js` | `git show 397385c:src/adapter.js` | `scripts/test-adapter.js` (`loadBaselineMap`) |
| `2d06da3/src-api.js` | `git show 2d06da3:src/api.js` | `scripts/test-api.js` (`loadBaselineApi`) |

Los scripts leen primero el fixture local y solo hacen fallback a `git show` si el fixture no existe. El resumen de la suite indica `vs fixture <hash>` o `vs git <hash>` según la fuente.

## Regenerar un fixture

Solo es necesario si se cambia el commit baseline en el script correspondiente. Desde la raíz del repo:

```powershell
node -e "const {execFileSync}=require('child_process');const fs=require('fs');const path=require('path');const files=[['397385c','src/i18n.js','test/fixtures/baselines/397385c/src-i18n.js'],['397385c','src/adapter.js','test/fixtures/baselines/397385c/src-adapter.js'],['2d06da3','src/api.js','test/fixtures/baselines/2d06da3/src-api.js']];for(const [c,f,o] of files){const buf=execFileSync('git',['show',c+':'+f],{maxBuffer:50*1024*1024});fs.mkdirSync(path.dirname(o),{recursive:true});fs.writeFileSync(o,buf)}"
```

No editar estos archivos a mano ni formatearlos con Prettier: deben seguir siendo idénticos a la salida de `git show` (por eso `test/fixtures/baselines/` está en `.prettierignore`).
