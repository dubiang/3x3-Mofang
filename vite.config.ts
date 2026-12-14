export default {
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
}
