import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,renameSync} from 'node:fs'
import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vite'

const wasmDir='node_modules/@mediapipe/tasks-vision/wasm'
const digest=createHash('sha256')
for(const file of [...readdirSync(wasmDir).map(name=>wasmDir+'/'+name),'public/vision/hand_landmarker.task','public/vision/face_landmarker.task'].sort())digest.update(readFileSync(file))
const release=digest.digest('hex').slice(0,16)

/**
 * Production builds serve the vision files from `vision/<release>/`. The release is a hash of the files'
 * content, so the URL changes exactly when the bytes do and the server can mark them `immutable`
 * (a returning visitor never even revalidates 11 MB). Dev keeps the plain `vision/` path.
 */
function hashedVision():Plugin{
  let outDir='dist'
  return {
    name:'li-hashed-vision',
    apply:'build',
    configResolved(c){outDir=c.build.outDir},
    closeBundle(){
      const out=outDir+'/vision'
      if(!existsSync(out))return
      const target=out+'/'+release
      mkdirSync(target,{recursive:true})
      for(const name of readdirSync(out))if(name!==release)renameSync(out+'/'+name,target+'/'+name)
    },
  }
}

export default defineConfig(({command})=>({
  define:{
    __VISION_RELEASE__:JSON.stringify(release),
    __VISION_BASE__:JSON.stringify(command==='build'?`vision/${release}/`:'vision/'),
  },
  // Relative base so the editor works from any path on any static host.
  base: './',
  plugins: [preact(),hashedVision()],
}))
