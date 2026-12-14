import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins:[{
    name:'offline-release',
    apply:'build',
    writeBundle({dir},bundle) {
      if(!dir) throw Error('Missing build directory')
      const files:Record<string,string>={}
      for(const path of [...Object.keys(bundle),...readdirSync('public')].sort()){
        const bytes=readFileSync(join(dir,path))
        files[path]='sha256-'+createHash('sha256').update(bytes).digest('base64')
      }
      const version=createHash('sha256').update(JSON.stringify(files)).digest('hex')
      writeFileSync(join(dir,'release.json'),JSON.stringify({version,files},null,2))
      writeFileSync(join(dir,'.nojekyll'),'')
    }
  }],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id:string) {
          if (id.includes('/node_modules/three/')) return 'three'
        }
      }
    }
  }
})
