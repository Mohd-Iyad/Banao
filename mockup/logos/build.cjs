// Joins the logo SVGs into ../logo.js. Run: node mockup/logos/build.cjs
const fs=require("fs"),p=require("path"),rd=f=>fs.readFileSync(p.join(__dirname,f),"utf8").trim()
fs.writeFileSync(p.join(__dirname,"..","logo.js"),"// Made by logos/build.cjs from the SVG files beside it\nwindow.BanaoLogo="+JSON.stringify({color:rd("logo.svg"),mono:rd("logo-mono.svg")},null,1)+"\n")
