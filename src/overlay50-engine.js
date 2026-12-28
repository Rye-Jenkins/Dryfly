// Overlay50's graphics engine (graphic types, themes, palettes, animations), copied from Overlay50/index.html.
// To update: copy the <script id="lte-engine"> block from Overlay50 over everything below this line.
// One change of Dryfly's own, lost on that copy unless Overlay50 has it too: the pull quote's "width" and "lines"
// fields (a fixed box width, and a line count its text shrinks to fit), in the quote type below. And a theme's
// "pad" (a scale on every graphic's padding, 1 if unset) and "track" (pixels of letter spacing added to all its text),
// which Dryfly sets per graphic: the pad=… lines in each type's draw, and prep and wrap's setTrack.
(function(root){
"use strict";
var W=1920,H=1080,M=150,BASE=952;
function clamp(v,a,b){a=a===undefined?0:a;b=b===undefined?1:b;return Math.max(a,Math.min(b,v));}
var E={out:function(t){return 1-Math.pow(1-t,3);},inOut:function(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;},
  back:function(t){var c1=1.70158,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2);}};

var THEMES={
 network:{name:"Network",note:"Navy and red, square bars",f:{d:'"Barlow Condensed"',dw:700,b:'"Barlow"',bw:500,up:true},gf:["Barlow+Condensed:wght@700","Barlow:wght@500;600"],
  c:{main:["#0c2756","#173f86"],mainText:"#ffffff",alt:"#eef2f8",altText:"#0c2756",accent:"#d7192d",accentText:"#ffffff",sub:"#c9d6ee"},shape:"square",anim:"wipe",stripe:true,shadow:true},
 bulletin:{name:"Bulletin",note:"Urgent red, slanted cuts",f:{d:'"Anton"',dw:400,b:'"Archivo"',bw:600,up:true,ds:.95},gf:["Anton","Archivo:wght@600;700"],
  c:{main:"#121212",mainText:"#ffffff",alt:"#ffffff",altText:"#121212",accent:"#e10600",accentText:"#ffffff",sub:"#bdbdbd"},shape:"slant",anim:"wipe",shadow:true},
 paper:{name:"Paper",note:"Clean white, quiet type",f:{d:'"Figtree"',dw:700,b:'"Figtree"',bw:500,up:false},gf:["Figtree:wght@500;700"],
  c:{main:"rgba(255,255,255,0.97)",mainText:"#141414",alt:"rgba(20,20,20,0.9)",altText:"#ffffff",accent:"#141414",accentText:"#ffffff",sub:"#5a5a5a"},shape:"square",anim:"rise",shadow:true},
 glass:{name:"Glass",note:"Frosted panels, cyan edge",f:{d:'"Sora"',dw:600,b:'"Sora"',bw:400,up:false,ds:.92},gf:["Sora:wght@400;600"],
  c:{main:"rgba(12,18,30,0.66)",mainText:"#ffffff",alt:"rgba(255,255,255,0.16)",altText:"#d8f7ff",accent:"#38d6ff",accentText:"#04121a",sub:"#a9c3cf",stroke:"rgba(255,255,255,0.22)"},shape:"glass",anim:"fade",gap:8},
 stadium:{name:"Stadium",note:"Sports yellow, hard angles",f:{d:'"Teko"',dw:600,b:'"Barlow Semi Condensed"',bw:600,up:true,ds:1.25},gf:["Teko:wght@600","Barlow+Semi+Condensed:wght@600"],
  c:{main:"#141414",mainText:"#ffffff",alt:"#ffc400",altText:"#141414",accent:"#ffc400",accentText:"#141414",sub:"#d0d0d0"},shape:"slant",anim:"slide",lead:"chevrons",shadow:true},
 boardroom:{name:"Boardroom",note:"Slate and teal, corporate",f:{d:'"IBM Plex Sans"',dw:600,b:'"IBM Plex Sans"',bw:400,up:false,ds:.92},gf:["IBM+Plex+Sans:wght@400;600"],
  c:{main:"#22313f",mainText:"#ffffff",alt:"#e9eff2",altText:"#22313f",accent:"#14a39a",accentText:"#ffffff",sub:"#a8b8c5"},shape:"tab",anim:"wipe",stripe:true,shadow:true},
 neon:{name:"Neon Arena",note:"Esports glow, magenta and cyan",f:{d:'"Rajdhani"',dw:700,b:'"Rajdhani"',bw:600,up:true,ds:1.08,bs:1.12},gf:["Rajdhani:wght@600;700"],
  c:{main:"rgba(12,6,28,0.88)",mainText:"#ffffff",alt:"rgba(12,6,28,0.88)",altText:"#5ff6ff",accent:"#ff2bd6",accentText:"#ffffff",sub:"#5ff6ff",stroke:"#ff2bd6",glow:"rgba(255,43,214,0.85)"},shape:"slant",anim:"slide",gap:6,strokeW:3},
 vhs:{name:"VHS 1986",note:"Sunset gradient, scan lines",f:{d:'"Bungee"',dw:400,b:'"Space Mono"',bw:700,up:true,ds:.78,bs:.9},gf:["Bungee","Space+Mono:wght@400;700"],
  c:{main:["#ff3c8e","#ff9a3c"],mainText:"#ffffff",alt:"#1b0b38",altText:"#ffd36b",accent:"#36e2ff",accentText:"#1b0b38",sub:"#ffd36b"},shape:"square",anim:"slide",scan:true,lead:"sun"},
 documentary:{name:"Documentary",note:"Serif, soft and restrained",f:{d:'"Playfair Display"',dw:700,b:'"Source Sans 3"',bw:400,up:false,dfb:"serif"},gf:["Playfair+Display:wght@700","Source+Sans+3:wght@400;600"],
  c:{main:"rgba(14,12,10,0.55)",mainText:"#fbf6ec",alt:"none",altText:"#eadcc0",accent:"#c9a45c",accentText:"#14110c",sub:"#eadcc0"},shape:"square",anim:"fade",rule:true,textShadow:true},
 marquee:{name:"Marquee",note:"Theatre burgundy and gold",f:{d:'"Cinzel"',dw:700,b:'"Lato"',bw:400,up:true,ds:.9,dfb:"serif"},gf:["Cinzel:wght@700","Lato:wght@400;700"],
  c:{main:["#4a0d18","#701628"],mainText:"#f6e7c6",alt:"#d4af5f",altText:"#2a0710",accent:"#d4af5f",accentText:"#2a0710",sub:"#e8cf96",stroke:"#d4af5f"},shape:"tab",anim:"wipe",lead:"star",bulbs:true,shadow:true},
 pop:{name:"Weather Pop",note:"Friendly pills, bright blue",f:{d:'"Nunito"',dw:800,b:'"Nunito"',bw:700,up:false},gf:["Nunito:wght@700;800"],
  c:{main:"#1769ff",mainText:"#ffffff",alt:"#ffffff",altText:"#1769ff",accent:"#ff8a00",accentText:"#ffffff",sub:"#cfe0ff"},shape:"pill",anim:"pop",gap:8,shadow:true},
 duck:{name:"Rubber Duck",note:"Explain it to the duck. Quack.",f:{d:'"Fredoka"',dw:600,b:'"JetBrains Mono"',bw:500,up:false,bs:.9},gf:["Fredoka:wght@600","JetBrains+Mono:wght@500"],
  c:{main:"#1e1f29",mainText:"#fff8e1",alt:"#ffd23f",altText:"#1e1f29",accent:"#ff8c1a",accentText:"#1e1f29",sub:"#ffd23f",lead:"#2b2d3a"},shape:"round",anim:"pop",gap:6,lead:"duck",bubbles:true,subPrefix:"// ",cursor:true,sep:"   //   ",shadow:true},
 election:{name:"Election Night",note:"Results-desk red, white and blue",f:{d:'"Oswald"',dw:600,b:'"Source Sans 3"',bw:600,up:true},gf:["Oswald:wght@600","Source+Sans+3:wght@400;600"],
  c:{main:["#0a1f44","#12306b"],mainText:"#ffffff",alt:"#ffffff",altText:"#0a1f44",accent:"#c8102e",accentText:"#ffffff",sub:"#c3cee3"},shape:"square",anim:"wipe",lead:"star",edge:true,shadow:true},
 keynote:{name:"Keynote",note:"Black panels, gradient underline",f:{d:'"Manrope"',dw:800,b:'"Manrope"',bw:500,up:false,ds:.95},gf:["Manrope:wght@500;800"],
  c:{main:"rgba(10,10,12,0.9)",mainText:"#ffffff",alt:"rgba(10,10,12,0.9)",altText:"#b9bcc6",accent:["#7b5cff","#00d4ff"],accentText:"#ffffff",sub:"#b9bcc6"},shape:"round",anim:"rise",gap:4,edge:true},
 chalkboard:{name:"Chalkboard",note:"Classroom slate in a wood frame",f:{d:'"Kalam"',dw:700,b:'"Patrick Hand"',bw:400,up:false,bs:1.1},gf:["Kalam:wght@700","Patrick+Hand"],
  c:{main:"#2f4a3a",mainText:"#f4f1e8",alt:"#f4f1e8",altText:"#2f4a3a",accent:"#f6d55c",accentText:"#2f4a3a",sub:"#cfd8cc",stroke:"#8a5a33"},strokeW:7,shape:"square",anim:"fade",chalk:true,gap:4,shadow:true},
 comic:{name:"Comic",note:"Halftone dots and heavy ink",f:{d:'"Bangers"',dw:400,b:'"Comic Neue"',bw:700,up:true,ds:1.05},gf:["Bangers","Comic+Neue:wght@700"],
  c:{main:"#ffe600",mainText:"#111111",alt:"#ffffff",altText:"#111111",accent:"#ff2e3f",accentText:"#ffffff",sub:"#333333",stroke:"#111111"},strokeW:5,shape:"slant",anim:"pop",hard:"#111111",halftone:true,gap:10},
 brutal:{name:"Brutal",note:"Thick borders, hard shadows",f:{d:'"Archivo Black"',dw:400,b:'"Archivo"',bw:600,up:true,ds:.9},gf:["Archivo+Black","Archivo:wght@600;700"],
  c:{main:"#ff5c39",mainText:"#111111",alt:"#ffffff",altText:"#111111",accent:"#111111",accentText:"#ffffff",sub:"#111111",stroke:"#111111"},strokeW:5,shape:"square",anim:"rise",hard:"#111111",gap:12},
 pixel:{name:"8-Bit",note:"Pixel corners and arcade type",f:{d:'"Press Start 2P"',dw:400,b:'"VT323"',bw:400,up:true,ds:.56,bs:1.35},gf:["Press+Start+2P","VT323"],
  c:{main:"#1a1c2c",mainText:"#ffffff",alt:"#41a6f6",altText:"#1a1c2c",accent:"#ef7d57",accentText:"#1a1c2c",sub:"#94b0c2",stroke:"#f4f4f4"},strokeW:4,shape:"pixel",anim:"steps",gap:6},
 gala:{name:"Gala",note:"Black tie, champagne hairlines",f:{d:'"Cormorant Garamond"',dw:600,b:'"Jost"',bw:400,up:false,ds:1.12,dfb:"serif"},gf:["Cormorant+Garamond:wght@600","Jost:wght@400;500"],
  c:{main:"rgba(8,8,10,0.82)",mainText:"#f3e6c8",alt:"none",altText:"#e3d2ab",accent:"#cdb27a",accentText:"#0b0b0c",sub:"#cdb98f",inset:"#cdb27a"},shape:"square",anim:"fade",rule:true,subUp:true,subTrack:3,textShadow:true},
 sanctuary:{name:"Sanctuary",note:"Soft light for worship and ceremonies",f:{d:'"Quicksand"',dw:700,b:'"Quicksand"',bw:500,up:false},gf:["Quicksand:wght@500;700"],
  c:{main:["rgba(255,250,240,0.93)","rgba(255,236,214,0.93)"],mainText:"#4a3b2c",alt:"rgba(74,59,44,0.86)",altText:"#fff6ea",accent:"#d9a066",accentText:"#ffffff",sub:"#8a7360"},shape:"glass",anim:"fade",gap:8,shadow:true},
 onair:{name:"On Air",note:"Podcast studio with a live waveform",f:{d:'"Lexend"',dw:700,b:'"Lexend"',bw:400,up:false,ds:.95},gf:["Lexend:wght@400;700"],
  c:{main:"#16161d",mainText:"#ffffff",alt:"#f2f2f5",altText:"#16161d",accent:"#ff4757",accentText:"#ffffff",sub:"#a3a3b2"},shape:"pill",anim:"slide",gap:6,lead:"wave",shadow:true},
 blueprint:{name:"Blueprint",note:"Engineering grid and mono type",f:{d:'"Share Tech Mono"',dw:400,b:'"Share Tech Mono"',bw:400,up:true,ds:1.02},gf:["Share+Tech+Mono"],
  c:{main:"#123a6b",mainText:"#ffffff",alt:"#e8f1fb",altText:"#123a6b",accent:"#ffffff",accentText:"#123a6b",sub:"#a9c6ea",stroke:"rgba(255,255,255,0.7)"},strokeW:2,shape:"square",anim:"wipe",grid:true,subUp:true,subTrack:1,gap:4},
 interstate:{name:"Interstate",note:"Highway guide-sign green",f:{d:'"Overpass"',dw:800,b:'"Overpass"',bw:600,up:false},gf:["Overpass:wght@600;800"],
  c:{main:"#00703c",mainText:"#ffffff",alt:"#00703c",altText:"#ffffff",accent:"#1d4f9c",accentText:"#ffffff",sub:"#d7eedf",inset:"#ffffff"},shape:"round",anim:"rise",gap:8,shadow:true},
 departures:{name:"Departures",note:"Split-flap board, amber letters",f:{d:'"IBM Plex Mono"',dw:700,b:'"IBM Plex Mono"',bw:500,up:true,ds:.92},gf:["IBM+Plex+Mono:wght@500;700"],
  c:{main:"#141414",mainText:"#ffd23a",alt:"#232323",altText:"#f2f2f2",accent:"#ffd23a",accentText:"#141414",sub:"#9a9a9a"},shape:"square",anim:"flip",flap:true,subUp:true,gap:4,shadow:true}
};
var CATS={news:["network","bulletin","election","documentary","pop","onair"],sports:["stadium","neon","pixel"],business:["paper","glass","boardroom","keynote","blueprint"],stage:["marquee","gala","sanctuary","chalkboard"],playful:["duck","vhs","comic","brutal","interstate","departures"]};
var THEME_ORDER=[];Object.keys(CATS).forEach(function(k){CATS[k].forEach(function(id){THEMES[id].cat=k;THEME_ORDER.push(id);});});
/* Color schemes per theme. The first entry is the theme's own palette. */
var PALS={
 network:[{n:"Navy"},{n:"Crimson",c:{main:["#5c0a14","#8c1222"],alt:"#f6eeee",altText:"#5c0a14",accent:"#f2b705",accentText:"#2a1a00",sub:"#f0cfd3"}},{n:"Forest",c:{main:["#0d3b2e","#145a45"],alt:"#eef6f2",altText:"#0d3b2e",accent:"#e8a33d",accentText:"#2a1600",sub:"#c8e3d8"}},{n:"Charcoal",c:{main:["#1c1f24","#2c3138"],alt:"#f0f1f3",altText:"#1c1f24",accent:"#00a3e0",sub:"#c4c9d1"}}],
 bulletin:[{n:"Red alert"},{n:"Blue alert",c:{accent:"#0057ff"}},{n:"Amber",c:{accent:"#ffb000",accentText:"#121212"}},{n:"Inverse",c:{main:"#ffffff",mainText:"#121212",alt:"#121212",altText:"#ffffff",sub:"#555555"}}],
 paper:[{n:"White"},{n:"Ivory",c:{main:"rgba(250,246,236,0.97)",mainText:"#2b2116",alt:"rgba(43,33,22,0.9)",accent:"#2b2116",sub:"#6e5f4c"}},{n:"Ink",c:{main:"rgba(18,18,20,0.95)",mainText:"#ffffff",alt:"rgba(255,255,255,0.95)",altText:"#121214",accent:"#ffffff",accentText:"#121214",sub:"#a6a6ad"}},{n:"Mint",c:{main:"rgba(240,250,246,0.97)",mainText:"#0f3d33",alt:"#0f3d33",altText:"#eafaf4",accent:"#0f3d33",sub:"#4c7a6e"}}],
 glass:[{n:"Cyan"},{n:"Violet",c:{accent:"#b18cff",accentText:"#160a2e",altText:"#ece2ff"}},{n:"Ember",c:{accent:"#ff9248",accentText:"#2a1100",altText:"#ffe6d4"}},{n:"Frost",c:{main:"rgba(255,255,255,0.6)",mainText:"#0e1726",alt:"rgba(14,23,38,0.6)",altText:"#ffffff",accent:"#0e1726",accentText:"#ffffff",sub:"#33435c",stroke:"rgba(255,255,255,0.6)"}}],
 stadium:[{n:"Gold"},{n:"Home red",c:{alt:"#e4002b",altText:"#ffffff",accent:"#e4002b",accentText:"#ffffff"}},{n:"Away blue",c:{alt:"#0077c8",altText:"#ffffff",accent:"#0077c8",accentText:"#ffffff"}},{n:"Orange",c:{alt:"#ff6a13",accent:"#ff6a13"}}],
 boardroom:[{n:"Teal"},{n:"Navy and gold",c:{main:"#14213d",accent:"#fca311",accentText:"#14213d",alt:"#eef1f6",altText:"#14213d",sub:"#a9b4c9"}},{n:"Plum",c:{main:"#3b1f3f",accent:"#e07a5f",alt:"#f4eef4",altText:"#3b1f3f",sub:"#c7b2c9"}},{n:"Light",c:{main:"#f4f6f8",mainText:"#22313f",alt:"#22313f",altText:"#ffffff",sub:"#5d6d7c"}}],
 neon:[{n:"Magenta"},{n:"Cyber cyan",c:{accent:"#00f0ff",accentText:"#04121a",stroke:"#00f0ff",glow:"rgba(0,240,255,0.85)",altText:"#ff3df2",sub:"#ff3df2"}},{n:"Toxic",c:{accent:"#b6ff00",accentText:"#0b1400",stroke:"#b6ff00",glow:"rgba(182,255,0,0.8)",altText:"#ffffff",sub:"#d6ff7a"}},{n:"Laser red",c:{accent:"#ff2a2a",stroke:"#ff2a2a",glow:"rgba(255,42,42,0.85)",altText:"#ffb3b3",sub:"#ffb3b3"}}],
 vhs:[{n:"Sunset"},{n:"Miami",c:{main:["#00c2c7","#ff4fa3"],alt:"#14092e",altText:"#7ff7ff",accent:"#ffe45c",accentText:"#14092e",sub:"#7ff7ff"}},{n:"Synth",c:{main:["#5b2a86","#c83c96"],alt:"#0c0820",altText:"#ff9de2",accent:"#ff9de2",accentText:"#0c0820",sub:"#ff9de2"}},{n:"Arcade",c:{main:["#ff5f1f","#ffc21f"],mainText:"#1b0b38",altText:"#5ff6ff",sub:"#5ff6ff"}}],
 documentary:[{n:"Warm"},{n:"Cool",c:{main:"rgba(10,14,20,0.55)",mainText:"#eef4fa",altText:"#c8d8e8",accent:"#8fb4d9",sub:"#c8d8e8"}},{n:"Noir",c:{main:"rgba(0,0,0,0.7)",mainText:"#ffffff",altText:"#bdbdbd",accent:"#ffffff",sub:"#bdbdbd"}},{n:"Sage",c:{main:"rgba(16,22,16,0.55)",mainText:"#f1f5ea",altText:"#d3dec4",accent:"#a7c48a",sub:"#d3dec4"}}],
 marquee:[{n:"Burgundy"},{n:"Emerald",c:{main:["#0b3b2c","#11563f"]}},{n:"Midnight",c:{main:["#0f1a3d","#1c2b5e"]}},{n:"Black velvet",c:{main:["#111111","#262626"]}}],
 pop:[{n:"Blue"},{n:"Sunshine",c:{main:"#ffb703",mainText:"#2a1b00",altText:"#b35c00",accent:"#219ebc",sub:"#5a3d00"}},{n:"Coral",c:{main:"#ff5d73",altText:"#d42e47",accent:"#3a86ff",sub:"#ffe1e6"}},{n:"Grape",c:{main:"#7b2ff7",altText:"#7b2ff7",accent:"#ffbe0b",accentText:"#2a1b00",sub:"#e3d4ff"}}],
 duck:[{n:"Night shift"},{n:"Bath time",c:{main:"#e9f6ff",mainText:"#14324a",accent:"#ff8c1a",lead:"#bfe4ff",sub:"#2b6a9a"}},{n:"Light mode",c:{main:"#fdfaf2",mainText:"#2b2b33",alt:"#2b2b33",altText:"#ffd23f",lead:"#ffe9a8",sub:"#7a6a40"}},{n:"Terminal",c:{main:"#0d1b0f",mainText:"#c8ffcf",lead:"#132a17",accent:"#33ff66",accentText:"#062b0f"}}],
 election:[{n:"Classic"},{n:"Red wave",c:{main:["#7a0c1c","#a3142a"],accent:"#0a1f44",altText:"#7a0c1c",sub:"#f0c8cf"}},{n:"Blue wave",c:{main:["#0a3d91","#1456c4"],altText:"#0a3d91"}},{n:"Neutral",c:{main:["#3d3d45","#55555f"],accent:"#d4a017",accentText:"#1a1400",altText:"#3d3d45",sub:"#d0d0d6"}}],
 keynote:[{n:"Aurora"},{n:"Sunrise",c:{accent:["#ff7a18","#ff3d77"]}},{n:"Mono",c:{accent:["#ffffff","#9a9aa3"],accentText:"#0a0a0c"}},{n:"Daylight",c:{main:"rgba(250,250,252,0.95)",mainText:"#0a0a0c",alt:"rgba(250,250,252,0.95)",altText:"#55565f",sub:"#55565f"}}],
 chalkboard:[{n:"Green slate"},{n:"Black slate",c:{main:"#25282b",altText:"#25282b"}},{n:"Blue slate",c:{main:"#243b55",altText:"#243b55"}},{n:"Whiteboard",c:{main:"#f7f7f4",mainText:"#1f3b73",alt:"#1f3b73",altText:"#f7f7f4",accent:"#d7263d",accentText:"#ffffff",sub:"#55657f",stroke:"#b8bcc2"}}],
 comic:[{n:"Pow yellow"},{n:"Hero blue",c:{main:"#2b6cff",mainText:"#ffffff",accent:"#ffe600",accentText:"#111111",sub:"#dce6ff"}},{n:"Villain",c:{main:"#7d2fd0",mainText:"#ffffff",accent:"#a4ff00",accentText:"#111111",sub:"#e6d6fa"}},{n:"Retro print",c:{main:"#f3e2c0",accent:"#2b8a8a"}}],
 brutal:[{n:"Orange"},{n:"Electric",c:{main:"#3d5afe",mainText:"#ffffff",sub:"#ffffff"}},{n:"Lime",c:{main:"#c6f432"}},{n:"Pink",c:{main:"#ff8fd1"}}],
 pixel:[{n:"Night"},{n:"Overworld",c:{main:"#257179",alt:"#ffcd75",accent:"#b13e53",accentText:"#ffffff",sub:"#a7f070"}},{n:"Handheld",c:{main:"#306230",mainText:"#9bbc0f",alt:"#9bbc0f",altText:"#0f380f",accent:"#8bac0f",accentText:"#0f380f",sub:"#8bac0f",stroke:"#0f380f"}},{n:"Lava",c:{main:"#29061b",alt:"#ff9f1c",accent:"#ff4d4d",accentText:"#ffffff",sub:"#ffb3a1"}}],
 gala:[{n:"Champagne"},{n:"Silver",c:{mainText:"#eef0f3",altText:"#d3d8de",accent:"#c9ced6",inset:"#c9ced6",sub:"#b9c0c9"}},{n:"Rose gold",c:{mainText:"#f7e1dc",altText:"#efc2b7",accent:"#e0a090",inset:"#e0a090",sub:"#e2a99c"}},{n:"Ivory",c:{main:"rgba(250,247,240,0.92)",mainText:"#2a2418",alt:"rgba(250,247,240,0.92)",altText:"#2a2418",accent:"#a88843",inset:"#a88843",sub:"#6b5a33"}}],
 sanctuary:[{n:"Dawn"},{n:"Lavender",c:{main:["rgba(246,243,255,0.93)","rgba(230,222,255,0.93)"],mainText:"#3b3360",alt:"rgba(59,51,96,0.86)",accent:"#9b8ce0",sub:"#6f6699"}},{n:"Sage",c:{main:["rgba(244,249,242,0.93)","rgba(224,238,220,0.93)"],mainText:"#2f4a35",alt:"rgba(47,74,53,0.86)",accent:"#7fa97b",sub:"#5e7a62"}},{n:"Evening",c:{main:["rgba(28,30,48,0.88)","rgba(48,40,70,0.88)"],mainText:"#fff4e6",alt:"rgba(255,244,230,0.9)",altText:"#2a2438",accent:"#e8b86d",accentText:"#2a2438",sub:"#cbbfd8"}}],
 onair:[{n:"Red light"},{n:"Studio blue",c:{accent:"#2e86ff"}},{n:"Mustard",c:{accent:"#ffb400",accentText:"#16161d"}},{n:"Light",c:{main:"#f7f7fa",mainText:"#16161d",alt:"#16161d",altText:"#ffffff",sub:"#5c5c6b"}}],
 blueprint:[{n:"Blueprint"},{n:"Graphite",c:{main:"#2a2d33",alt:"#eceef1",altText:"#2a2d33",accentText:"#2a2d33",sub:"#b4b9c2"}},{n:"Redline",c:{main:"#7a1b1b",alt:"#f8eded",altText:"#7a1b1b",accentText:"#7a1b1b",sub:"#efb9b9"}},{n:"Vellum",c:{main:"#f1f5fa",mainText:"#123a6b",alt:"#123a6b",altText:"#ffffff",accent:"#123a6b",accentText:"#ffffff",sub:"#4a6a93",stroke:"rgba(18,58,107,0.6)"}}],
 interstate:[{n:"Guide green"},{n:"Route blue",c:{main:"#1d4f9c",alt:"#1d4f9c",accent:"#c8102e",sub:"#d6e2f5"}},{n:"Work zone",c:{main:"#ff7a00",mainText:"#111111",alt:"#ff7a00",altText:"#111111",inset:"#111111",accent:"#111111",accentText:"#ff7a00",sub:"#2a1600"}},{n:"Scenic brown",c:{main:"#6b4423",alt:"#6b4423",accent:"#00703c",sub:"#ead9c6"}}],
 departures:[{n:"Amber"},{n:"Green board",c:{mainText:"#7dff9b",accent:"#7dff9b",sub:"#8fbf98"}},{n:"White board",c:{mainText:"#f4f4f4",accent:"#f4f4f4",sub:"#9a9a9a"}},{n:"Navy board",c:{main:"#0f1c33",alt:"#1a2a47"}}]
};
Object.keys(PALS).forEach(function(id){THEMES[id].pals=PALS[id];});

/* ---------- colour helpers ---------- */
function solid(col){return Array.isArray(col)?col[0]:col;}
function parseCol(s){s=String(s||"").trim();var m;
  if((m=s.match(/^#([0-9a-f]{3})$/i)))return [parseInt(m[1][0]+m[1][0],16),parseInt(m[1][1]+m[1][1],16),parseInt(m[1][2]+m[1][2],16),1];
  if((m=s.match(/^#([0-9a-f]{6})$/i)))return [parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4,6),16),1];
  if((m=s.match(/rgba?\(([^)]+)\)/i))){var p=m[1].split(",").map(function(v){return parseFloat(v);});return [p[0],p[1],p[2],p[3]===undefined?1:p[3]];}
  return [0,0,0,1];}
function hex(c){return "#"+c.slice(0,3).map(function(v){return ("0"+Math.round(clamp(v,0,255)).toString(16)).slice(-2);}).join("");}
function rgba(h,a){var c=parseCol(h);return "rgba("+c[0]+","+c[1]+","+c[2]+","+(+a).toFixed(2)+")";}
function lum(h){var c=parseCol(h).slice(0,3).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*c[0]+.7152*c[1]+.0722*c[2];}
function ink(h){return lum(h)>.36?"#121212":"#ffffff";}
function mix(a,b,t){var x=parseCol(a),y=parseCol(b);return hex([x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t,x[2]+(y[2]-x[2])*t]);}
function palColors(id,idx){var th=THEMES[id]||THEMES.network,p=(th.pals||[])[idx]||{};return Object.assign({},th.c,p.c||{});}
function resolveTheme(cfg){
  var base=THEMES[cfg.theme]||THEMES.network,idx=typeof cfg.palette==="number"?cfg.palette:0,c=palColors(cfg.theme,idx),cu=cfg.custom;
  if(cu&&cu.main){var op=cu.opacity==null?1:clamp(+cu.opacity,.2,1),old=c;c=Object.assign({},old);
    c.main=rgba(cu.main,op);c.mainText=ink(cu.main);c.sub=mix(c.mainText,cu.main,.3);
    if(old.alt!=="none"){c.alt=rgba(cu.alt,op);c.altText=ink(cu.alt);}
    c.accent=cu.accent;c.accentText=ink(cu.accent);
    if(old.lead)c.lead=mix(cu.main,ink(cu.main),.1);
    if(old.stroke&&solid(old.stroke)===solid(old.accent))c.stroke=cu.accent;
    if(old.inset&&old.inset===solid(old.accent))c.inset=cu.accent;
    if(old.glow)c.glow=rgba(cu.accent,.85);}
  return Object.assign({},base,{c:c});
}

/* ---------- drawing primitives ---------- */
function rr(ctx,x,y,w,h,r){r=Math.max(0,Math.min(r,h/2,w/2));ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function shapePath(ctx,x,y,w,h,shape){
  ctx.beginPath();
  if(shape==="slant"){var k=Math.min(h*.34,w*.4);ctx.moveTo(x,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-k,y+h);ctx.lineTo(x,y+h);ctx.closePath();}
  else if(shape==="round")rr(ctx,x,y,w,h,Math.min(h*.22,16));
  else if(shape==="glass")rr(ctx,x,y,w,h,Math.min(h*.3,20));
  else if(shape==="pill")rr(ctx,x,y,w,h,h/2);
  else if(shape==="tab"){var c=Math.min(h*.32,20,w*.3);ctx.moveTo(x,y);ctx.lineTo(x+w-c,y);ctx.lineTo(x+w,y+c);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();}
  else if(shape==="pixel"){var u=Math.max(2,Math.min(h*.09,8)),R=x+w,B=y+h;
    var pts=[[x+2*u,y],[R-2*u,y],[R-2*u,y+u],[R-u,y+u],[R-u,y+2*u],[R,y+2*u],[R,B-2*u],[R-u,B-2*u],[R-u,B-u],[R-2*u,B-u],[R-2*u,B],[x+2*u,B],[x+2*u,B-u],[x+u,B-u],[x+u,B-2*u],[x,B-2*u],[x,y+2*u],[x+u,y+2*u],[x+u,y+u],[x+2*u,y+u]];
    ctx.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();}
  else ctx.rect(x,y,w,h);
}
function hash(n){var s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s);}
function texture(ctx,th,b){
  if(th.halftone){ctx.fillStyle="rgba(0,0,0,0.12)";for(var yy=b.y+6;yy<b.y+b.h;yy+=12)for(var xx=b.x+6+((yy/12)%2)*6;xx<b.x+b.w;xx+=12){var r=1+3.2*((xx-b.x)/b.w);ctx.beginPath();ctx.arc(xx,yy,r,0,Math.PI*2);ctx.fill();}}
  if(th.chalk){ctx.fillStyle="rgba(255,255,255,0.07)";var n=Math.floor(b.w*b.h/900);for(var i=0;i<n;i++){ctx.fillRect(b.x+hash(i+b.x)*b.w,b.y+hash(i*3.1+b.y)*b.h,2+hash(i*7)*5,1.5);}
    var g=ctx.createLinearGradient(b.x,b.y,b.x+b.w,b.y+b.h);g.addColorStop(0,"rgba(255,255,255,0.06)");g.addColorStop(1,"rgba(255,255,255,0)");ctx.fillStyle=g;ctx.fillRect(b.x,b.y,b.w,b.h);}
  if(th.grid){var gc=parseCol(th.c.mainText);for(var gx=b.x;gx<b.x+b.w;gx+=24){ctx.fillStyle="rgba("+gc[0]+","+gc[1]+","+gc[2]+","+(Math.round((gx-b.x)/24)%5===0?.22:.09)+")";ctx.fillRect(gx,b.y,1,b.h);}
    for(var gy=b.y;gy<b.y+b.h;gy+=24){ctx.fillStyle="rgba("+gc[0]+","+gc[1]+","+gc[2]+","+(Math.round((gy-b.y)/24)%5===0?.22:.09)+")";ctx.fillRect(b.x,gy,b.w,1);}}
  if(th.flap){ctx.fillStyle="rgba(255,255,255,0.05)";ctx.fillRect(b.x,b.y,b.w,b.h/2);for(var fx=b.x+46;fx<b.x+b.w;fx+=46){ctx.fillStyle="rgba(0,0,0,0.45)";ctx.fillRect(fx,b.y,2,b.h);}
    ctx.fillStyle="rgba(0,0,0,0.7)";ctx.fillRect(b.x,b.y+b.h/2-1.5,b.w,3);}
  if(th.scan){ctx.fillStyle="rgba(0,0,0,0.13)";for(var sy=b.y;sy<b.y+b.h;sy+=5)ctx.fillRect(b.x,sy,b.w,2);}
}
function slantPad(th,h){return th.shape==="slant"?h*.34:0;}
function leadShape(th){return (th.shape==="pill"||th.shape==="round"||th.shape==="glass")?th.shape:"square";}
function paint(ctx,th,b,role,o){
  o=o||{};var col=th.c[role]||(role==="lead"?th.c.accent:null);if(!col||col==="none")return;
  var shape=o.shape||th.shape;
  ctx.save();
  if(th.hard&&!o.flat){var ho=Math.max(6,Math.min(10,b.h*.1));shapePath(ctx,b.x+ho,b.y+ho,b.w,b.h,shape);ctx.fillStyle=th.hard;ctx.fill();}
  shapePath(ctx,b.x,b.y,b.w,b.h,shape);
  var fs=col;if(Array.isArray(col)){var g=ctx.createLinearGradient(b.x,b.y,b.x+b.w,b.y+b.h);g.addColorStop(0,col[0]);g.addColorStop(1,col[1]);fs=g;}
  if(!o.flat&&!th.hard){if(th.c.glow&&role!=="accent"){ctx.shadowColor=th.c.glow;ctx.shadowBlur=26;}else if(th.shadow){ctx.shadowColor="rgba(0,0,0,0.32)";ctx.shadowBlur=22;ctx.shadowOffsetY=6;}}
  ctx.fillStyle=fs;ctx.fill();
  ctx.shadowColor="rgba(0,0,0,0)";ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  var stroke=th.c.stroke&&!o.flat&&role!=="accent";
  if(!o.flat){ctx.save();ctx.clip();
    if(shape==="glass"){var g2=ctx.createLinearGradient(0,b.y,0,b.y+b.h);g2.addColorStop(0,"rgba(255,255,255,0.20)");g2.addColorStop(.55,"rgba(255,255,255,0)");ctx.fillStyle=g2;ctx.fillRect(b.x,b.y,b.w,b.h);}
    texture(ctx,th,b);
    if(th.edge&&role==="main"){var ac=th.c.accent,eg=ac;if(Array.isArray(ac)){eg=ctx.createLinearGradient(b.x,0,b.x+b.w,0);eg.addColorStop(0,ac[0]);eg.addColorStop(1,ac[1]);}ctx.fillStyle=eg;ctx.fillRect(b.x,b.y+b.h-6,b.w,6);}
    ctx.restore();}
  if(stroke){shapePath(ctx,b.x,b.y,b.w,b.h,shape);ctx.lineWidth=th.strokeW||2;ctx.strokeStyle=th.c.stroke;ctx.stroke();}
  if(th.c.inset&&!o.flat&&role!=="accent"&&b.w>24&&b.h>24){shapePath(ctx,b.x+6,b.y+6,b.w-12,b.h-12,shape);ctx.lineWidth=th.insetW||2.5;ctx.strokeStyle=th.c.inset;ctx.stroke();}
  ctx.restore();
}
function fnt(th,k,size,weight){var f=th.f,d=k==="d",sc=d?(f.ds||1):(f.bs||1);return (weight||(d?f.dw:f.bw))+" "+(size*sc).toFixed(1)+"px "+(d?f.d:f.b)+", "+(d?(f.dfb||"sans-serif"):(f.bfb||"sans-serif"));}
function setTrack(ctx,px){if("letterSpacing" in ctx)ctx.letterSpacing=(px||0)+"px";}
function prep(ctx,th,s,o){
  var up=o.up!==undefined?o.up:(o.k==="d"?th.f.up:(o.role==="sub"&&!!th.subUp));var str=up?String(s).toUpperCase():String(s);var size=o.size;
  ctx.font=fnt(th,o.k,size,o.weight);setTrack(ctx,(o.track!==undefined?o.track:(o.role==="sub"?th.subTrack:0))+(th.track||0));var w=ctx.measureText(str).width;
  if(o.maxW&&w>o.maxW){size=size*o.maxW/w;ctx.font=fnt(th,o.k,size,o.weight);w=ctx.measureText(str).width;}
  return {str:str,w:w,size:size};
}
function measure(ctx,th,s,o){if(!s)return 0;ctx.save();var r=prep(ctx,th,s,o);ctx.restore();return r.w;}
function drawText(ctx,th,s,x,cy,o){
  if(!s)return 0;ctx.save();var r=prep(ctx,th,s,o);var m=ctx.measureText("H");var cap=m.actualBoundingBoxAscent||r.size*.7;
  ctx.textAlign=o.align||"left";ctx.textBaseline="alphabetic";ctx.fillStyle=o.color||"#fff";
  if(th.textShadow){ctx.shadowColor="rgba(0,0,0,0.65)";ctx.shadowBlur=14;ctx.shadowOffsetY=2;}
  else if(th.c.glow&&o.glow){ctx.shadowColor=th.c.glow;ctx.shadowBlur=14;}
  ctx.fillText(r.str,x,cy+cap/2);ctx.restore();return r.w;
}
function wrap(ctx,th,text,o,maxW,maxLines){
  ctx.save();ctx.font=fnt(th,o.k,o.size,o.weight);setTrack(ctx,(o.track||0)+(th.track||0));
  var words=String(text).split(/\s+/).filter(Boolean),lines=[],cur="";
  for(var i=0;i<words.length;i++){var t=cur?cur+" "+words[i]:words[i];if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=words[i];}else cur=t;}
  if(cur)lines.push(cur);
  if(lines.length>maxLines){lines.length=maxLines;lines[maxLines-1]=lines[maxLines-1].replace(/\s*\S*$/,"")+"…";}
  var widths=lines.map(function(l){return ctx.measureText(l).width;});ctx.restore();return {lines:lines,widths:widths};
}

/* ---------- animation ---------- */
function reveal(ctx,th,s,b,dir,fn){
  if(s<=0)return;ctx.save();var a=th.anim;
  if(s<1){
    if(a==="steps"){s=Math.ceil(s*6)/6;a="wipe";}
    if(a==="flip"){var fe=E.out(s),fy=b.y+b.h/2;ctx.translate(0,fy);ctx.scale(1,Math.max(.001,fe));ctx.translate(0,-fy);ctx.globalAlpha*=clamp(s*3);}
    else if(a==="wipe"){var ww=(b.w+60)*E.out(s);ctx.beginPath();if(dir<0)ctx.rect(b.x+b.w+30-ww,b.y-90,ww,b.h+180);else ctx.rect(b.x-30,b.y-90,ww,b.h+180);ctx.clip();}
    else if(a==="slide"){ctx.translate(-dir*(1-E.out(s))*180,0);ctx.globalAlpha*=clamp(s*2.2);}
    else if(a==="fade"){ctx.globalAlpha*=E.inOut(s);ctx.translate(0,(1-E.out(s))*14);}
    else if(a==="rise"){ctx.translate(0,(1-E.out(s))*36);ctx.globalAlpha*=clamp(s*1.6);}
    else if(a==="pop"){var e=E.back(s),cx=b.x+b.w/2,cy=b.y+b.h/2,sc=.55+.45*e;ctx.translate(cx,cy);ctx.scale(sc,sc);ctx.translate(-cx,-cy);ctx.globalAlpha*=clamp(s*2.5);}
  }
  fn();ctx.restore();
}
function textIn(ctx,s,fn){if(s<=0)return;ctx.save();if(s<1){var e=E.out(s);ctx.globalAlpha*=e;ctx.translate(0,(1-e)*16);}fn();ctx.restore();}
function bar(ctx,th,A,s,b,role,o){o=o||{};reveal(ctx,th,s,b,A.dir,function(){paint(ctx,th,b,role,o);if(o.after)o.after();});}
function T(ctx,th,s,str,x,cy,o){textIn(ctx,s,function(){drawText(ctx,th,str,x,cy,o);});}
function subT(ctx,th,A,s,str,x,cy,o){o.role="sub";textIn(ctx,s,function(){var w=drawText(ctx,th,str,x,cy,o);
  if(th.cursor&&Math.floor(A.time*1.8)%2===0){var h=o.size*.7;ctx.fillStyle=o.color;ctx.fillRect(x+w+6,cy-h/2,o.size*.42,h);}});}
function stg(p,i,n,k){k=k||.16;return clamp(p*(1+k*n)-k*i);}
function alignX(al,w){return al==="right"?W-M-w:al==="center"?(W-w)/2:M;}
function alignBug(al,w){return al==="right"?W-96-w:96;}

/* ---------- theme ornaments ---------- */
function drawDuck(ctx,cx,cy,s){
  var u=s/100;ctx.save();ctx.translate(cx,cy);ctx.fillStyle="#ffd23f";
  ctx.beginPath();ctx.ellipse(-6*u,16*u,36*u,22*u,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(-36*u,10*u);ctx.quadraticCurveTo(-50*u,-8*u,-40*u,-10*u);ctx.quadraticCurveTo(-30*u,2*u,-24*u,4*u);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.arc(12*u,-14*u,19*u,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#ff8c1a";ctx.beginPath();ctx.moveTo(26*u,-16*u);ctx.quadraticCurveTo(44*u,-14*u,42*u,-6*u);ctx.quadraticCurveTo(34*u,-2*u,26*u,-6*u);ctx.closePath();ctx.fill();
  ctx.fillStyle="#1e1f29";ctx.beginPath();ctx.arc(16*u,-19*u,3.6*u,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#ffffff";ctx.beginPath();ctx.arc(17.2*u,-20.2*u,1.2*u,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="rgba(214,150,0,0.75)";ctx.lineWidth=3.2*u;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-22*u,10*u);ctx.quadraticCurveTo(-6*u,26*u,12*u,12*u);ctx.stroke();
  ctx.fillStyle="rgba(255,255,255,0.35)";ctx.beginPath();ctx.ellipse(6*u,-24*u,6*u,3*u,-.5,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
var LEADS={
  duck:function(ctx,th,b,A){drawDuck(ctx,b.x+b.w/2,b.y+b.h/2+Math.sin(A.time*2.6)*b.h*.03,b.h*.8);},
  chevrons:function(ctx,th,b){ctx.save();ctx.strokeStyle=th.c.accentText;ctx.lineWidth=b.h*.11;ctx.lineJoin="miter";var cx=b.x+b.w/2,cy=b.y+b.h/2,s=b.h*.2;
    for(var i=0;i<2;i++){var ox=cx-s*.55+i*s*1.1;ctx.beginPath();ctx.moveTo(ox-s*.5,cy-s);ctx.lineTo(ox+s*.5,cy);ctx.lineTo(ox-s*.5,cy+s);ctx.stroke();}ctx.restore();},
  sun:function(ctx,th,b){ctx.save();var cx=b.x+b.w/2,cy=b.y+b.h*.62,r=b.h*.3;ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h*.74);ctx.clip();
    var g=ctx.createLinearGradient(0,cy-r,0,cy+r*.4);g.addColorStop(0,"#ffe66b");g.addColorStop(1,"#ff3c8e");ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=th.c.accent;for(var i=0;i<4;i++){var yy=cy-r*.2+i*r*.22;ctx.fillRect(cx-r,yy,r*2,r*(.06+i*.03));}ctx.restore();},
  wave:function(ctx,th,b,A){ctx.save();ctx.fillStyle=th.c.accentText;var n=5,bw=b.h*.075,gp=b.h*.05,tot=n*bw+(n-1)*gp,x=b.x+(b.w-tot)/2;
    for(var i=0;i<n;i++){ctx.beginPath();var hh=b.h*(.16+.34*Math.abs(Math.sin(A.time*4.6+i*1.3)));rr(ctx,x,b.y+b.h/2-hh/2,bw,hh,bw/2);ctx.fill();ctx.beginPath();x+=bw+gp;}ctx.restore();},
  star:function(ctx,th,b){ctx.save();ctx.fillStyle=th.c.accentText;var cx=b.x+b.w/2,cy=b.y+b.h/2,R=b.h*.28,r=R*.42;ctx.beginPath();
    for(var i=0;i<10;i++){var a=-Math.PI/2+i*Math.PI/5,rad=i%2?r:R;ctx.lineTo(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad);}ctx.closePath();ctx.fill();ctx.restore();}
};
function leadBox(ctx,th,A,s,b){bar(ctx,th,A,s,b,"lead",{shape:leadShape(th),after:function(){LEADS[th.lead](ctx,th,b,A);}});}
function after(ctx,th,A,b){
  if(th.bubbles&&A.p>0){ctx.save();
    for(var i=0;i<6;i++){var ph=(A.time*.4+i/6)%1,x=b.x+b.w*(.08+.16*i)+Math.sin(A.time*1.7+i*2)*8,y=b.y-10-ph*120,r=(5+(i*7)%9)*(.6+.4*ph);
      ctx.globalAlpha=(1-ph)*.75*A.p;ctx.strokeStyle="#bfe6ff";ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle="rgba(255,255,255,0.8)";ctx.beginPath();ctx.arc(x-r*.35,y-r*.35,r*.22,0,Math.PI*2);ctx.fill();}
    ctx.restore();}
  if(th.bulbs&&A.p>.5){ctx.save();var a=clamp((A.p-.5)/.5),n=Math.max(2,Math.floor((b.w-40)/28));
    for(var j=0;j<=n;j++){var bx=b.x+20+j*(b.w-40)/n,tw=.55+.45*Math.sin(A.time*4+j*1.7);ctx.globalAlpha=a*tw;ctx.fillStyle="#ffeab0";ctx.shadowColor="rgba(255,214,120,0.9)";ctx.shadowBlur=10;ctx.beginPath();ctx.arc(bx,b.y-12,4.2,0,Math.PI*2);ctx.fill();}
    ctx.restore();}
}
function shimmer(ctx,th,b,time){var ph=(time%3.2)/1.3;if(ph>1)return;ctx.save();shapePath(ctx,b.x,b.y,b.w,b.h,th.shape);ctx.clip();
  var x=b.x-120+ph*(b.w+240),g=ctx.createLinearGradient(x-70,0,x+70,0);g.addColorStop(0,"rgba(255,255,255,0)");g.addColorStop(.5,"rgba(255,255,255,0.42)");g.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle=g;ctx.fillRect(x-70,b.y,140,b.h);ctx.restore();}

/* ---------- graphic types ---------- */
var AL3=["left","center","right"],AL2=["left","right"];
var TYPES={
 lower:{name:"Lower third",ico:[[3,11,14,3],[3,14,9,2]],
  fields:[{k:"name",label:"Name",def:"Dana Whitfield"},{k:"title",label:"Title",def:"Senior Political Correspondent"},{k:"align",label:"Position",kind:"seg",opts:AL3,def:"left"}],
  draw:function(ctx,th,f,A){
    var slant=th.shape==="slant",pad=(slant?40:34)*(th.pad||1),H1=96,H2=54,gap=th.gap||0;
    var name=f.name||"",title=f.title?(th.subPrefix||"")+f.title:"";
    var nw=measure(ctx,th,name,{k:"d",size:62,maxW:1250}),sw=title?measure(ctx,th,title,{k:"b",size:31,maxW:1250,role:"sub"}):0;
    var lead=th.lead?H1:0,stripe=th.stripe?12:0;
    var mainW=Math.max(nw+pad*2+(slant?30:0),380),subW=title?Math.max(sw+pad*2+(slant?24:0)+(th.cursor?26:0),200):0;
    var bodyW=Math.max(mainW,subW),total=lead+(lead?gap:0)+stripe+bodyW;
    var x0=alignX(A.align,total),y1=BASE-H2-gap-H1,y2=y1+H1+gap;
    if(lead)leadBox(ctx,th,A,A.S(0),{x:x0,y:y1,w:lead,h:H1});
    if(stripe)bar(ctx,th,A,A.S(0),{x:x0+lead,y:y1,w:stripe,h:title?H1+gap+H2:H1},"accent",{shape:"square",flat:true});
    var bx=x0+lead+(lead?gap:0)+stripe;
    bar(ctx,th,A,A.S(0),{x:bx,y:y1,w:mainW,h:H1},"main");
    if(title)bar(ctx,th,A,A.S(1),{x:bx,y:y2,w:subW,h:H2},"alt");
    if(th.rule)bar(ctx,th,A,A.S(1),{x:bx+pad,y:y1+H1-4,w:Math.min(mainW-pad*2,240),h:3},"accent",{shape:"square",flat:true});
    T(ctx,th,A.S(1),name,bx+pad,y1+H1/2,{k:"d",size:62,maxW:1250,color:th.c.mainText,glow:true});
    if(title)subT(ctx,th,A,A.S(2),title,bx+pad,y2+H2/2,{k:"b",size:31,maxW:1250,color:th.c.altText});
    after(ctx,th,A,{x:x0,y:y1,w:total,h:H1+(title?gap+H2:0)});
  }},
 location:{name:"Location tag",ico:[[3,13,4,2.5],[7,13,10,2.5]],
  fields:[{k:"label",label:"Tag",def:"Live"},{k:"text",label:"Location",def:"City Hall Plaza"},{k:"align",label:"Position",kind:"seg",opts:AL3,def:"left"}],
  draw:function(ctx,th,f,A){
    var h=64,y=BASE-h-24,gap=th.gap||0,pad=28*(th.pad||1),sl=slantPad(th,h);
    var lab=f.label||"",txt=f.text||"";
    var lw=lab?measure(ctx,th,lab,{k:"b",size:24,weight:700,track:3,up:true})+pad*2+sl:0;
    var mw=measure(ctx,th,txt,{k:"d",size:44,maxW:1100})+pad*2+sl;
    var lead=th.lead?h:0,ov=(lw&&!gap)?sl:0;
    var total=lead+(lead?gap:0)+lw+(lw?gap-ov:0)+mw,x0=alignX(A.align,total),x=x0;
    if(lead){leadBox(ctx,th,A,A.S(0),{x:x,y:y,w:lead,h:h});x+=lead+gap;}
    var mx=x+(lw?lw+gap-ov:0);
    bar(ctx,th,A,A.S(1),{x:mx,y:y,w:mw,h:h},"main");
    if(lw){bar(ctx,th,A,A.S(0),{x:x,y:y,w:lw,h:h},"accent");T(ctx,th,A.S(1),lab,x+pad,y+h/2,{k:"b",size:24,weight:700,track:3,up:true,color:th.c.accentText});}
    T(ctx,th,A.S(2),txt,mx+pad+ov,y+h/2,{k:"d",size:44,maxW:1100,color:th.c.mainText,glow:true});
    after(ctx,th,A,{x:x0,y:y,w:total,h:h});
  }},
 breaking:{name:"Breaking banner",ico:[[2,10,6,2],[2,12,28,3.5],[2,15.5,20,1.5]],
  fields:[{k:"kicker",label:"Kicker",def:"Breaking News"},{k:"headline",label:"Headline",def:"Coastal storm warning issued for six counties"},{k:"sub",label:"Detail line (optional)",def:"Officials urge residents to prepare before midnight"}],
  draw:function(ctx,th,f,A){
    A.dir=1;var X=96,Wd=W-192,pad=40*(th.pad||1),gap=th.gap||0,kh=58,hh=108,sh=46;
    var kick=f.kicker||"",head=f.headline||"",sub=f.sub?(th.subPrefix||"")+f.sub:"";
    var hy=BASE-(sub?sh+gap:0)-hh,ky=hy-gap-kh,sy=hy+hh+gap;
    var kw=measure(ctx,th,kick,{k:"b",size:28,weight:700,track:4,up:true})+pad*1.6+slantPad(th,kh);
    var lead=th.lead?hh:0;
    if(kick){var kb={x:X,y:ky,w:kw,h:kh};bar(ctx,th,A,A.S(0),kb,"accent",{after:function(){if(A.p>=1)shimmer(ctx,th,kb,A.time);}});}
    if(lead)leadBox(ctx,th,A,A.S(0),{x:X,y:hy,w:lead,h:hh});
    var bx=X+lead+(lead?gap:0),bw=Wd-lead-(lead?gap:0);
    bar(ctx,th,A,A.S(1),{x:bx,y:hy,w:bw,h:hh},"main");
    if(sub){var sw=Math.min(bw,measure(ctx,th,sub,{k:"b",size:28,maxW:bw-pad*2,role:"sub"})+pad*2+(th.cursor?26:0)+slantPad(th,sh));
      bar(ctx,th,A,A.S(1),{x:bx,y:sy,w:sw,h:sh},"alt");subT(ctx,th,A,A.S(2),sub,bx+pad,sy+sh/2,{k:"b",size:28,maxW:bw-pad*2-40,color:th.c.altText});}
    T(ctx,th,A.S(1),kick,X+pad*.8,ky+kh/2,{k:"b",size:28,weight:700,track:4,up:true,color:th.c.accentText});
    T(ctx,th,A.S(2),head,bx+pad,hy+hh/2,{k:"d",size:76,maxW:bw-pad*2-slantPad(th,hh),color:th.c.mainText,glow:true});
    after(ctx,th,A,{x:X,y:ky,w:Wd,h:BASE-ky});
  }},
 ticker:{name:"News ticker",ico:[[0,15.5,32,2.5]],
  fields:[{k:"label",label:"Label",def:"Headlines"},{k:"items",label:"Stories (one per line)",kind:"area",def:"Council approves new downtown bike lanes\nSchool board meets Thursday at 7 p.m.\nHighway 9 reopens after weekend repairs\nArts center announces spring season lineup"},{k:"speed",label:"Crawl speed (px per second)",kind:"num",def:150}],
  draw:function(ctx,th,f,A){
    A.dir=1;var h=62,y=1024-h,pad=34*(th.pad||1);
    var items=String(f.items||"").split("\n").map(function(s){return s.trim();}).filter(Boolean);
    var lab=f.label||"";
    var lw=lab?48+measure(ctx,th,lab,{k:"b",size:26,weight:700,track:3,up:true})+pad+slantPad(th,h):0;
    bar(ctx,th,A,A.S(0),{x:0,y:y,w:W,h:h},"main",{shape:th.shape==="glass"?"square":"square"});
    var sep=th.sep||"    ◆    ";
    textIn(ctx,A.S(2),function(){
      ctx.save();ctx.beginPath();ctx.rect(lw,y,W-lw,h);ctx.clip();
      var o={k:"b",size:32,weight:600,color:th.c.mainText},so={k:"b",size:32,weight:700,color:solid(th.c.accent)==="#141414"?"#9a9a9a":solid(th.c.accent)};
      var pieces=[],total=0;
      items.forEach(function(s){var w1=measure(ctx,th,s,o),w2=measure(ctx,th,sep,so);pieces.push([s,w1,w2]);total+=w1+w2;});
      if(total>0){var speed=Math.max(0,+f.speed||0),off=(A.time*speed)%total,x=lw+30-off;
        while(x<W){for(var i=0;i<pieces.length&&x<W;i++){drawText(ctx,th,pieces[i][0],x,y+h/2,o);x+=pieces[i][1];drawText(ctx,th,sep,x,y+h/2,so);x+=pieces[i][2];}}}
      ctx.restore();});
    if(lw){bar(ctx,th,A,A.S(1),{x:0,y:y,w:lw,h:h},"accent",{shape:th.shape==="slant"?"slant":"square"});T(ctx,th,A.S(1),lab,48,y+h/2,{k:"b",size:26,weight:700,track:3,up:true,color:th.c.accentText});}
  }},
 live:{name:"Live bug",ico:[[2,2,5,2.5],[7,2,6,2.5]],
  fields:[{k:"tag",label:"Tag",def:"Live"},{k:"text",label:"Text (optional)",def:"Studio B"},{k:"align",label:"Corner",kind:"seg",opts:AL2,def:"left"}],
  draw:function(ctx,th,f,A){
    var h=54,y=64,gap=th.gap||0,pad=22*(th.pad||1),sl=slantPad(th,h),tag=f.tag||"",txt=f.text||"";
    var tw=measure(ctx,th,tag,{k:"b",size:26,weight:700,track:3,up:true});
    var tagW=pad+16+12+tw+pad+sl;
    var mw=txt?measure(ctx,th,txt,{k:"d",size:32,maxW:600})+pad*2+sl:0;
    var lead=th.lead?h:0,ov=(mw&&!gap)?sl:0;
    var total=lead+(lead?gap:0)+tagW+(mw?gap-ov+mw:0),x0=alignBug(A.align,total),x=x0;
    if(lead){leadBox(ctx,th,A,A.S(0),{x:x,y:y,w:lead,h:h});x+=lead+gap;}
    var mx=x+tagW+gap-ov;
    if(mw){bar(ctx,th,A,A.S(1),{x:mx,y:y,w:mw,h:h},"main");T(ctx,th,A.S(2),txt,mx+pad+ov,y+h/2,{k:"d",size:32,maxW:600,color:th.c.mainText,glow:true});}
    bar(ctx,th,A,A.S(0),{x:x,y:y,w:tagW,h:h},"accent");
    var tx=x;textIn(ctx,A.S(1),function(){var pulse=.35+.65*(.5+.5*Math.cos(A.time*4));ctx.save();ctx.globalAlpha*=pulse;ctx.fillStyle=th.c.accentText;ctx.beginPath();ctx.arc(tx+pad+8,y+h/2,8,0,Math.PI*2);ctx.fill();ctx.restore();
      drawText(ctx,th,tag,tx+pad+28,y+h/2,{k:"b",size:26,weight:700,track:3,up:true,color:th.c.accentText});});
    after(ctx,th,A,{x:x0,y:y,w:total,h:h});
  }},
 clock:{name:"Clock bug",ico:[[24,2,6,3],[24,5,6,1.6]],
  fields:[{k:"label",label:"Label",def:"Newsroom"},{k:"time",label:"Fixed time (leave blank for a live clock)",def:"",ph:"Live clock"},{k:"format",label:"Clock format",kind:"seg",opts:["12h","24h"],def:"12h"},{k:"date",label:"Date",kind:"seg",opts:["show","hide"],def:"show"},{k:"align",label:"Corner",kind:"seg",opts:AL2,def:"right"}],
  draw:function(ctx,th,f,A){
    var now=A.now,ts,ampm="";
    if(f.time&&String(f.time).trim())ts=String(f.time).trim();
    else{var hh=now.getHours(),mm=String(now.getMinutes()).padStart(2,"0");if(f.format==="24h")ts=String(hh).padStart(2,"0")+":"+mm;else{ampm=hh>=12?"PM":"AM";ts=(hh%12||12)+":"+mm;}}
    var date=now.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}).toUpperCase().replace(",","");
    var line2=[f.label,f.date==="hide"?"":date].filter(Boolean).join("  ·  ");
    var h1=74,h2=40,gap=th.gap||0,pad=26*(th.pad||1),y=60,sl=slantPad(th,h1);
    var tW=measure(ctx,th,ts,{k:"d",size:54,up:false}),aW=ampm?measure(ctx,th,ampm,{k:"b",size:22,weight:700})+10:0;
    var l2W=line2?measure(ctx,th,line2,{k:"b",size:19,weight:700,track:2,up:true}):0;
    var w=Math.max(tW+aW+pad*2,l2W+pad*2,180)+sl;
    var lead=th.lead?h1:0,total=lead+(lead?gap:0)+w,x0=alignBug(A.align,total),x=x0;
    if(lead){leadBox(ctx,th,A,A.S(0),{x:x,y:y,w:lead,h:h1});x+=lead+gap;}
    bar(ctx,th,A,A.S(0),{x:x,y:y,w:w,h:h1},"main");
    if(line2){bar(ctx,th,A,A.S(1),{x:x,y:y+h1+gap,w:w,h:h2},"alt");T(ctx,th,A.S(2),line2,x+pad,y+h1+gap+h2/2,{k:"b",size:19,weight:700,track:2,up:true,color:th.c.altText});}
    var bx=x;textIn(ctx,A.S(1),function(){drawText(ctx,th,ts,bx+pad,y+h1/2,{k:"d",size:54,up:false,color:th.c.mainText,glow:true});
      if(ampm)drawText(ctx,th,ampm,bx+pad+tW+10,y+h1/2+6,{k:"b",size:22,weight:700,color:th.c.sub});});
    after(ctx,th,A,{x:x0,y:y,w:total,h:h1+(line2?gap+h2:0)});
  }},
 title:{name:"Segment title",ico:[[11,6,10,1.6],[7,8,18,4],[10,12.4,12,1.6]],
  fields:[{k:"kicker",label:"Kicker",def:"Up Next"},{k:"title",label:"Title",def:"The Morning Briefing"},{k:"sub",label:"Subtitle (optional)",def:"Top stories at the half hour"}],
  draw:function(ctx,th,f,A){
    A.dir=1;var gap=th.gap||0,pad=54*(th.pad||1),kh=52,hh=140,sh=58,slant=th.shape==="slant";
    var kick=f.kicker||"",ttl=f.title||"",sub=f.sub?(th.subPrefix||"")+f.sub:"";
    var total=(kick?kh+gap:0)+hh+(sub?gap+sh:0),y0=Math.round(H*.5-total/2+30);
    var ky=y0,hy=y0+(kick?kh+gap:0),sy=hy+hh+gap;
    var tW=measure(ctx,th,ttl,{k:"d",size:100,maxW:1380}),lead=th.lead?hh:0;
    var mw=Math.max(tW+pad*2+(slant?50:0),620),bodyW=lead+(lead?gap:0)+mw,x0=(W-bodyW)/2;
    if(kick){var kw=measure(ctx,th,kick,{k:"b",size:26,weight:700,track:4,up:true})+60+slantPad(th,kh);bar(ctx,th,A,A.S(0),{x:x0,y:ky,w:kw,h:kh},"accent");
      T(ctx,th,A.S(1),kick,x0+30,ky+kh/2,{k:"b",size:26,weight:700,track:4,up:true,color:th.c.accentText});}
    if(lead)leadBox(ctx,th,A,A.S(0),{x:x0,y:hy,w:lead,h:hh});
    var bx=x0+lead+(lead?gap:0);
    bar(ctx,th,A,A.S(0),{x:bx,y:hy,w:mw,h:hh},"main");
    if(th.rule)bar(ctx,th,A,A.S(1),{x:bx+pad,y:hy+hh-6,w:Math.min(mw-pad*2,320),h:3},"accent",{shape:"square",flat:true});
    T(ctx,th,A.S(1),ttl,bx+pad,hy+hh/2,{k:"d",size:100,maxW:1380,color:th.c.mainText,glow:true});
    if(sub){var sw=measure(ctx,th,sub,{k:"b",size:30,maxW:1300,role:"sub"})+pad*2+(th.cursor?26:0)+slantPad(th,sh);bar(ctx,th,A,A.S(1),{x:bx,y:sy,w:sw,h:sh},"alt");
      subT(ctx,th,A,A.S(2),sub,bx+pad,sy+sh/2,{k:"b",size:30,maxW:1300,color:th.c.altText});}
    after(ctx,th,A,{x:x0,y:y0,w:bodyW,h:total});
  }},
 quote:{name:"Pull quote",ico:[[3,9,15,6]],
  fields:[{k:"quote",label:"Quote",kind:"area",def:"We will keep the library open late every night until finals are over."},{k:"attribution",label:"Attribution",def:"Maria Ortega, Library Director"},{k:"align",label:"Position",kind:"seg",opts:AL3,def:"left"},
   {k:"width",label:"Box width (px, blank fits the text)",kind:"num",def:""},{k:"lines",label:"Lines (blank for up to 4)",kind:"num",def:""}],
  draw:function(ctx,th,f,A){
    var gap=th.gap||0,qs=44,padL=112,padR=48,padT=44,padB=40,ah=54;
    // Dryfly: a set width fixes the box; a set line count fixes its height, and the text shrinks until it fits
    var fixW=Number(f.width)>0?Math.max(400,Number(f.width)):0,maxN=Number(f.lines)>0?Math.round(Number(f.lines)):4,textW=fixW?fixW-padL-padR:940;
    if(Number(f.lines)>0)while(qs>16&&wrap(ctx,th,f.quote||"",{k:"d",size:qs,up:false},textW,99).lines.length>maxN)qs*=.94;
    var lh=58*qs/44,wr=wrap(ctx,th,f.quote||"",{k:"d",size:qs,up:false},textW,maxN),n=Number(f.lines)>0?maxN:(wr.lines.length||1);
    var maxL=Math.max.apply(null,wr.widths.concat([300]));
    var boxW=fixW||padL+maxL+padR+slantPad(th,n*lh),boxH=padT+n*lh+padB-12;
    var attr=f.attribution?(th.subPrefix||"— ")+f.attribution:"";
    var aw=attr?measure(ctx,th,attr,{k:"b",size:28,maxW:1100,role:"sub"})+68+(th.cursor?26:0):0;
    var total=Math.max(boxW,aw),x0=alignX(A.align,total),y=BASE-(attr?ah+gap:0)-boxH;
    bar(ctx,th,A,A.S(0),{x:x0,y:y,w:boxW,h:boxH},"main");
    T(ctx,th,A.S(1),"“",x0+30,y+60,{k:"d",size:150,up:false,color:solid(th.c.accent)==="#141414"?"#9a9a9a":solid(th.c.accent)});
    for(var i=0;i<wr.lines.length;i++)T(ctx,th,stg(A.p,i+1,n+2,.14),wr.lines[i],x0+padL,y+padT+lh*i+lh/2-4,{k:"d",size:qs,up:false,color:th.c.mainText,glow:true});
    if(attr){bar(ctx,th,A,A.S(1),{x:x0,y:y+boxH+gap,w:aw,h:ah},"alt");subT(ctx,th,A,A.S(2),attr,x0+34,y+boxH+gap+ah/2,{k:"b",size:28,maxW:1100,color:th.c.altText});}
    after(ctx,th,A,{x:x0,y:y,w:total,h:BASE-y});
  }},
 social:{name:"Social handle",ico:[[18,12,3,3],[21,12,9,3]],
  fields:[{k:"label",label:"Label",def:"Follow along"},{k:"handle",label:"Handle or link",def:"@studiob.live"},{k:"icon",label:"Icon",kind:"seg",opts:["@","#","▶"],def:"@"},{k:"align",label:"Position",kind:"seg",opts:AL3,def:"right"}],
  draw:function(ctx,th,f,A){
    var h=92,y=BASE-h,gap=th.gap||0,pad=30*(th.pad||1),lab=f.label||"",hd=f.handle||"";
    var lw=measure(ctx,th,lab,{k:"b",size:21,weight:700,track:3,up:true}),hw=measure(ctx,th,hd,{k:"d",size:46,up:false,maxW:900});
    var mw=Math.max(lw,hw)+pad*2+slantPad(th,h),total=h+gap+mw,x0=alignX(A.align,total);
    var ib={x:x0,y:y,w:h,h:h};
    bar(ctx,th,A,A.S(0),ib,"accent",{shape:leadShape(th),after:function(){ctx.save();ctx.fillStyle=th.c.accentText;var cx=ib.x+h/2,cy=ib.y+h/2;
      if(f.icon==="▶"){ctx.beginPath();ctx.moveTo(cx-12,cy-17);ctx.lineTo(cx+18,cy);ctx.lineTo(cx-12,cy+17);ctx.closePath();ctx.fill();}
      else drawText(ctx,th,f.icon||"@",cx,cy,{k:"b",size:50,weight:700,align:"center",color:th.c.accentText});ctx.restore();}});
    var mx=x0+h+gap;
    bar(ctx,th,A,A.S(1),{x:mx,y:y,w:mw,h:h},"main");
    T(ctx,th,A.S(1),lab,mx+pad,y+28,{k:"b",size:21,weight:700,track:3,up:true,color:th.c.sub});
    T(ctx,th,A.S(2),hd,mx+pad,y+61,{k:"d",size:46,up:false,maxW:900,color:th.c.mainText,glow:true});
    after(ctx,th,A,{x:x0,y:y,w:total,h:h});
  }},
 upnext:{name:"Coming up list",ico:[[21,4,8,2],[21,6.5,8,2.2],[21,9,8,2.2],[21,11.5,8,2.2]],
  fields:[{k:"heading",label:"Heading",def:"Coming Up"},{k:"items",label:"Items (time | title, one per line)",kind:"area",def:"7:30 | Weather with Sam Reyes\n7:45 | Campus Sports Wrap\n8:00 | The Evening Report"},{k:"align",label:"Side",kind:"seg",opts:AL2,def:"right"}],
  draw:function(ctx,th,f,A){
    var bw=620,hh=58,ih=72,g=Math.max(th.gap||0,5),pad=28*(th.pad||1);
    var items=String(f.items||"").split("\n").map(function(s){return s.trim();}).filter(Boolean).slice(0,6).map(function(s){var i=s.indexOf("|");return i>=0?[s.slice(0,i).trim(),s.slice(i+1).trim()]:["",s];});
    var n=items.length,total=hh+n*(ih+g),y0=BASE-total,x0=alignX(A.align,bw);
    var hw=measure(ctx,th,f.heading||"",{k:"b",size:26,weight:700,track:4,up:true})+64+slantPad(th,hh);
    bar(ctx,th,A,stg(A.p,0,n+1),{x:x0,y:y0,w:Math.min(bw,hw),h:hh},"accent");
    T(ctx,th,stg(A.p,1,n+1),f.heading||"",x0+32,y0+hh/2,{k:"b",size:26,weight:700,track:4,up:true,color:th.c.accentText});
    var hasT=items.some(function(it){return it[0];});
    for(var i=0;i<n;i++){var s=stg(A.p,i+1,n+1),y=y0+hh+g+i*(ih+g);
      bar(ctx,th,A,s,{x:x0,y:y,w:bw,h:ih},"main");
      if(items[i][0])T(ctx,th,s,items[i][0],x0+pad,y+ih/2,{k:"b",size:26,weight:700,color:th.c.sub});
      T(ctx,th,s,items[i][1],x0+pad+(hasT?118:0),y+ih/2,{k:"d",size:36,maxW:bw-pad*2-(hasT?118:0)-slantPad(th,ih),color:th.c.mainText,glow:true});}
    after(ctx,th,A,{x:x0,y:y0,w:bw,h:total});
  }}
};
var TYPE_ORDER=Object.keys(TYPES);
function defaults(type){var o={};(TYPES[type]||TYPES.lower).fields.forEach(function(fd){o[fd.k]=fd.def;});return o;}

function render(ctx,cfg,st){
  var th=resolveTheme(cfg),ty=TYPES[cfg.type]||TYPES.lower;
  var f=Object.assign({},defaults(cfg.type),cfg.fields||{}),p=clamp(st.p);if(p<=0)return;
  var A={p:p,time:st.time||0,now:st.now||new Date(),align:f.align||"left",dir:f.align==="right"?-1:1,S:function(i){return clamp(p*1.7-i*.35);}};
  ctx.save();ty.draw(ctx,th,f,A);ctx.restore();
}
function phaseAt(t,tm){if(t<0)return 0;if(t<tm.in)return t/tm.in;if(t<tm.in+tm.hold)return 1;return clamp(1-(t-tm.in-tm.hold)/tm.out);}
function duration(tm){return tm.in+tm.hold+tm.out;}
function fontSpecs(id){var th=THEMES[id]||THEMES.network;return [fnt(th,"d",60),fnt(th,"b",30),fnt(th,"b",30,700)];}
function fontsUrl(id){var th=THEMES[id]||THEMES.network;return "https://fonts.googleapis.com/css2?family="+th.gf.join("&family=")+"&display=swap";}
root.LTE={W:W,H:H,THEMES:THEMES,THEME_ORDER:THEME_ORDER,TYPES:TYPES,TYPE_ORDER:TYPE_ORDER,render:render,phaseAt:phaseAt,duration:duration,defaults:defaults,fontSpecs:fontSpecs,fontsUrl:fontsUrl,CATS:CATS,palColors:palColors,solid:solid,parseCol:parseCol,hex:hex};
})(window);
