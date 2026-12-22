// Joins the logo SVGs into ../logo.js so the mockup can switch between them. Run: node mockup/logos/build.cjs
const fs=require('fs'),p=require('path'),rd=f=>fs.readFileSync(p.join(__dirname,f),'utf8').replace(/<\?xml.*?\?>|<!--[\s\S]*?-->/g,'').trim()
const L={};for(const k of['a','b','c'])L[k]={color:rd(k+'.svg'),mono:rd(k+'-mono.svg')}
fs.writeFileSync(p.join(__dirname,'..','logo.js'),'// Made by logos/build.cjs from the SVG files beside it\nwindow.BanaoLogos='+JSON.stringify(L,null,1)+'\n')
