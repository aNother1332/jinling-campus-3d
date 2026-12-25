const fs=require('fs'),bundle=require('esbuild').buildSync({entryPoints:['app.js'],bundle:true,minify:true,write:false}).outputFiles[0].text
fs.writeFileSync('docs/index.html',fs.readFileSync('template.html','utf8').replace('CODE',()=>bundle.replaceAll('</script','<\\/script')))
fs.appendFileSync('docs/index.html','\n<!--\n'+fs.readFileSync('node_modules/three/LICENSE','utf8')+'\n-->')

